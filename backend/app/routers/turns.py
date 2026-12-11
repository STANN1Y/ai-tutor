"""Turns router: turn history and the SSE RAG stream."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Body
from fastapi.responses import StreamingResponse

from app.db import Database
from app.schemas import Turn
from app.services.rag import rag_stream

DB = Database()
router = APIRouter()


def _row_to_turn(row: dict) -> Turn:
    return Turn(
        id=row["id"],
        sectionId=row["section_id"],
        prompt=row["prompt"],
        answer=row["answer"],
        note=row.get("note"),
        explanation=row.get("explanation"),
        citations=[
            c for c in (DB.json_loads(row.get("citations"), []) or [])
        ],
        outcome=row.get("outcome"),
        createdAt=row["created_at"],
    )


@router.get("/api/sections/{section_id}/turns", response_model=list[Turn])
def list_turns(section_id: str):
    return [_row_to_turn(r) for r in DB.list_turns(section_id)]


@router.post("/api/sections/{section_id}/turns", response_model=Turn, status_code=201)
async def create_turn(section_id: str, answer: str = Body(embed=True)):
    # Validate section exists.
    section = DB.get_section(section_id)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    turn_id = f"turn-{uuid.uuid4().hex[:12]}"
    turn = {
        "id": turn_id,
        "section_id": section_id,
        "prompt": section.get("prompt") or "Respond to the prompt.",
        "answer": answer.strip(),
        "note": None,
        "explanation": None,
        "citations": json.dumps([]),
        "outcome": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    DB.create_turn(turn)
    created = DB.get_turn(turn_id)
    return _row_to_turn(created)


@router.get("/api/sections/{section_id}/turns/{turn_id}/stream")
async def stream_turn(section_id: str, turn_id: str):
    """SSE stream of the RAG turn.

    Emits frames as ``data: {json}\\n\\n`` matching the frontend's parser in
    ``frontend/src/lib/api.ts``.
    """
    # Validate the turn belongs to the section.
    turn = DB.get_turn(turn_id)
    if not turn or turn["section_id"] != section_id:
        raise HTTPException(status_code=404, detail="Turn not found")

    return StreamingResponse(
        rag_stream(section_id, turn_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
