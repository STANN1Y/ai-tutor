"""Application configuration loaded from ``backend/.env`` and the environment.

Uses :class:`pydantic_settings.BaseSettings` so values can be set either in the
``.env`` file or as environment variables (the latter take precedence).
"""

from __future__ import annotations

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # LLM / embeddings
    GOOGLE_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    OLLAMA_URL: str = "http://localhost:11434"
    EMBED_MODEL: str = "nomic-embed-text"

    # Paths (resolved relative to the backend directory)
    DB_PATH: str = "state.db"
    DATA_ROOT: str = "processed_md"
    UPLOAD_DIR: str = "uploads"
    CHROMA_ROOT: str = "chroma_db"

    # CORS origins for the frontend dev server
    CORS_ORIGINS: str = "http://localhost:4300"

    LOG_LEVEL: str = "INFO"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
