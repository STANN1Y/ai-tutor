"""RAG service: retrieval, margin-note generation, grading, worked explanation.

The public entry point is :func:`rag_stream`, an async generator that yields
SSE frames (``data: {json}\\n\\n``) matching the contract in
``frontend/src/lib/types.ts`` (``StreamEvent``).

Event order:
  status:reading  -> retrieve context
  status:marking  -> stream the margin note
  (note frames, accumulated text)
  citations       -> retrieved chunk citations
  (explanation frames, accumulated text)
  section         -> only when the section becomes complete
  done
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import AsyncIterator, Optional

from langchain_core.documents import Document
from pydantic import BaseModel

from ingestion.vector_store import Library
from app.config import settings
from app.db import Database
from app.llm import astream_text, structured_call
from app.schemas import Citation

DB = Database()
library = Library(root=settings.CHROMA_ROOT)

NOTE_SYSTEM = (
    "You are a supportive Socratic tutor writing a margin note. "
    "You are given the course reading context and a student's answer to the "
    "section prompt. Write a brief margin note (one or two sentences) that "
    "responds to the student's answer: affirm what is right, gently correct "
    "what is wrong or missing, and reference the reading when relevant. "
    "Return ONLY the note text, no labels, no quotation marks."
)

GRADING_SYSTEM = (
    "You are a grading assistant. Given the course reading context, the "
    "section prompt, and a student's answer, judge the answer as one of: "
    "'correct', 'partial', or 'incorrect'. "
    "Return ONLY a JSON object with keys 'outcome' (one of those three) and "
    "'reason' (one short sentence). No markdown fences, no extra text."
)

EXPLANATION_SYSTEM = (
    "You are a tutor writing the worked answer (explanation) for a section "
    "prompt, based ONLY on the provided course reading context. Write a clear, "
    "complete explanation that answers the prompt and cites the reading where "
    "relevant. Return ONLY the explanation text, no labels."
)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _course_display(course: dict) -> str:
    return course.get("title") or course.get("code") or course["id"]


def _chunk_citation(meta: dict, course_id: str, course: dict) -> Optional[Citation]:
    """Turn a retrieved chunk's metadata into a Citation, keyed by source+page."""
    file_name = meta.get("file")
    if not file_name:
        return None
    source = DB.get_source_by_file(course_id, file_name)
    if not source:
        return None
    page = int(meta.get("page") or 0) or 1
    citation_id = f"cit-{source['id']}-p{page}"
    return Citation(
        id=citation_id,
        sourceId=source["id"],
        title=source.get("title") or file_name,
        titleAr=source.get("titleAr"),
        page=page,
        quote="",  # filled by caller with the chunk text
    )


async def _retrieve(
    course_id: str, section_id: Optional[str], query: str, k: int = 8
) -> tuple[str, list[tuple[Citation, str]]]:
    """Return (context_text, [(citation, chunk_text), ...]) for the query."""
    where = {"section": section_id} if section_id else None
    store = library.store(course_id)
    if not store.exists():
        return "", []
    results = store.query(query, k=k, where=where)
    context_parts: list[str] = []
    cited: list[tuple[Citation, str]] = []
    seen: set[str] = set()
    course = DB.get_course(course_id) or {}
    for doc, _ in results:
        meta = doc.metadata
        cit = _chunk_citation(meta, course_id, course)
        if cit is None:
            continue
        dedupe_key = f"{cit.sourceId}-p{cit.page}"
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        chunk_text = doc.page_content or ""
        cit.quote = chunk_text.strip()
        context_parts.append(f"[{cit.id}] {chunk_text.strip()}")
        cited.append((cit, chunk_text.strip()))
    context = "\n\n".join(context_parts)
    return context, cited


async def _grade(
    context: str, prompt: str, answer: str
) -> tuple[str, str]:
    """Return (outcome, reason). outcome in {correct, partial, incorrect}."""

    class _Grade(BaseModel):
        outcome: str
        reason: str

    try:
        user = (
            f"CONTEXT:\n{context}\n\n"
            f"SECTION PROMPT:\n{prompt}\n\n"
            f"STUDENT ANSWER:\n{answer}\n\n"
            "Judge the student's answer."
        )
        grade = await structured_call(GRADING_SYSTEM, user, _Grade, temperature=0.0)
        outcome = grade.outcome.strip().lower()
        if outcome not in ("correct", "partial", "incorrect"):
            outcome = "partial"
        return outcome, grade.reason
    except Exception:
        return "partial", "Could not auto-grade; treating as partial."


