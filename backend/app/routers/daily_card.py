"""Daily card router."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Body, HTTPException

from app.db import Database
from app.schemas import DailyCard

DB = Database()
router = APIRouter()


@router.get("/api/courses/{course_id}/daily-card")
def get_today(course_id: str):
    today = date.today().isoformat()
    row = DB.get_daily_card(course_id, today)
    if not row:
        return {"id": None, "sectionId": None, "prompt": None, "date": today, "answered": False, "answer": None}
    return DailyCard(
        id=row["id"],
        sectionId=row["section_id"],
        prompt=row["prompt"],
        promptAr=row.get("prompt_ar"),
        date=row["date"],
        answered=bool(row.get("answered")),
        answer=row.get("answer"),
    )


@router.post("/api/courses/{course_id}/daily-card")
def answer_card(course_id: str, answer: str = Body(embed=True)):
    row = DB.get_daily_card(course_id, date.today().isoformat())
    if not row:
        raise HTTPException(status_code=404, detail="No card today")
    updated = DB.answer_daily_card(row["id"], answer)
    if not updated:
        raise HTTPException(status_code=404, detail="No card today")
    return DailyCard(
        id=updated["id"],
        sectionId=updated["section_id"],
        prompt=updated["prompt"],
        promptAr=updated.get("prompt_ar"),
        date=updated["date"],
        answered=bool(updated.get("answered")),
        answer=updated.get("answer"),
    )
