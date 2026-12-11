"""Study service: structured summary and quiz generation scoped to a
:class:`StudyScope` (sections / sources / chapters).
"""

from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field

from app.config import settings
from app.db import Database
from app.llm import structured_call
from app.schemas import Citation, StudyScope

DB = Database()


class _SummaryResult(BaseModel):
    mode: str
    title: str
    titleAr: Optional[str] = None
    blocks: list[dict] = Field(default_factory=list)
    citations: list[dict] = Field(default_factory=list)
    generatedAt: str
    scopeLabels: list[str] = Field(default_factory=list)


class _QuizSet(BaseModel):
    questions: list[dict]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _source_text(course_id: str, source: dict) -> str:
    if source.get("pasted_text"):
        return source["pasted_text"]
    if source.get("source_file"):
        p = Path(settings.DATA_ROOT) / course_id / source["source_file"]
        if p.exists():
            return p.read_text(encoding="utf-8", errors="replace")
    return ""


def _scope_label(course, sections, sources, scope, lang: str = "en") -> list[str]:
    labels: list[str] = []
    for sid in scope.sectionIds:
        sec = next((s for s in sections if s["id"] == sid), None)
        if sec:
            labels.append(sec.get("title_ar") if lang == "ar" else sec.get("title") or sec["id"])
    for sid in scope.sourceIds:
        src = next((s for s in sources if s["id"] == sid), None)
        if src:
            labels.append(src.get("title_ar") if lang == "ar" else src.get("title") or src["id"])
    for cid in scope.chapterIds:
        for src in sources:
            for ch in (src.get("chapters") or []):
                if isinstance(ch, dict) and ch.get("id") == cid:
                    labels.append(ch.get("title_ar") if lang == "ar" else ch.get("title") or cid)
    return list(dict.fromkeys(labels))


def _available_sources_summary(course_id: str, sources: list[dict]) -> str:
    lines = []
    for src in sources:
        lines.append(f"- id:{src['id']} title:{src.get('title')} kind:{src.get('kind')}")
    return "\n".join(lines)


def generate_summary(course_id: str, scope, mode: str) -> dict:
    return asyncio.run(_generate_summary_async(course_id, scope, mode))


async def _generate_summary_async(course_id: str, scope, mode: str) -> dict:
    course = DB.get_course(course_id)
    if not course:
        raise ValueError(f"Course {course_id} not found")
    sections = DB.list_sections(course_id)
    sources = DB.list_sources(course_id)

    # Filter by scope.
    selected_sections = [s for s in sections if s["id"] in scope.sectionIds]
    selected_sources = [s for s in sources if s["id"] in scope.sourceIds]
    if not selected_sections and not selected_sources:
        selected_sections = sections
        selected_sources = sources[:4]

    # Build reading context.
    context_parts: list[str] = []
    for sec in selected_sections:
        context_parts.append(f"SECTION [{sec['id']}] {sec.get('title')}: {sec.get('prompt') or ''}")
    for src in selected_sources:
        text = _source_text(course_id, src)
        context_parts.append(f"SOURCE [{src['id']}] {src.get('title')}:\n{text[:2500]}")
    context = "\n\n".join(context_parts) or "(no material available)"

    scope_labels = _scope_label(course, sections, sources, scope)

    system = (
        "You are a study assistant. Produce a structured study summary in the "
        "requested mode based ONLY on the provided course material. "
        "Return a JSON object matching the requested schema: mode, title, "
        "blocks (each with heading, body, optional bullets/formulaOrMethod), "
        "citations (each referencing a real source id from the available list), "
        "generatedAt, scopeLabels. Keep blocks focused and accurate."
    )
    user = (
        f"COURSE: {course.get('title') or course.get('code') or course_id}\n"
        f"MODE: {mode}\n"
        f"SCOPE LABELS: {', '.join(scope_labels)}\n\n"
        f"AVAILABLE SOURCES (use real ids in citations):\n"
        f"{_available_sources_summary(course_id, selected_sources)}\n\n"
        f"MATERIAL:\n{context}"
    )

    try:
        result = await structured_call(system, user, _SummaryResult, temperature=0.4)
    except Exception as exc:
        raise RuntimeError(f"Summary generation failed: {exc}")

    # Normalize citations into Citation-shaped dicts.
    norm_citations = []
    for c in (result.citations or []):
        norm_citations.append(
            {
                "id": c.get("id") or f"sum-{len(norm_citations)}",
                "sourceId": c.get("sourceId") or "",
                "title": c.get("title") or "",
                "titleAr": c.get("titleAr"),
                "page": int(c.get("page") or 0) or 1,
                "quote": c.get("quote") or "",
                "quoteAr": c.get("quoteAr"),
            }
        )

    out = {
        "mode": mode,
        "title": result.title or f"{mode.title()} Summary",
        "titleAr": result.titleAr,
        "blocks": result.blocks or [],
        "citations": norm_citations,
        "generatedAt": result.generatedAt or _now(),
        "scopeLabels": scope_labels,
    }

    # Cache.
    cache_id = f"cache-{course_id}-{mode}-{abs(hash(json.dumps(scope.model_dump(), sort_keys=True)))}"
    DB.set_study_cache(
        {
            "id": cache_id,
            "course_id": course_id,
            "scope": json.dumps(scope.model_dump(), sort_keys=True),
            "mode": mode,
            "result": json.dumps(out, ensure_ascii=False),
            "generated_at": out["generatedAt"],
        }
    )
    return out


