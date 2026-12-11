"""SQLite schema and repository helpers.

Metadata (courses, sections, sources, turns, citations, daily cards) lives in
SQLite. Per-course vector indexes remain in Chroma (``chroma_db/<course_id>/``)
and are managed by :mod:`ingestion.vector_store`.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Optional

from app.config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS courses (
    id           TEXT PRIMARY KEY,
    code         TEXT NOT NULL,
    title        TEXT NOT NULL,
    title_ar     TEXT,
    term         TEXT,
    term_ar      TEXT,
    cover        TEXT NOT NULL DEFAULT 'cobalt',
    created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sections (
    id            TEXT PRIMARY KEY,
    course_id     TEXT NOT NULL REFERENCES courses(id),
    title         TEXT NOT NULL,
    title_ar      TEXT,
    order_index   INTEGER NOT NULL,
    prerequisites TEXT NOT NULL DEFAULT '[]',
    state         TEXT NOT NULL DEFAULT 'not-started',
    source_ids    TEXT NOT NULL DEFAULT '[]',
    prompt        TEXT,
    prompt_ar     TEXT,
    FOREIGN KEY (course_id) REFERENCES courses(id)
);

CREATE TABLE IF NOT EXISTS sources (
    id             TEXT PRIMARY KEY,
    course_id      TEXT NOT NULL REFERENCES courses(id),
    title          TEXT NOT NULL,
    title_ar       TEXT,
    kind           TEXT NOT NULL,
    "group"        TEXT NOT NULL,
    auto_group     TEXT NOT NULL,
    needs_review   INTEGER NOT NULL DEFAULT 0,
    review_reason  TEXT,
    review_reason_ar TEXT,
    processing_state TEXT NOT NULL DEFAULT 'ready',
    pages          INTEGER,
    chapters       TEXT NOT NULL DEFAULT '[]',
    exam_year      TEXT,
    exam_type      TEXT,
    exam_type_ar   TEXT,
    url            TEXT,
    pasted_text    TEXT,
    original_file_name TEXT,
    original_size  INTEGER,
    section_ids    TEXT NOT NULL DEFAULT '[]',
    source_file    TEXT,          -- the processed .md filename, for retrieval scoping
    added_at       TEXT NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id)
);

CREATE TABLE IF NOT EXISTS turns (
    id          TEXT PRIMARY KEY,
    section_id  TEXT NOT NULL,
    prompt      TEXT NOT NULL,
    answer      TEXT NOT NULL,
    note        TEXT,
    explanation TEXT,
    citations   TEXT NOT NULL DEFAULT '[]',  -- JSON list of citation ids
    outcome     TEXT,
    created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS citations (
    id             TEXT PRIMARY KEY,
    source_id      TEXT,
    title          TEXT,
    title_ar       TEXT,
    page           INTEGER,
    quote          TEXT,
    quote_ar       TEXT,
    page_image_url TEXT,
    bbox           TEXT            -- JSON [x1, y1, x2, y2]
);

CREATE TABLE IF NOT EXISTS daily_cards (
    id          TEXT PRIMARY KEY,
    course_id   TEXT NOT NULL REFERENCES courses(id),
    section_id  TEXT,
    prompt      TEXT NOT NULL,
    prompt_ar   TEXT,
    date        TEXT NOT NULL,
    answered    INTEGER NOT NULL DEFAULT 0,
    answer      TEXT
);

CREATE TABLE IF NOT EXISTS study_cache (
    id           TEXT PRIMARY KEY,
    course_id    TEXT NOT NULL,
    scope        TEXT NOT NULL,   -- JSON StudyScope
    mode         TEXT NOT NULL,
    result       TEXT NOT NULL,   -- JSON SummaryResult / QuizQuestion[]
    generated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sections_course ON sections(course_id);
CREATE INDEX IF NOT EXISTS idx_sources_course ON sources(course_id);
CREATE INDEX IF NOT EXISTS idx_turns_section ON turns(section_id);
CREATE INDEX IF NOT EXISTS idx_daily_cards_course ON daily_cards(course_id, date);
"""


def _json_loads(value: Optional[str], default: Any = None) -> Any:
    if value is None or value == "":
        return default if default is not None else []
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return default if default is not None else []


def _json_dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


