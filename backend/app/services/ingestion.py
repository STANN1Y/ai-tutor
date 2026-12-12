"""Source ingestion pipeline.

Converts uploaded material to Markdown (``ingestion.convert``), chunks it
(``ingestion.chunker``), indexes it into the per-course Chroma database
(``ingestion.vector_store``), and records a :class:`Section` + :class:`Source`
in SQLite.

One ingested file = one section. The section id is the Markdown stem, which is
also the Chroma ``section`` metadata, so retrieval can be scoped to a section
via ``where={"section": <section_id>}``.
"""

from __future__ import annotations

import asyncio
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

# Make the top-level ``ingestion`` package importable when this module is loaded
# from ``backend/app/services``.
import sys
from pathlib import Path as _P

_BACKEND = _P(__file__).resolve().parent.parent.parent  # backend/
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from ingestion.convert import convert_file
from ingestion.chunker import chunk_file, file_hash, list_courses, list_files
from ingestion.vector_store import Library

from app.config import settings
from app.db import Database
from app.schemas import Source, Section

DB = Database()


def _slugify(stem: str) -> str:
    return re.sub(r"[^\w\-]+", "-", stem, flags=re.UNICODE).strip("-").lower() or "document"


def _infer_kind(filename: str) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return "pdf"
    if lower.endswith((".ppt", ".pptx")):
        return "slides"
    if lower.endswith((".md", ".txt")):
        return "notes"
    if lower.endswith((".doc", ".docx")):
        return "notes"
    return "other"


def _infer_group(kind: str, title: str) -> str:
    lower = title.lower()
    if kind == "book" or ("chapter" in lower or "textbook" in lower or "reader" in lower):
        return "books"
    if kind in ("slides", "notes") or ("lecture" in lower or "week" in lower):
        return "lectures"
    if kind in ("past-exam", "question-set") or ("exam" in lower or "midterm" in lower or "final" in lower):
        return "exams"
    if kind == "explanation" or ("explain" in lower or "guide" in lower or "summary" in lower):
        return "explanations"
    if kind == "past-exam" or ("quiz" in lower):
        return "exams"
    return "other"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def generate_prompt(course_title: str, section_text: str) -> Optional[str]:
    """Best-effort LLM-generated study prompt for a section. Never raises."""
    try:
        from app.llm import astream_text

        system = (
            "You write a single, short, open-ended study prompt (one or two sentences) "
            "for a course section. Use only the provided section text. "
            "Return ONLY the prompt, no labels, no quotation marks, no extra explanation."
        )
        user = f"Course: {course_title}\n\nSection text (first part):\n{section_text[:2500]}"
        chunks = []
        async for piece in astream_text(system, user, temperature=0.4):
            chunks.append(piece)
        prompt = "".join(chunks).strip().strip('"').strip()
        return prompt or None
    except Exception:
        return None


def _md_path_for(course_id: str, section_id: str) -> Path:
    return Path(settings.DATA_ROOT) / course_id / f"{section_id}.md"


