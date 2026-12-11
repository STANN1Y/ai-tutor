"""Course, section, and source routers."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse

from app.config import settings
from app.db import Database
from app.schemas import (
    Course,
    Section,
    Source,
    CreateCourseInput,
    AddRichSourceInput,
    UpdateSourceInput,
)
from app.services.ingestion import process_file, process_paste, process_link, seed_from_processed_md

DB = Database()
router = APIRouter()


def _row_to_course(row: dict) -> Course:
    return Course(
        id=row["id"],
        code=row["code"],
        title=row["title"],
        titleAr=row.get("title_ar"),
        term=row.get("term"),
        termAr=row.get("term_ar"),
        cover=row.get("cover") or "cobalt",
        sections=[
            Section(
                id=s["id"],
                title=s["title"],
                titleAr=s.get("title_ar"),
                order=s.get("order_index", 0),
                prerequisites=DB.json_loads(s.get("prerequisites"), []),
                state=s.get("state") or "not-started",
                sourceIds=DB.json_loads(s.get("source_ids"), []),
                prompt=s.get("prompt"),
                promptAr=s.get("prompt_ar"),
            )
            for s in DB.list_sections(row["id"])
        ],
        createdAt=row["created_at"],
    )


def _row_to_source(row: dict) -> Source:
    return Source(
        id=row["id"],
        title=row["title"],
        titleAr=row.get("title_ar"),
        kind=row["kind"],
        group=row["group"],
        autoGroup=row["auto_group"],
        needsReview=bool(row.get("needs_review")),
        reviewReason=row.get("review_reason"),
        reviewReasonAr=row.get("review_reason_ar"),
        processingState=row.get("processing_state") or "ready",
        pages=row.get("pages"),
        chapters=DB.json_loads(row.get("chapters"), []),
        examYear=row.get("exam_year"),
        examType=row.get("exam_type"),
        examTypeAr=row.get("exam_type_ar"),
        url=row.get("url"),
        pastedText=row.get("pasted_text"),
        originalFileName=row.get("original_file_name"),
        originalSize=row.get("original_size"),
        sectionIds=DB.json_loads(row.get("section_ids"), []),
        addedAt=row["added_at"],
    )


@router.get("/api/courses", response_model=list[Course])
def list_courses():
    return [_row_to_course(r) for r in DB.list_courses()]


@router.get("/api/courses/{course_id}", response_model=Course)
def get_course(course_id: str):
    row = DB.get_course(course_id)
    if not row:
        raise HTTPException(status_code=404, detail="Course not found")
    return _row_to_course(row)


@router.post("/api/courses", response_model=Course, status_code=201)
def create_course(payload: CreateCourseInput):
    import uuid

    course_id = f"course-{uuid.uuid4().hex[:12]}"
    code = (payload.code or "").strip().upper() or payload.title.strip().upper().replace(" ", "")[:6] or "COURSE"
    row = {
        "id": course_id,
        "code": code,
        "title": payload.title.strip(),
        "title_ar": None,
        "term": payload.term,
        "term_ar": None,
        "cover": payload.cover or "cobalt",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    DB.create_course(row)
    created = DB.get_course(course_id)
    return _row_to_course(created)


@router.get("/api/courses/{course_id}/sources", response_model=list[Source])
def list_sources(course_id: str):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    return [_row_to_source(r) for r in DB.list_sources(course_id)]


@router.post("/api/courses/{course_id}/sources", response_model=list[Source], status_code=201)
async def add_source(
    course_id: str,
    files: Optional[list[UploadFile]] = File(None),
    kind: Optional[str] = Form(None),
    group: Optional[str] = Form(None),
    exam_year: Optional[str] = Form(None),
    exam_type: Optional[str] = Form(None),
    json_payload: Optional[str] = Form(None),
):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")

    if json_payload:
        # Rich source (link / pasted text) as JSON body.
        import json as _json

        data = _json.loads(json_payload)
        payload = AddRichSourceInput(**data)
        if payload.kind == "link" and payload.url:
            return [await process_link(course_id, payload.title, payload.url, payload.group)]
        if payload.pastedText:
            return [(await process_paste(course_id, payload.title, payload.pastedText, payload.kind, payload.group))[0]]
        raise HTTPException(status_code=400, detail="Rich source needs a url or pastedText")

    if not files:
        raise HTTPException(status_code=400, detail="No file or JSON payload provided")

    sources: list[Source] = []
    import tempfile
    for file in files:
        resolved_kind = kind or _infer_kind(file.filename)
        contents = await file.read()
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=Path(file.filename).suffix if file.filename else "")
        tmp.write(contents)
        tmp.close()
        tmp_path = Path(tmp.name)

        try:
            source, _section = await process_file(course_id, tmp_path, file.filename or "upload", resolved_kind, group)
        finally:
            tmp_path.unlink(missing_ok=True)
        sources.append(source)

    return sources


@router.patch("/api/courses/{course_id}/sources/{source_id}", response_model=Source)
def update_source(course_id: str, source_id: str, patch: UpdateSourceInput):
    if not DB.get_source(source_id):
        raise HTTPException(status_code=404, detail="Source not found")
    data = patch.model_dump(exclude_unset=True)
    updated = DB.update_source(source_id, data)
    if not updated:
        raise HTTPException(status_code=404, detail="Source not found")
    return _row_to_source(updated)


@router.get("/api/courses/{course_id}/sections/{section_id}", response_model=Section)
def get_section(course_id: str, section_id: str):
    row = DB.get_section(section_id)
    if not row or row["course_id"] != course_id:
        raise HTTPException(status_code=404, detail="Section not found")
    return Section(
        id=row["id"],
        title=row["title"],
        titleAr=row.get("title_ar"),
        order=row.get("order_index", 0),
        prerequisites=DB.json_loads(row.get("prerequisites"), []),
        state=row.get("state") or "not-started",
        sourceIds=DB.json_loads(row.get("source_ids"), []),
        prompt=row.get("prompt"),
        promptAr=row.get("prompt_ar"),
    )


def _infer_kind(filename: str) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return "pdf"
    if lower.endswith((".ppt", ".pptx")):
        return "slides"
    if lower.endswith((".md", ".txt")):
        return "notes"
    return "other"
