"""Course, section, and source routers."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile as StarletteUploadFile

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
async def add_source(course_id: str, request: Request):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")

    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid JSON payload")
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Invalid JSON payload")
        try:
            payload = AddRichSourceInput(**body)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid source payload: {exc}")
        return [await _store_rich_source(course_id, payload)]

    form = await request.form()
    json_payload = form.get("json_payload")
    if isinstance(json_payload, str) and json_payload.strip():
        try:
            payload = AddRichSourceInput(**json.loads(json_payload))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid source payload: {exc}")
        return [await _store_rich_source(course_id, payload)]

    uploads = [
        item for item in form.getlist("files")
        if isinstance(item, StarletteUploadFile)
    ]
    if not uploads:
        raise HTTPException(status_code=400, detail="No file or JSON payload provided")

    kind = _form_text(form, "kind")
    group = _form_text(form, "group")
    exam_year = _form_text(form, "examYear") or _form_text(form, "exam_year")
    exam_type = _form_text(form, "examType") or _form_text(form, "exam_type")

    sources: list[Source] = []
    import tempfile
    for file in uploads:
        filename = file.filename or "upload"
        resolved_kind = kind or _infer_kind(filename)
        contents = await file.read()
        tmp = tempfile.NamedTemporaryFile(
            delete=False, suffix=Path(filename).suffix if filename else ""
        )
        tmp.write(contents)
        tmp.close()
        tmp_path = Path(tmp.name)

        try:
            source, _section = await process_file(
                course_id, tmp_path, filename, resolved_kind, group
            )
        finally:
            tmp_path.unlink(missing_ok=True)

        updates: dict = {}
        if exam_year:
            updates["exam_year"] = exam_year
        if exam_type:
            updates["exam_type"] = exam_type
        if updates:
            row = DB.update_source(source.id, updates)
            if row:
                source = _row_to_source(row)
        sources.append(source)

    return sources


def _form_text(form, key: str) -> Optional[str]:
    value = form.get(key)
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return None


async def _store_rich_source(course_id: str, payload: AddRichSourceInput) -> Source:
    if payload.kind == "link":
        if not payload.url:
            raise HTTPException(status_code=400, detail="Link source needs a url")
        source = await process_link(course_id, payload.title, payload.url, payload.group)
    elif payload.pastedText:
        source, _section = await process_paste(
            course_id, payload.title, payload.pastedText, payload.kind, payload.group
        )
    else:
        raise HTTPException(status_code=400, detail="Rich source needs a url or pastedText")

    updates: dict = {}
    if payload.examYear:
        updates["exam_year"] = payload.examYear
    if payload.examType:
        updates["exam_type"] = payload.examType
    if payload.chapters is not None:
        updates["chapters"] = json.dumps(payload.chapters, ensure_ascii=False)
    if updates:
        row = DB.update_source(source.id, updates)
        if row:
            source = _row_to_source(row)
    return source


@router.patch("/api/courses/{course_id}/sources/{source_id}", response_model=Source)
def update_source(course_id: str, source_id: str, patch: UpdateSourceInput):
    existing = DB.get_source(source_id)
    if not existing or existing.get("course_id") != course_id:
        raise HTTPException(status_code=404, detail="Source not found")

    data = patch.model_dump(exclude_unset=True)
    field_map = {
        "title": "title",
        "kind": "kind",
        "group": "group",
        "needsReview": "needs_review",
        "examYear": "exam_year",
        "examType": "exam_type",
    }
    db_patch: dict = {}
    for key, value in data.items():
        if key == "chapters":
            db_patch["chapters"] = json.dumps(value or [], ensure_ascii=False)
        elif key in field_map:
            if key == "needsReview":
                db_patch[field_map[key]] = int(bool(value))
            else:
                db_patch[field_map[key]] = value

    updated = DB.update_source(source_id, db_patch)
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