def generate_quiz(course_id: str, scope, options: dict) -> list[dict]:
    return asyncio.run(_generate_quiz_async(course_id, scope, options))


async def _generate_quiz_async(course_id: str, scope, options: dict) -> list[dict]:
    course = DB.get_course(course_id)
    if not course:
        raise ValueError(f"Course {course_id} not found")
    sections = DB.list_sections(course_id)
    sources = DB.list_sources(course_id)

    count = int(options.get("count", 5))
    qtype = options.get("type", "mixed")
    difficulty = options.get("difficulty")

    selected_sources = [s for s in sources if s["id"] in scope.sourceIds]
    if not selected_sources:
        selected_sources = sources[:4]

    context_parts: list[str] = []
    for src in selected_sources:
        text = _source_text(course_id, src)
        context_parts.append(f"SOURCE [{src['id']}] {src.get('title')}:\n{text[:2000]}")
    context = "\n\n".join(context_parts) or "(no material available)"

    scope_labels = _scope_label(course, sections, sources, scope)

    system = (
        f"You are a quiz author. Write {count} quiz questions based ONLY on the "
        "provided course material. Each question needs: id, courseId, sourceId "
        "(a real source id), sectionId (optional), chapterId (optional), topic, "
        "type (multiple-choice/short-answer/true-false), difficulty, prompt, "
        "options (for multiple-choice/true-false), correctAnswer, acceptableKeywords, "
        "hint, explanation, and a citation (id, sourceId, title, page, quote). "
        "Return a JSON object with a 'questions' array. Use real source ids from "
        "the available list."
    )
    difficulty_line = f" Target difficulty: {difficulty}." if difficulty else ""
    type_line = f" Question type: {qtype}." if qtype != "mixed" else " Mix question types."
    user = (
        f"COURSE: {course.get('title') or course.get('code') or course_id}\n"
        f"COUNT: {count}{type_line}{difficulty_line}\n"
        f"SCOPE LABELS: {', '.join(scope_labels)}\n\n"
        f"AVAILABLE SOURCES:\n{_available_sources_summary(course_id, selected_sources)}\n\n"
        f"MATERIAL:\n{context}"
    )

    class _QuizSet(BaseModel):
        questions: list[dict]

    try:
        result = await structured_call(system, user, _QuizSet, temperature=0.5)
    except Exception as exc:
        raise RuntimeError(f"Quiz generation failed: {exc}")

    questions = result.questions or []
    # Trim/normalize to requested count.
    normalized = []
    for q in questions[:count]:
        normalized.append(
            {
                "id": q.get("id") or f"q-{len(normalized)}",
                "courseId": course_id,
                "sectionId": q.get("sectionId"),
                "sourceId": q.get("sourceId") or "",
                "chapterId": q.get("chapterId"),
                "topic": q.get("topic") or "",
                "topicAr": q.get("topicAr"),
                "type": q.get("type") or "multiple-choice",
                "difficulty": q.get("difficulty") or "medium",
                "prompt": q.get("prompt") or "",
                "promptAr": q.get("promptAr"),
                "options": q.get("options"),
                "optionsAr": q.get("optionsAr"),
                "correctAnswer": q.get("correctAnswer") or "",
                "correctAnswerAr": q.get("correctAnswerAr"),
                "acceptableKeywords": q.get("acceptableKeywords"),
                "hint": q.get("hint") or "",
                "hintAr": q.get("hintAr"),
                "explanation": q.get("explanation") or "",
                "explanationAr": q.get("explanationAr"),
                "citation": q.get("citation") or {},
            }
        )
    return normalized
