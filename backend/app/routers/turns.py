"""Turns router: turn history and the SSE RAG stream."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Body
from fastapi.responses import StreamingResponse

from app.db import Database
from app.schemas import Citation, Turn
from app.services.rag import rag_stream

DB = Database()
router = APIRouter()


def _citation_from_row(row: dict) -> Citation:
    return Citation(
        id=row["id"],
        sourceId=row.get("source_id") or "",
        title=row.get("title") or row.get("source_id") or "Source",
        titleAr=row.get("title_ar"),
        page=int(row.get("page") or 1),
        quote=row.get("quote") or "",
        quoteAr=row.get("quote_ar"),
        pageImageUrl=row.get("page_image_url"),
        bbox=DB.json_loads(row.get("bbox"), []) or None,
    )


def _normalize_citation(raw) -> Optional[Citation]:
    """Accept a full citation dict or a legacy citation id string."""
    if isinstance(raw, dict):
        try:
            return Citation.model_validate(raw)
        except Exception:
            cid = raw.get("id")
        if not cid:
            return None
        raw = cid
    if not isinstance(raw, str) or not raw.strip():
        return None
    cid = raw.strip()
    stored = DB.get_citation(cid)
    if stored:
        return _citation_from_row(stored)
    # Legacy rag citations look like ``cit-<source_id>-p<page>``.
    match = re.match(r"^cit-(.+)-p(\d+)$", cid)
    if not match:
        return None
    source_id, page = match.group(1), max(1, int(match.group(2)))
    source = DB.get_source(source_id)
    if not source:
        return None
    return Citation(
        id=cid,
        sourceId=source["id"],
        title=source.get("title") or source["id"],
        titleAr=source.get("title_ar"),
        page=page,
        quote="",
    )


def _row_to_turn(row: dict) -> Turn:
    citations: list[Citation] = []
    raw_citations = DB.json_loads(row.get("citations"), []) or []
    if isinstance(raw_citations, list):
        for raw in raw_citations:
            citation = _normalize_citation(raw)
            if citation:
                citations.append(citation)
    return Turn(
        id=row["id"],
        sectionId=row["section_id"],
        prompt=row["prompt"],
        answer=row["answer"],
        note=row.get("note"),
        explanation=row.get("explanation"),
        citations=citations,
        outcome=row.get("outcome"),
        createdAt=row["created_at"],
    )


def _is_completed_turn(row: dict) -> bool:
    return row.get("outcome") is not None


@router.get("/api/sections/{section_id}/turns", response_model=list[Turn])
def list_turns(section_id: str):
    return [
        _row_to_turn(r)
        for r in DB.list_turns(section_id)
        if _is_completed_turn(r)
    ]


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