async def process_file(
    course_id: str,
    file_path: Path,
    filename: str,
    kind: str,
    group: Optional[str] = None,
) -> tuple[Source, Section]:
    """Convert + index an uploaded file and create its Source + Section rows."""
    course_dir = Path(settings.DATA_ROOT) / course_id
    course_dir.mkdir(parents=True, exist_ok=True)

    before = {p.name for p in course_dir.glob("*.md")}
    used_sections = {name[:-3] for name in before}

    status, note = convert_file(
        file_path, course_dir, course_id, None, used_sections,
        original_name=filename,
    )
    if status == "failed":
        if note == "no text extracted":
            raise RuntimeError("Could not extract any text from this file. If it's a scanned PDF or image-based document, OCR is required but not available on this system. Try uploading a text-based PDF, a text file, or paste the content directly.")
        raise RuntimeError(f"Conversion failed: {note}")
    # "warning" means conversion succeeded but some pages were unreadable - that's OK
    if status == "warning":
        print(f"Warning during conversion: {note}")

    after = {p.name for p in course_dir.glob("*.md")}
    new_files = after - before
    if not new_files:
        raise RuntimeError("Conversion produced no Markdown output")
    md_name = sorted(new_files)[-1]
    section_id = md_name[:-3]  # stem == Chroma section metadata

    md_path = course_dir / md_name
    section_text = md_path.read_text(encoding="utf-8", errors="replace")

    # Index into Chroma (re-sync skips unchanged files).
    library = Library(root=settings.CHROMA_ROOT)
    course_dir_for_index = Path(settings.DATA_ROOT) / course_id
    md_files = list_files(course_dir_for_index)
    library.sync_course(course_id, md_files, chunk_file, file_hash)

    # Section row.
    # Use the original filename (stem) as the section title so users see the
    # file name, not a temp-file-derived UUID-like section id.
    section_title = Path(filename).stem
    section = {
        "id": section_id,
        "course_id": course_id,
        "title": section_title,
        "title_ar": None,
        "order_index": len(DB.list_sections(course_id)) + 1,
        "prerequisites": json.dumps([]),
        "state": "not-started",
        "source_ids": json.dumps([]),  # filled after source is created
        "prompt": None,
        "prompt_ar": None,
    }
    DB.create_section(section)

    # Source row.
    source_id = f"src-{uuid.uuid4().hex[:12]}"
    resolved_group = group or _infer_group(kind, filename)
    source = {
        "id": source_id,
        "course_id": course_id,
        "title": filename,
        "title_ar": None,
        "kind": kind,
        "group": resolved_group,
        "auto_group": resolved_group,
        "needs_review": int(resolved_group == "needs-review"),
        "review_reason": None,
        "review_reason_ar": None,
        "processing_state": "ready",
        "pages": None,
        "chapters": json.dumps([]),
        "exam_year": None,
        "exam_type": None,
        "exam_type_ar": None,
        "url": None,
        "pasted_text": None,
        "original_file_name": filename,
        "original_size": file_path.stat().st_size if file_path.exists() else None,
        "section_ids": json.dumps([section_id]),
        "source_file": md_name,
        "added_at": _now(),
    }
    DB.create_source(source)

    # Link section -> source.
    section["source_ids"] = json.dumps([source_id])
    with DB.connect() as conn:
        conn.execute(
            "UPDATE sections SET source_ids = ? WHERE id = ?",
            (json.dumps([source_id]), section_id),
        )
        conn.commit()

    # Best-effort prompt generation.
    prompt = await generate_prompt(section["title"], section_text)
    if prompt:
        with DB.connect() as conn:
            conn.execute(
                "UPDATE sections SET prompt = ? WHERE id = ?", (prompt, section_id)
            )
            conn.commit()
        section["prompt"] = prompt

    source_out = Source(
        id=source["id"],
        title=source["title"],
        titleAr=source.get("title_ar"),
        kind=source["kind"],
        group=source["group"],
        autoGroup=source["auto_group"],
        needsReview=bool(source.get("needs_review")),
        reviewReason=source.get("review_reason"),
        reviewReasonAr=source.get("review_reason_ar"),
        processingState=source.get("processing_state") or "ready",
        pages=source.get("pages"),
        chapters=DB.json_loads(source.get("chapters"), []),
        examYear=source.get("exam_year"),
        examType=source.get("exam_type"),
        examTypeAr=source.get("exam_type_ar"),
        url=source.get("url"),
        pastedText=source.get("pasted_text"),
        originalFileName=source.get("original_file_name"),
        originalSize=source.get("original_size"),
        sectionIds=DB.json_loads(source.get("section_ids"), []),
        addedAt=source["added_at"],
    )
    section_out = Section(
        id=section["id"],
        title=section["title"],
        titleAr=section.get("title_ar"),
        order=section["order_index"],
        prerequisites=DB.json_loads(section.get("prerequisites"), []),
        state=section["state"],
        sourceIds=DB.json_loads(section.get("source_ids"), []),
        prompt=section.get("prompt"),
        promptAr=section.get("prompt_ar"),
    )
    return source_out, section_out


