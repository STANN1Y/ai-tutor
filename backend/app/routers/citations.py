"""Citations router."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.db import Database

DB = Database()
router = APIRouter()


@router.get("/api/citations/{citation_id}")
def get_citation(citation_id: str):
    row = DB.get_citation(citation_id)
    if not row:
        raise HTTPException(status_code=404, detail="Citation not found")
    return {
        "id": row["id"],
        "sourceId": row.get("source_id"),
        "title": row.get("title"),
        "titleAr": row.get("title_ar"),
        "page": row.get("page") or 0,
        "quote": row.get("quote"),
        "quoteAr": row.get("quote_ar"),
        "pageImageUrl": row.get("page_image_url"),
        "bbox": DB.json_loads(row.get("bbox")),
    }
