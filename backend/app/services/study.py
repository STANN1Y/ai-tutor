"""Study service: structured summary and quiz generation scoped to a
:class:`StudyScope` (sections / sources / chapters).
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field

from app.config import settings
from app.db import Database
from app.llm import structured_call
from app.schemas import StudyScope, SummaryResult

DB = Database()

SUMMARY_MODES = ("comprehensive", "formulas", "theory")
QUESTION_TYPES = ("multiple-choice", "short-answer", "true-false")
DIFFICULTIES = ("easy", "medium", "hard")

_PAGE_MARKER_RE = re.compile(r"<!--\s*page:\s*(\d+)\s*-->", re.IGNORECASE)
_PAGE_RANGE_RE = re.compile(r"(\d+)\s*(?:[-–—]\s*(\d+))?")


class ScopeError(ValueError):
    """Raised when a study scope selects no usable material."""


class _SummaryResult(BaseModel):
    mode: str
    title: str
    titleAr: Optional[str] = None
    blocks: list[dict] = Field(default_factory=list)
    citations: list[dict] = Field(default_factory=list)
    generatedAt: str
    scopeLabels: list[str] = Field(default_factory=list)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def _str_or_none(value) -> Optional[str]:
    text = _to_text(value)
    return text or None


def _str_list(value) -> Optional[list[str]]:
    if not isinstance(value, list):
        return None
    items: list[str] = []
    for item in value:
        if isinstance(item, str):
            text = item.strip()
        elif item is None:
            text = ""
        else:
            text = str(item).strip()
        if text:
            items.append(text)
    return items or None


def _safe_int(value, default: int = 1) -> int:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return default
    return number if number >= 1 else default


def _source_text(course_id: str, source: dict) -> str:
    if source.get("pasted_text"):
        return source["pasted_text"]
    file_name = source.get("source_file")
    if file_name:
        path = Path(settings.DATA_ROOT) / course_id / file_name
        if path.exists():
            return path.read_text(encoding="utf-8", errors="replace")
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


def _available_sources_summary(sources: list[dict]) -> str:
    lines = []
    for src in sources:
        lines.append(f"- id:{src['id']} title:{src.get('title')} kind:{src.get('kind')}")
    return "\n".join(lines) or "(none)"


def _chapter_text(full_text: str, chapter: dict) -> str:
    """Extract the portion of a converted PDF for a chapter's page range."""
    page_range = chapter.get("pageRange") or chapter.get("page_range")
    if not isinstance(page_range, str) or not full_text:
        return ""
    match = _PAGE_RANGE_RE.search(page_range)
    if not match:
        return ""
    start = int(match.group(1))
    end = int(match.group(2) or start)
    if end < start:
        start, end = end, start
    markers = list(_PAGE_MARKER_RE.finditer(full_text))
    if not markers:
        return ""
    pieces: list[str] = []
    for index, marker in enumerate(markers):
        page = int(marker.group(1))
        if start <= page <= end:
            content_start = marker.end()
            content_end = markers[index + 1].start() if index + 1 < len(markers) else len(full_text)
            piece = full_text[content_start:content_end].strip()
            if piece:
                pieces.append(piece)
    return "\n\n".join(pieces).strip()


def _section_source_ids(section: dict) -> list[str]:
    raw = section.get("source_ids")
    if isinstance(raw, str):
        loaded = DB.json_loads(raw, [])
    else:
        loaded = raw or []
    return [item for item in loaded if isinstance(item, str)]