async def process_paste(
    course_id: str,
    title: str,
    text: str,
    kind: str = "notes",
    group: Optional[str] = None,
) -> tuple[Source, Section]:
    """Index pasted text as a new section + source."""
    course_dir = Path(settings.DATA_ROOT) / course_id
    course_dir.mkdir(parents=True, exist_ok=True)

    stem = _slugify(title)
    section_id = stem
    counter = 2
    while (course_dir / f"{section_id}.md").exists():
        section_id = f"{stem}-{counter}"
        counter += 1

    front = (
        "---\n"
        f'course: {json.dumps(course_id, ensure_ascii=False)}\n'
        f'section: {json.dumps(section_id, ensure_ascii=False)}\n'
        f'source: {json.dumps(title, ensure_ascii=False)}\n'
        "---\n\n"
    )
    md_path = course_dir / f"{section_id}.md"
    md_path.write_text(front + text.strip() + "\n", encoding="utf-8")

    library = Library(root=settings.CHROMA_ROOT)
    md_files = list_files(course_dir)
    library.sync_course(course_id, md_files, chunk_file, file_hash)

    section = {
        "id": section_id,
        "course_id": course_id,
        "title": title,
        "title_ar": None,
        "order_index": len(DB.list_sections(course_id)) + 1,
        "prerequisites": json.dumps([]),
        "state": "not-started",
        "source_ids": json.dumps([]),
        "prompt": None,
        "prompt_ar": None,
    }
    DB.create_section(section)

    source_id = f"src-{uuid.uuid4().hex[:12]}"
    resolved_group = group or _infer_group(kind, title)
    source = {
        "id": source_id,
        "course_id": course_id,
        "title": title,
        "title_ar": None,
        "kind": kind,
        "group": resolved_group,
        "auto_group": resolved_group,
        "needs_review": int(resolved_group == "needs-review"),
        "review_reason": None,
        "review_reason_ar": None,
        "processing_state": "ready",
        "pages": max(1, len(text) // 1200),
        "chapters": json.dumps([]),
        "exam_year": None,
        "exam_type": None,
        "exam_type_ar": None,
        "url": None,
        "pasted_text": text,
        "original_file_name": None,
        "original_size": len(text.encode("utf-8")),
        "section_ids": json.dumps([section_id]),
        "source_file": f"{section_id}.md",
        "added_at": _now(),
    }
    DB.create_source(source)

    with DB.connect() as conn:
        conn.execute(
            "UPDATE sections SET source_ids = ? WHERE id = ?",
            (json.dumps([source_id]), section_id),
        )
        conn.commit()

    prompt = await generate_prompt(title, text)
    if prompt:
        with DB.connect() as conn:
            conn.execute(
                "UPDATE sections SET prompt = ? WHERE id = ?", (prompt, section_id)
            )
            conn.commit()
        section["prompt"] = prompt

    source_out = Source(
        id=source["id"],
        title=source["title"],
        titleAr=source.get("title_ar"),
        kind=source["kind"],
        group=source["group"],
        autoGroup=source["auto_group"],
        needsReview=bool(source.get("needs_review")),
        reviewReason=source.get("review_reason"),
        reviewReasonAr=source.get("review_reason_ar"),
        processingState=source.get("processing_state") or "ready",
        pages=source.get("pages"),
        chapters=DB.json_loads(source.get("chapters"), []),
        examYear=source.get("exam_year"),
        examType=source.get("exam_type"),
        examTypeAr=source.get("exam_type_ar"),
        url=source.get("url"),
        pastedText=source.get("pasted_text"),
        originalFileName=source.get("original_file_name"),
        originalSize=source.get("original_size"),
        sectionIds=DB.json_loads(source.get("section_ids"), []),
        addedAt=source["added_at"],
    )
    section_out = Section(
        id=section["id"],
        title=section["title"],
        titleAr=section.get("title_ar"),
        order=section["order_index"],
        prerequisites=DB.json_loads(section.get("prerequisites"), []),
        state=section["state"],
        sourceIds=DB.json_loads(section.get("source_ids"), []),
        prompt=section.get("prompt"),
        promptAr=section.get("prompt_ar"),
    )
    return source_out, section_out


async def process_link(
    course_id: str, title: str, url: str, group: Optional[str] = None
) -> Source:
    """Record a link source (metadata only; no indexing in v1)."""
    source_id = f"src-{uuid.uuid4().hex[:12]}"
    resolved_group = group or _infer_group("link", title)
    source = {
        "id": source_id,
        "course_id": course_id,
        "title": title,
        "title_ar": None,
        "kind": "link",
        "group": resolved_group,
        "auto_group": resolved_group,
        "needs_review": int(resolved_group == "needs-review"),
        "review_reason": None,
        "review_reason_ar": None,
        "processing_state": "ready",
        "pages": None,
        "chapters": json.dumps([]),
        "exam_year": None,
        "exam_type": None,
        "exam_type_ar": None,
        "url": url,
        "pasted_text": None,
        "original_file_name": None,
        "original_size": None,
        "section_ids": json.dumps([]),
        "source_file": None,
        "added_at": _now(),
    }
    DB.create_source(source)
    return Source(
        id=source["id"],
        title=source["title"],
        titleAr=source.get("title_ar"),
        kind=source["kind"],
        group=source["group"],
        autoGroup=source["auto_group"],
        needsReview=bool(source.get("needs_review")),
        reviewReason=source.get("review_reason"),
        reviewReasonAr=source.get("review_reason_ar"),
        processingState=source.get("processing_state") or "ready",
        pages=source.get("pages"),
        chapters=DB.json_loads(source.get("chapters"), []),
        examYear=source.get("exam_year"),
        examType=source.get("exam_type"),
        examTypeAr=source.get("exam_type_ar"),
        url=source.get("url"),
        pastedText=source.get("pasted_text"),
        originalFileName=source.get("original_file_name"),
        originalSize=source.get("original_size"),
        sectionIds=DB.json_loads(source.get("section_ids"), []),
        addedAt=source["added_at"],
    )


def seed_from_processed_md() -> list[dict]:
    """Import every course folder in ``processed_md`` as a course + sections.

    Returns a list of created course summaries. Idempotent-ish: courses already
    present in SQLite are skipped.
    """
    from ingestion.chunker import list_courses, list_files

    created = []
    existing = {c["id"] for c in DB.list_courses()}
    for course_dir in list_courses(settings.DATA_ROOT):
        course_id = course_dir.name
        if course_id in existing:
            continue
        # Create course.
        code = course_id.upper().replace("_", " ")
        course = {
            "id": course_id,
            "code": code,
            "title": course_id.replace("-", " ").replace("_", " ").title(),
            "title_ar": None,
            "term": None,
            "term_ar": None,
            "cover": "cobalt",
            "created_at": _now(),
        }
        DB.create_course(course)
        order = 1
        for md_file in list_files(course_dir):
            section_id = md_file.stem
            md_text = md_file.read_text(encoding="utf-8", errors="replace")
            source_id = f"src-{uuid.uuid4().hex[:12]}"
            # Source row.
            source = {
                "id": source_id,
                "course_id": course_id,
                "title": md_file.name,
                "title_ar": None,
                "kind": "notes",
                "group": "lectures",
                "auto_group": "lectures",
                "needs_review": 0,
                "review_reason": None,
                "review_reason_ar": None,
                "processing_state": "ready",
                "pages": max(1, len(md_text) // 1200),
                "chapters": json.dumps([]),
                "exam_year": None,
                "exam_type": None,
                "exam_type_ar": None,
                "url": None,
                "pasted_text": md_text,
                "original_file_name": md_file.name,
                "original_size": md_file.stat().st_size,
                "section_ids": json.dumps([section_id]),
                "source_file": md_file.name,
                "added_at": _now(),
            }
            DB.create_source(source)
            # Section row.
            section = {
                "id": section_id,
                "course_id": course_id,
                "title": section_id.replace("-", " ").title(),
                "title_ar": None,
                "order_index": order,
                "prerequisites": json.dumps([]),
                "state": "not-started",
                "source_ids": json.dumps([source_id]),
                "prompt": None,
                "prompt_ar": None,
            }
            DB.create_section(section)
            order += 1
            created.append(
                {"course": course_id, "section": section_id, "source": source_id}
            )
        # Index the course into Chroma.
        library = Library(root=settings.CHROMA_ROOT)
        md_files = list_files(course_dir)
        library.sync_course(course_id, md_files, chunk_file, file_hash)
    return created