class Database:
    """Thin repository over a single SQLite file."""

    def __init__(self, path: str | None = None):
        self.path = Path(path or settings.DB_PATH)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def connect(self):
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self.connect() as conn:
            conn.executescript(SCHEMA)
            conn.commit()

    # ── courses ──────────────────────────────────────────────────────────
    def create_course(self, course: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO courses (id, code, title, title_ar, term, term_ar, cover, created_at)
                VALUES (:id, :code, :title, :title_ar, :term, :term_ar, :cover, :created_at)
                """,
                course,
            )
            conn.commit()

    def get_course(self, course_id: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM courses WHERE id = ?", (course_id,)
            ).fetchone()
            return dict(row) if row else None

    def list_courses(self) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM courses ORDER BY created_at DESC"
            ).fetchall()
            return [dict(r) for r in rows]

    # ── sections ─────────────────────────────────────────────────────────
    def create_section(self, section: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO sections
                (id, course_id, title, title_ar, order_index, prerequisites,
                 state, source_ids, prompt, prompt_ar)
                VALUES (:id, :course_id, :title, :title_ar, :order_index,
                        :prerequisites, :state, :source_ids, :prompt, :prompt_ar)
                """,
                section,
            )
            conn.commit()

    def get_section(self, section_id: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM sections WHERE id = ?", (section_id,)
            ).fetchone()
            return dict(row) if row else None

    def list_sections(self, course_id: str) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM sections WHERE course_id = ? ORDER BY order_index",
                (course_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def update_section_state(self, section_id: str, state: str) -> None:
        with self.connect() as conn:
            conn.execute(
                "UPDATE sections SET state = ? WHERE id = ?", (state, section_id)
            )
            conn.commit()

    # ── sources ──────────────────────────────────────────────────────────
    def create_source(self, source: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO sources
                (id, course_id, title, title_ar, kind, "group", auto_group,
                 needs_review, review_reason, review_reason_ar, processing_state,
                 pages, chapters, exam_year, exam_type, exam_type_ar, url,
                 pasted_text, original_file_name, original_size, section_ids,
                 source_file, added_at)
                VALUES (:id, :course_id, :title, :title_ar, :kind, :group,
                        :auto_group, :needs_review, :review_reason,
                        :review_reason_ar, :processing_state, :pages, :chapters,
                        :exam_year, :exam_type, :exam_type_ar, :url,
                        :pasted_text, :original_file_name, :original_size,
                        :section_ids, :source_file, :added_at)
                """,
                source,
            )
            conn.commit()

    def get_source(self, source_id: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM sources WHERE id = ?", (source_id,)
            ).fetchone()
            return dict(row) if row else None

    def list_sources(self, course_id: str) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM sources WHERE course_id = ? ORDER BY added_at DESC",
                (course_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def update_source(self, source_id: str, patch: dict) -> Optional[dict]:
        with self.connect() as conn:
            if not patch:
                row = conn.execute(
                    "SELECT * FROM sources WHERE id = ?", (source_id,)
                ).fetchone()
                return dict(row) if row else None
            cols = ", ".join(f'"{k}" = :{k}' for k in patch)
            patch["id"] = source_id
            conn.execute(f"UPDATE sources SET {cols} WHERE id = :id", patch)
            conn.commit()
            row = conn.execute(
                "SELECT * FROM sources WHERE id = ?", (source_id,)
            ).fetchone()
            return dict(row) if row else None

    def get_source_by_file(self, course_id: str, source_file: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM sources WHERE course_id = ? AND source_file = ?",
                (course_id, source_file),
            ).fetchone()
            return dict(row) if row else None

    # ── turns ────────────────────────────────────────────────────────────
    def create_turn(self, turn: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO turns
                (id, section_id, prompt, answer, note, explanation,
                 citations, outcome, created_at)
                VALUES (:id, :section_id, :prompt, :answer, :note, :explanation,
                        :citations, :outcome, :created_at)
                """,
                turn,
            )
            conn.commit()

    def list_turns(self, section_id: str) -> list[dict]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM turns WHERE section_id = ? ORDER BY created_at ASC",
                (section_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_turn(self, turn_id: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM turns WHERE id = ?", (turn_id,)
            ).fetchone()
            return dict(row) if row else None

    def update_turn(self, turn_id: str, patch: dict) -> Optional[dict]:
        with self.connect() as conn:
            if not patch:
                row = conn.execute(
                    "SELECT * FROM turns WHERE id = ?", (turn_id,)
                ).fetchone()
                return dict(row) if row else None
            cols = ", ".join(f'"{k}" = :{k}' for k in patch)
            patch["id"] = turn_id
            conn.execute(f"UPDATE turns SET {cols} WHERE id = :id", patch)
            conn.commit()
            row = conn.execute(
                "SELECT * FROM turns WHERE id = ?", (turn_id,)
            ).fetchone()
            return dict(row) if row else None

    # ── citations ────────────────────────────────────────────────────────
    def create_citation(self, citation: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO citations
                (id, source_id, title, title_ar, page, quote, quote_ar,
                 page_image_url, bbox)
                VALUES (:id, :source_id, :title, :title_ar, :page, :quote,
                        :quote_ar, :page_image_url, :bbox)
                """,
                citation,
            )
            conn.commit()

    def get_citation(self, citation_id: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM citations WHERE id = ?", (citation_id,)
            ).fetchone()
            return dict(row) if row else None

    # ── daily cards ──────────────────────────────────────────────────────
    def get_daily_card(self, course_id: str, date: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM daily_cards WHERE course_id = ? AND date = ?",
                (course_id, date),
            ).fetchone()
            return dict(row) if row else None

    def create_daily_card(self, card: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO daily_cards
                (id, course_id, section_id, prompt, prompt_ar, date, answered, answer)
                VALUES (:id, :course_id, :section_id, :prompt, :prompt_ar,
                        :date, :answered, :answer)
                """,
                card,
            )
            conn.commit()

    def answer_daily_card(self, card_id: str, answer: str) -> Optional[dict]:
        with self.connect() as conn:
            conn.execute(
                "UPDATE daily_cards SET answered = 1, answer = ? WHERE id = ?",
                (answer, card_id),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM daily_cards WHERE id = ?", (card_id,)
            ).fetchone()
            return dict(row) if row else None

    # ── study cache ──────────────────────────────────────────────────────
    def get_study_cache(self, course_id: str, scope_json: str, mode: str) -> Optional[dict]:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT * FROM study_cache WHERE course_id = ? AND scope = ? AND mode = ?",
                (course_id, scope_json, mode),
            ).fetchone()
            return dict(row) if row else None

    def set_study_cache(self, cache: dict) -> None:
        with self.connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO study_cache
                (id, course_id, scope, mode, result, generated_at)
                VALUES (:id, :course_id, :scope, :mode, :result, :generated_at)
                """,
                cache,
            )
            conn.commit()

    # ── helpers ──────────────────────────────────────────────────────────
    def json_loads(self, value: Optional[str], default: Any = None) -> Any:
        return _json_loads(value, default)

    def json_dumps(self, value: Any) -> str:
        return _json_dumps(value)