def _build_material(
    course_id: str,
    sections: list[dict],
    sources: list[dict],
    scope: StudyScope,
    max_chars_per_source: int,
) -> tuple[list[dict], list[dict], dict[str, list[dict]], str]:
    """Resolve the selected sections/sources/chapters and build reading context.

    Returns ``(selected_sections, selected_sources, chapters_by_source, context)``.
    Sections pull in their linked sources so section-only selections still have
    material. Chapter selections restrict a source's text when page ranges are
    available.
    """
    sections_by_id = {s["id"]: s for s in sections}
    sources_by_id = {s["id"]: s for s in sources}

    chapter_lookup: dict[str, tuple[dict, dict]] = {}
    for src in sources:
        for ch in (src.get("chapters") or []):
            if isinstance(ch, dict) and ch.get("id"):
                chapter_lookup[ch["id"]] = (src, ch)

    selected_sections = [
        sections_by_id[sid] for sid in scope.sectionIds if sid in sections_by_id
    ]
    selected_sources: list[dict] = []
    seen_sources: set[str] = set()
    chapters_by_source: dict[str, list[dict]] = {}

    def add_source(src: Optional[dict]) -> None:
        if src and src["id"] not in seen_sources:
            seen_sources.add(src["id"])
            selected_sources.append(src)

    for sid in scope.sourceIds:
        add_source(sources_by_id.get(sid))

    for cid in scope.chapterIds:
        pair = chapter_lookup.get(cid)
        if pair:
            src, ch = pair
            add_source(src)
            chapters_by_source.setdefault(src["id"], []).append(ch)

    for sec in selected_sections:
        for sid in _section_source_ids(sec):
            add_source(sources_by_id.get(sid))

    if not selected_sections and not selected_sources:
        raise ScopeError("Select at least one section, source, or chapter.")

    context_parts: list[str] = []
    for sec in selected_sections:
        prompt = _to_text(sec.get("prompt"))
        context_parts.append(
            f"SECTION [{sec['id']}] {sec.get('title') or sec['id']}: {prompt}"
        )

    for src in selected_sources:
        text = _source_text(course_id, src).strip()
        chapters = chapters_by_source.get(src["id"]) or []
        body_parts: list[str] = []

        if chapters:
            extracted: list[str] = []
            for ch in chapters:
                piece = _chapter_text(text, ch)
                if piece:
                    extracted.append(
                        f"CHAPTER [{ch.get('id')}] {ch.get('title') or ''}:\n{piece}"
                    )
            if extracted:
                body_parts.append("\n\n".join(extracted))
            else:
                chapter_titles = ", ".join(
                    str(ch.get("title") or ch.get("id") or "") for ch in chapters
                )
                body_parts.append(f"SELECTED CHAPTERS: {chapter_titles}")
                if text:
                    body_parts.append(text)
        elif text:
            body_parts.append(text)

        body = "\n\n".join(part for part in body_parts if part).strip()
        if len(body) > max_chars_per_source:
            body = body[:max_chars_per_source]
        header = f"SOURCE [{src['id']}] {src.get('title') or src['id']}"
        if src.get("url"):
            header += f" ({src['url']})"
        context_parts.append(f"{header}:\n{body}" if body else header)

    context = "\n\n".join(context_parts).strip() or "(no material available)"
    return selected_sections, selected_sources, chapters_by_source, context


def _canonical_scope(scope: StudyScope) -> str:
    data = scope.model_dump()
    canonical = {
        key: sorted(value for value in (data.get(key) or []) if isinstance(value, str))
        for key in ("chapterIds", "sectionIds", "sourceIds")
    }
    return json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _normalize_blocks(raw_blocks) -> list[dict]:
    blocks: list[dict] = []
    for raw in raw_blocks or []:
        if not isinstance(raw, dict):
            continue
        heading = _to_text(raw.get("heading") or raw.get("title"))
        body = _to_text(
            raw.get("body") or raw.get("content") or raw.get("text")
        )
        if not heading and not body:
            continue
        heading_ar = _str_or_none(raw.get("headingAr") or raw.get("heading_ar"))
        body_ar = _str_or_none(raw.get("bodyAr") or raw.get("body_ar"))
        if not heading:
            heading = _to_text(heading_ar) or "Overview"
        if not body and not body_ar:
            continue
        block: dict = {"heading": heading, "body": body}
        if heading_ar:
            block["headingAr"] = heading_ar
        if body_ar:
            block["bodyAr"] = body_ar
        bullets = _str_list(raw.get("bullets"))
        bullets_ar = _str_list(raw.get("bulletsAr") or raw.get("bullets_ar"))
        if bullets:
            block["bullets"] = bullets
        if bullets_ar:
            block["bulletsAr"] = bullets_ar
        formula = _to_text(raw.get("formulaOrMethod") or raw.get("formula_or_method"))
        formula_ar = _to_text(raw.get("formulaOrMethodAr") or raw.get("formula_or_method_ar"))
        if formula:
            block["formulaOrMethod"] = formula
        if formula_ar:
            block["formulaOrMethodAr"] = formula_ar
        blocks.append(block)
    return blocks


