"""Study router: structured summaries and quizzes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.db import Database
from app.schemas import StudyScope, SummaryRequest, QuizRequest
from app.services.study import ScopeError, generate_summary, generate_quiz

DB = Database()
router = APIRouter()


@router.post("/api/courses/{course_id}/study/summary")
def summary(course_id: str, request: SummaryRequest):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        return generate_summary(course_id, request.scope, request.mode)
    except ScopeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Summary generation failed: {exc}")


@router.post("/api/courses/{course_id}/study/quiz")
def quiz(course_id: str, request: QuizRequest):
    if not DB.get_course(course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        questions = generate_quiz(
            course_id,
            request.scope,
            {"count": request.count, "type": request.type, "difficulty": request.difficulty},
        )
        return questions
    except ScopeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Quiz generation failed: {exc}")
