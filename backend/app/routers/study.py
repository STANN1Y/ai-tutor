"""Study router: structured summaries and quizzes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.db import Database
from app.schemas import StudyScope
from app.services.study import generate_summary, generate_quiz

DB = Database()
router = APIRouter()


@router.post("/api/courses/{course_id}/study/summary")
def summary(course_id: str, scope: StudyScope, mode: str = "comprehensive"):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        return generate_summary(course_id, scope, mode)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Summary generation failed: {exc}")


@router.post("/api/courses/{course_id}/study/quiz")
def quiz(course_id: str, scope: StudyScope, count: int = 5, type: str = "mixed", difficulty: str | None = None):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        questions = generate_quiz(
            course_id,
            scope,
            {"count": count, "type": type, "difficulty": difficulty},
        )
        return questions
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Quiz generation failed: {exc}")