def _citation_for_source(
    source: dict, page, quote: str = "", quote_ar: Optional[str] = None
) -> dict:
    page_number = _safe_int(page, 1)
    return {
        "id": f"cit-{source['id']}-p{page_number}",
        "sourceId": source["id"],
        "title": source.get("title") or source["id"],
        "titleAr": source.get("title_ar"),
        "page": page_number,
        "quote": quote or "",
        "quoteAr": quote_ar,
    }


def _normalize_summary_citations(raw_citations, selected_sources: list[dict]) -> list[dict]:
    by_id = {source["id"]: source for source in selected_sources}
    by_title = {
        source["title"].strip().lower(): source
        for source in selected_sources
        if isinstance(source.get("title"), str) and source["title"].strip()
    }
    normalized: list[dict] = []
    used_ids: set[str] = set()

    for raw in raw_citations or []:
        source: Optional[dict] = None
        page = 1
        quote = ""
        quote_ar_log: Optional[str] = None

        if isinstance(raw, str):
            source = by_id.get(raw.strip())
            if not source and len(selected_sources) == 1:
                source = selected_sources[0]
        elif isinstance(raw, dict):
            source_id = None
            for key in ("sourceId", "source_id", "source", "sourceID"):
                value = raw.get(key)
                if isinstance(value, str) and value.strip():
                    source_id = value.strip()
                    break
            if source_id:
                source = by_id.get(source_id)
            if not source:
                for key in ("id", "citationId", "citation_id"):
                    value = raw.get(key)
                    if isinstance(value, str) and value.strip() in by_id:
                        source = by_id[value.strip()]
                        break
            if not source:
                title = raw.get("title") or raw.get("sourceTitle")
                if isinstance(title, str):
                    source = by_title.get(title.strip().lower())
            if not source and len(selected_sources) == 1:
                source = selected_sources[0]
            page = _safe_int(raw.get("page") or raw.get("pageNumber"), 1)
            quote = _to_text(raw.get("quote") or raw.get("text"))
            quote_ar_log = _str_or_none(raw.get("quoteAr") or raw.get("quote_ar"))
        else:
            continue

        if not source:
            continue
        citation = _citation_for_source(source, page, quote, quote_ar_log)
        base_id = citation["id"]
        if base_id in used_ids:
            suffix = 2
            while f"{base_id}-{suffix}" in used_ids:
                suffix += 1
            citation["id"] = f"{base_id}-{suffix}"
        used_ids.add(citation["id"])
        normalized.append(citation)
    return normalized


def generate_summary(course_id: str, scope: StudyScope, mode: str) -> dict:
    return asyncio.run(_generate_summary_async(course_id, scope, mode))


async def _generate_summary_async(course_id: str, scope: StudyScope, mode: str) -> dict:
    course = DB.get_course(course_id)
    if not course:
        raise ValueError(f"Course {course_id} not found")
    sections = DB.list_sections(course_id)
    sources = DB.list_sources(course_id)
    if mode not in SUMMARY_MODES:
        mode = "comprehensive"

    selected_sections, selected_sources, _, context = _build_material(
        course_id, sections, sources, scope, max_chars_per_source=2500
    )
    scope_labels = _scope_label(course, sections, sources, scope)
    canonical_scope = _canonical_scope(scope)
    cache_id = (
        f"cache-{course_id}-{mode}-"
        f"{hashlib.sha256(f'{canonical_scope}|{context}'.encode('utf-8')).hexdigest()[:16]}"
    )
    cached = DB.get_study_cache_by_id(cache_id)
    if cached:
        try:
            return SummaryResult.model_validate(json.loads(cached["result"])).model_dump()
        except Exception:
            pass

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
        f"{_available_sources_summary(selected_sources)}\n\n"
        f"MATERIAL:\n{context}"
    )

    try:
        result = await structured_call(system, user, _SummaryResult, temperature=0.4)
    except Exception as exc:
        raise RuntimeError(f"Summary generation failed: {exc}")

    blocks = _normalize_blocks(result.blocks)
    if not blocks:
        raise RuntimeError("Summary generation returned no content")
    citations = _normalize_summary_citations(result.citations, selected_sources)

    out = {
        "mode": mode,
        "title": _to_text(result.title) or f"{mode.title()} Summary",
        "titleAr": _str_or_none(result.titleAr),
        "blocks": blocks,
        "citations": citations,
        "generatedAt": _now(),
        "scopeLabels": scope_labels,
    }
    out = SummaryResult.model_validate(out).model_dump()

    DB.set_study_cache(
        {
            "id": cache_id,
            "course_id": course_id,
            "scope": canonical_scope,
            "mode": mode,
            "result": json.dumps(out, ensure_ascii=False),
            "generated_at": out["generatedAt"],
        }
    )
    return out


