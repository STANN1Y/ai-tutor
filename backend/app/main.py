"""FastAPI application: the HTTP layer for the Margin RAG tutor.

Run:

    python -m app.main

or with uvicorn directly:

    uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import Database
from app.routers import citations, courses, health, study, turns

# Initialize the database schema on import (idempotent).
Database()

app = FastAPI(title="Margin RAG Backend", version="0.1.0")

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()] or [
    "http://localhost:4300",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(courses.router)
app.include_router(turns.router)
app.include_router(citations.router)
app.include_router(study.router)
app.include_router(health.router)


@app.get("/api")
def root():
    return {"service": "margin-backend", "status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
