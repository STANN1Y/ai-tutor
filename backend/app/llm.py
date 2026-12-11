"""LLM wrapper around Google Gemini via langchain-google-genai.

Provides:
* :func:`get_llm` — a shared :class:`ChatGoogleGenerativeAI`.
* :func:`astream_text` — stream plain-text chunks from a prompt.
* :func:`structured_call` — run a structured-output LLM call and return a Pydantic model.
"""

from __future__ import annotations

from typing import AsyncIterator, Optional, TypeVar

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel

from app.config import settings

_T = TypeVar("_T", bound=BaseModel)

_llm: Optional[ChatGoogleGenerativeAI] = None


def get_llm() -> ChatGoogleGenerativeAI:
    """Return a shared Gemini chat model."""
    global _llm
    if _llm is None:
        if not settings.GOOGLE_API_KEY:
            raise RuntimeError(
                "GOOGLE_API_KEY is not set. Copy backend/.env.example to .env "
                "and add your key."
            )
        _llm = ChatGoogleGenerativeAI(
            model=settings.GEMINI_MODEL,
            google_api_key=settings.GOOGLE_API_KEY,
            temperature=0.3,
        )
    return _llm


async def astream_text(
    system: str, user: str, temperature: float = 0.3
) -> AsyncIterator[str]:
    """Stream plain-text chunks from the model."""
    llm = get_llm()
    llm.temperature = temperature
    messages = [
        SystemMessage(content=system),
        HumanMessage(content=user),
    ]
    async for chunk in llm.astream(messages):
        content = chunk.content
        if isinstance(content, str) and content:
            yield content
        elif isinstance(content, list):
            for part in content:
                if isinstance(part, dict) and part.get("type") == "text":
                    text = part.get("text", "")
                    if text:
                        yield text


async def structured_call(
    system: str, user: str, schema: type[_T], temperature: float = 0.3
) -> _T:
    """Run a structured-output call and return a validated Pydantic model."""
    llm = get_llm()
    llm.temperature = temperature
    structured = llm.with_structured_output(schema)
    messages = [
        SystemMessage(content=system),
        HumanMessage(content=user),
    ]
    return await structured.ainvoke(messages)