def _resolve_question_source(
    raw_question: dict,
    raw_citation: dict,
    sources_by_id: dict[str, dict],
    sources_by_title: dict[str, dict],
    selected_sources: list[dict],
) -> Optional[dict]:
    for value in (
        raw_question.get("sourceId"),
        raw_question.get("source_id"),
        raw_citation.get("sourceId"),
        raw_citation.get("source_id"),
    ):
        if isinstance(value, str) and value.strip() in sources_by_id:
            return sources_by_id[value.strip()]
    for value in (
        raw_citation.get("id"),
        raw_citation.get("citationId"),
        raw_citation.get("citation_id"),
    ):
        if not isinstance(value, str):
            continue
        text = value.strip()
        if text in sources_by_id:
            return sources_by_id[text]
        match = re.match(r"^cit-(.+)-p\d+$", text)
        if match and match.group(1) in sources_by_id:
            return sources_by_id[match.group(1)]
    for value in (raw_question.get("sourceTitle"), raw_citation.get("title")):
        if isinstance(value, str):
            source = sources_by_title.get(value.strip().lower())
            if source:
                return source
    if selected_sources:
        return selected_sources[0]
    return None


def _question_citation(
    raw_question: dict,
    source: Optional[dict],
    selected_sections: list[dict],
    course: dict,
) -> dict:
    raw_citation = raw_question.get("citation")
    if not isinstance(raw_citation, dict):
        raw_citation = {}
    page = _safe_int(raw_citation.get("page") or raw_question.get("page"), 1)
    quote = _to_text(raw_citation.get("quote") or raw_question.get("quote"))
    quote_ar = _str_or_none(raw_citation.get("quoteAr") or raw_citation.get("quote_ar"))
    if source:
        return _citation_for_source(source, page, quote, quote_ar)
    section = selected_sections[0] if selected_sections else None
    title = (
        (section.get("title") if section else None)
        or course.get("title")
        or course.get("code")
        or "Course"
    )
    title_ar = section.get("title_ar") if section else None
    fallback_key = section["id"] if section else (course.get("id") or "course")
    if not quote and section:
        quote = _to_text(section.get("prompt"))
    return {
        "id": f"cit-{fallback_key}-p{page}",
        "sourceId": "",
        "title": title,
        "titleAr": title_ar,
        "page": page,
        "quote": quote,
        "quoteAr": quote_ar,
    }


def _normalize_question_type(raw_type, has_options: bool) -> str:
    text = _to_text(raw_type).lower().replace("_", "-")
    aliases = {
        "mcq": "multiple-choice",
        "mc": "multiple-choice",
        "multiple-choice": "multiple-choice",
        "multiple choice": "multiple-choice",
        "true-false": "true-false",
        "true/false": "true-false",
        "true false": "true-false",
        "tf": "true-false",
        "boolean": "true-false",
        "short-answer": "short-answer",
        "short answer": "short-answer",
        "short": "short-answer",
        "open": "short-answer",
        "text": "short-answer",
    }
    if text in aliases:
        return aliases[text]
    return "multiple-choice" if has_options else "short-answer"