async def rag_stream(
    section_id: str,
    turn_id: str,
) -> AsyncIterator[bytes]:
    """Stream the full RAG turn as SSE frames."""

    def frame(event: dict) -> bytes:
        return f"data: {json.dumps(event, ensure_ascii=False)}\n\n".encode("utf-8")

    turn = DB.get_turn(turn_id)
    if not turn:
        yield frame({"type": "error", "code": "not-found", "message": "Turn not found", "retryable": False})
        yield frame({"type": "done", "turnId": turn_id})
        return

    section = DB.get_section(section_id)
    if not section:
        try:
            DB.delete_turn(turn_id)
        except Exception:
            pass
        yield frame({"type": "error", "code": "not-found", "message": "Section not found", "retryable": False})
        yield frame({"type": "done", "turnId": turn_id})
        return

    completed = False
    try:
        course = DB.get_course(section["course_id"]) or {}
        user_answer = turn.get("answer") or ""
        section_prompt = section.get("prompt") or "Respond to the prompt."

        # --- status: reading ---
        yield frame({"type": "status", "phase": "reading"})

        # --- retrieve context (section-scoped) ---
        context, cited = await _retrieve(section["course_id"], section_id, section_prompt, k=8)

        # --- status: marking ---
        yield frame({"type": "status", "phase": "marking"})

        # --- stream the margin note ---
        note_chunks: list[str] = []
        note_system = NOTE_SYSTEM
        note_user = (
            f"COURSE: {_course_display(course)}\n"
            f"SECTION PROMPT:\n{section_prompt}\n\n"
            f"READING CONTEXT:\n{context or '(no context available)'}\n\n"
            f"STUDENT ANSWER:\n{user_answer}"
        )
        async for piece in astream_text(note_system, note_user, temperature=0.4):
            note_chunks.append(piece)
            yield frame({"type": "note", "text": "".join(note_chunks)})
        note = "".join(note_chunks)

        # --- grade the answer ---
        outcome, reason = await _grade(context, section_prompt, user_answer)

        # --- citations ---
        citations = [c.model_dump() for c, _ in cited]
        yield frame({"type": "citations", "items": citations})

        # --- stream the explanation ---
        expl_chunks: list[str] = []
        expl_user = (
            f"COURSE: {_course_display(course)}\n"
            f"SECTION PROMPT:\n{section_prompt}\n\n"
            f"READING CONTEXT:\n{context or '(no context available)'}\n\n"
            f"STUDENT ANSWER:\n{user_answer}\n\n"
            f"TUTOR NOTE: {note}"
        )
        async for piece in astream_text(EXPLANATION_SYSTEM, expl_user, temperature=0.4):
            expl_chunks.append(piece)
            yield frame({"type": "explanation", "text": "".join(expl_chunks)})
        explanation = "".join(expl_chunks)

        # --- persist turn + possibly complete the section ---
        prior_completed = sum(
            1
            for row in DB.list_turns(section_id)
            if row.get("outcome") is not None and row.get("id") != turn_id
        )
        turn_count = prior_completed + 1
        complete = outcome == "correct" or turn_count >= 3

        DB.update_turn(
            turn_id,
            {
                "note": note,
                "explanation": explanation,
                "citations": json.dumps(citations, ensure_ascii=False),
                "outcome": outcome,
            },
        )
        completed = True

        if complete:
            DB.update_section_state(section_id, "complete")
            yield frame(
                {"type": "section", "sectionId": section_id, "state": "complete"}
            )
        yield frame({"type": "done", "turnId": turn_id, "outcome": outcome})
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        print(f"[rag_stream] turn {turn_id} failed: {exc}", flush=True)
        yield frame(
            {
                "type": "error",
                "code": "generation-failed",
                "message": "The tutor couldn't finish this response. Please try again.",
                "retryable": True,
            }
        )
    finally:
        if not completed:
            try:
                DB.delete_turn(turn_id)
            except Exception:
                pass