def _normalize_question(
    raw: dict,
    index: int,
    course_id: str,
    course: dict,
    options: dict,
    selected_sections: list[dict],
    selected_sources: list[dict],
    sources_by_id: dict[str, dict],
    sources_by_title: dict[str, dict],
    used_ids: set[str],
) -> Optional[dict]:
    raw_citation = raw.get("citation") if isinstance(raw.get("citation"), dict) else {}
    source = _resolve_question_source(
        raw, raw_citation or {}, sources_by_id, sources_by_title, selected_sources
    )

    prompt = _to_text(raw.get("prompt") or raw.get("question"))
    if not prompt:
        return None

    options_list = _str_list(raw.get("options")) or []
    options_ar_raw = _str_list(raw.get("optionsAr") or raw.get("options_ar"))
    raw_type = _normalize_question_type(raw.get("type"), len(options_list) >= 2)
    acceptable_keywords = _str_list(
        raw.get("acceptableKeywords") or raw.get("acceptable_keywords")
    )
    candidate = _to_text(
        raw.get("correctAnswer")
        or raw.get("correct_answer")
        or raw.get("answer")
    )
    correct_ar = _str_or_none(
        raw.get("correctAnswerAr") or raw.get("correct_answer_ar")
    )
    if raw_type == "short-answer" and not candidate and acceptable_keywords:
        candidate = acceptable_keywords[0]

    options_out: Optional[list[str]] = None
    options_ar_out: Optional[list[str]] = None

    if raw_type == "multiple-choice":
        if len(options_list) < 2:
            raw_type = "short-answer"
        else:
            candidate_index: Optional[int] = None
            if candidate:
                lowered = candidate.lower()
                for opt_index, option in enumerate(options_list):
                    if option.lower() == lowered:
                        candidate_index = opt_index
                        break
                if candidate_index is None:
                    reference = lowered.strip().rstrip(".) ").strip()
                    if len(reference) == 1 and reference.isalpha():
                        alpha_index = ord(reference) - ord("a")
                        if 0 <= alpha_index < len(options_list):
                            candidate_index = alpha_index
                    elif reference.isdigit():
                        number_index = int(reference) - 1
                        if 0 <= number_index < len(options_list):
                            candidate_index = number_index
            if candidate_index is None:
                raw_type = "short-answer"
            else:
                candidate = options_list[candidate_index]
                options_out = options_list
                if options_ar_raw and len(options_ar_raw) == len(options_list):
                    options_ar_out = options_ar_raw
                    correct_ar = options_ar_raw[candidate_index]
                else:
                    options_ar_out = None

    if raw_type == "true-false":
        lowered = candidate.strip().lower()
        if lowered in ("true", "t", "yes", "y", "1", "correct", "صح", "صحيح"):
            candidate = "True"
            true_false_index = 0
        elif lowered in ("false", "f", "no", "n", "0", "incorrect", "خطأ", "خاطئ"):
            candidate = "False"
            true_false_index = 1
        else:
            raw_type = "short-answer"
            true_false_index = None
        if raw_type == "true-false" and true_false_index is not None:
            options_out = ["True", "False"]
            if options_ar_raw and len(options_ar_raw) == 2:
                options_ar_out = options_ar_raw
                correct_ar = options_ar_raw[true_false_index]
            else:
                options_ar_out = None

    if raw_type == "short-answer":
        options_out = None
        options_ar_out = None

    if not candidate:
        return None

    question_id = _to_text(raw.get("id")) or f"q-{index + 1}"
    if question_id in used_ids:
        suffix = 2
        base_id = question_id
        while f"{base_id}-{suffix}" in used_ids:
            suffix += 1
        question_id = f"{base_id}-{suffix}"
    used_ids.add(question_id)

    requested_difficulty = options.get("difficulty")
    if requested_difficulty not in DIFFICULTIES:
        requested_difficulty = "medium"
    difficulty = _to_text(raw.get("difficulty")).lower()
    if difficulty not in DIFFICULTIES:
        difficulty = requested_difficulty

    section_id = raw.get("sectionId") or raw.get("section_id")
    if not isinstance(section_id, str) or not section_id.strip():
        section_id = None
    chapter_id = raw.get("chapterId") or raw.get("chapter_id")
    if not isinstance(chapter_id, str) or not chapter_id.strip():
        chapter_id = None

    return {
        "id": question_id,
        "courseId": course_id,
        "sectionId": section_id,
        "sourceId": source["id"] if source else "",
        "chapterId": chapter_id,
        "topic": _to_text(raw.get("topic"))
        or (source.get("title") if source else "")
        or "General",
        "topicAr": _str_or_none(raw.get("topicAr") or raw.get("topic_ar")),
        "type": raw_type,
        "difficulty": difficulty,
        "prompt": prompt,
        "promptAr": _str_or_none(raw.get("promptAr") or raw.get("prompt_ar")),
        "options": options_out,
        "optionsAr": options_ar_out,
        "correctAnswer": candidate,
        "correctAnswerAr": correct_ar,
        "acceptableKeywords": acceptable_keywords,
        "hint": _to_text(raw.get("hint") or raw.get("hint_ar")),
        "hintAr": _str_or_none(raw.get("hintAr") or raw.get("hint_ar")),
        "explanation": _to_text(raw.get("explanation")),
        "explanationAr": _str_or_none(raw.get("explanationAr") or raw.get("explanation_ar")),
        "citation": _question_citation(raw, source, selected_sections, course),
    }


def generate_quiz(course_id: str, scope: StudyScope, options: dict) -> list[dict]:
    return asyncio.run(_generate_quiz_async(course_id, scope, options))


async def _generate_quiz_async(course_id: str, scope: StudyScope, options: dict) -> list[dict]:
    course = DB.get_course(course_id)
    if not course:
        raise ValueError(f"Course {course_id} not found")
    sections = DB.list_sections(course_id)
    sources = DB.list_sources(course_id)

    try:
        count = int(options.get("count", 5))
    except (TypeError, ValueError):
        count = 5
    count = max(1, min(50, count))
    qtype = _to_text(options.get("type")) or "mixed"
    difficulty = options.get("difficulty")
    if difficulty not in DIFFICULTIES:
        difficulty = None

    selected_sections, selected_sources, _, context = _build_material(
        course_id, sections, sources, scope, max_chars_per_source=2000
    )
    scope_labels = _scope_label(course, sections, sources, scope)

    system = (
        f"You are a quiz author. Write {count} quiz questions based ONLY on the "
        "provided course material. Each question needs: id, courseId, sourceId "
        "(a real source id), sectionId (optional), chapterId (optional), topic, "
        "type (multiple-choice/short-answer/true-false), difficulty, prompt, "
        "options (for multiple-choice/true-false), correctAnswer, acceptableKeywords, "
        "hint, explanation, and a citation (id, sourceId, title, page, quote). "
        "Return a JSON object with a 'questions' array. Use real source ids from "
        "the available list. For multiple-choice, correctAnswer must be one of options."
    )
    difficulty_line = f" Target difficulty: {difficulty}." if difficulty else ""
    type_line = f" Question type: {qtype}." if qtype != "mixed" else " Mix question types."
    user = (
        f"COURSE: {course.get('title') or course.get('code') or course_id}\n"
        f"COUNT: {count}{type_line}{difficulty_line}\n"
        f"SCOPE LABELS: {', '.join(scope_labels)}\n\n"
        f"AVAILABLE SOURCES:\n{_available_sources_summary(selected_sources)}\n\n"
        f"MATERIAL:\n{context}"
    )

    class _QuizSet(BaseModel):
        questions: list[dict]

    try:
        result = await structured_call(system, user, _QuizSet, temperature=0.5)
    except Exception as exc:
        raise RuntimeError(f"Quiz generation failed: {exc}")

    sources_by_id = {source["id"]: source for source in selected_sources}
    sources_by_title = {
        source["title"].strip().lower(): source
        for source in selected_sources
        if isinstance(source.get("title"), str) and source["title"].strip()
    }
    normalized: list[dict] = []
    used_ids: set[str] = set()
    normalize_options = {"type": qtype, "difficulty": difficulty, "count": count}

    for index, raw in enumerate(result.questions or []):
        if not isinstance(raw, dict):
            continue
        question = _normalize_question(
            raw,
            index,
            course_id,
            course,
            normalize_options,
            selected_sections,
            selected_sources,
            sources_by_id,
            sources_by_title,
            used_ids,
        )
        if question:
            normalized.append(question)
        if len(normalized) >= count:
            break

    if not normalized:
        raise RuntimeError("Quiz generation returned no valid questions")
    return normalized
