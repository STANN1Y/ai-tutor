"""Pydantic schemas mirroring ``frontend/src/lib/types.ts``.

Field names use the exact camelCase the frontend expects, so responses can be
returned without alias remapping.
"""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class SectionBase(BaseModel):
    id: str
    title: str
    titleAr: Optional[str] = None
    order: int
    prerequisites: list[str] = Field(default_factory=list)
    state: str = "not-started"
    sourceIds: list[str] = Field(default_factory=list)
    prompt: Optional[str] = None
    promptAr: Optional[str] = None


class Section(SectionBase):
    pass


class CourseBase(BaseModel):
    id: str
    code: str
    title: str
    titleAr: Optional[str] = None
    term: Optional[str] = None
    termAr: Optional[str] = None
    cover: str
    sections: list[Section] = Field(default_factory=list)
    createdAt: str
    dailyCard: Optional[dict] = None


class Course(CourseBase):
    pass


class SourceBase(BaseModel):
    id: str
    title: str
    titleAr: Optional[str] = None
    kind: str
    group: str
    autoGroup: str
    needsReview: bool = False
    reviewReason: Optional[str] = None
    reviewReasonAr: Optional[str] = None
    processingState: str = "ready"
    pages: Optional[int] = None
    chapters: list[dict] = Field(default_factory=list)
    examYear: Optional[str] = None
    examType: Optional[str] = None
    examTypeAr: Optional[str] = None
    url: Optional[str] = None
    pastedText: Optional[str] = None
    originalFileName: Optional[str] = None
    originalSize: Optional[int] = None
    sectionIds: list[str] = Field(default_factory=list)
    addedAt: str


class Source(SourceBase):
    pass


class CitationBase(BaseModel):
    id: str
    sourceId: str
    title: str
    titleAr: Optional[str] = None
    page: int
    quote: str
    quoteAr: Optional[str] = None
    pageImageUrl: Optional[str] = None
    bbox: Optional[list[float]] = None


class Citation(CitationBase):
    pass


class TurnBase(BaseModel):
    id: str
    sectionId: str
    prompt: str
    answer: str
    note: Optional[str] = None
    explanation: Optional[str] = None
    citations: list[Citation] = Field(default_factory=list)
    outcome: Optional[str] = None
    createdAt: str


class Turn(TurnBase):
    pass


class DailyCardBase(BaseModel):
    id: str
    sectionId: str
    prompt: str
    promptAr: Optional[str] = None
    date: str
    answered: bool = False
    answer: Optional[str] = None


class DailyCard(DailyCardBase):
    pass


# ── request / response bodies ────────────────────────────────────────────


class CreateCourseInput(BaseModel):
    code: Optional[str] = None
    title: str
    term: Optional[str] = None
    cover: str = "cobalt"


class SummaryRequest(BaseModel):
    scope: StudyScope
    mode: str = "comprehensive"


class QuizRequest(BaseModel):
    scope: StudyScope
    count: int = 5
    type: str = "mixed"
    difficulty: Optional[str] = None


class AddRichSourceInput(BaseModel):
    title: str
    kind: str
    group: Optional[str] = None
    url: Optional[str] = None
    pastedText: Optional[str] = None
    examYear: Optional[str] = None
    examType: Optional[str] = None
    chapters: Optional[list[dict]] = None


class UpdateSourceInput(BaseModel):
    title: Optional[str] = None
    kind: Optional[str] = None
    group: Optional[str] = None
    needsReview: Optional[bool] = None
    examYear: Optional[str] = None
    examType: Optional[str] = None
    chapters: Optional[list[dict]] = None


class StudyScope(BaseModel):
    sectionIds: list[str] = Field(default_factory=list)
    sourceIds: list[str] = Field(default_factory=list)
    chapterIds: list[str] = Field(default_factory=list)


class SummaryBlock(BaseModel):
    heading: str
    headingAr: Optional[str] = None
    body: str
    bodyAr: Optional[str] = None
    bullets: Optional[list[str]] = None
    bulletsAr: Optional[list[str]] = None
    formulaOrMethod: Optional[str] = None
    formulaOrMethodAr: Optional[str] = None


class SummaryResult(BaseModel):
    mode: str
    title: str
    titleAr: Optional[str] = None
    blocks: list[SummaryBlock]
    citations: list[Citation]
    generatedAt: str
    scopeLabels: list[str] = Field(default_factory=list)


class QuizQuestion(BaseModel):
    id: str
    courseId: str
    sectionId: Optional[str] = None
    sourceId: str
    chapterId: Optional[str] = None
    topic: str
    topicAr: Optional[str] = None
    type: str
    difficulty: str
    prompt: str
    promptAr: Optional[str] = None
    options: Optional[list[str]] = None
    optionsAr: Optional[list[str]] = None
    correctAnswer: str
    correctAnswerAr: Optional[str] = None
    acceptableKeywords: Optional[list[str]] = None
    hint: str
    hintAr: Optional[str] = None
    explanation: str
    explanationAr: Optional[str] = None
    citation: Citation


class StreamEvent(BaseModel):
    type: str
    phase: Optional[str] = None
    text: Optional[str] = None
    items: Optional[list[Citation]] = None
    sectionId: Optional[str] = None
    state: Optional[str] = None
    code: Optional[str] = None
    message: Optional[str] = None
    retryable: Optional[bool] = None
    turnId: Optional[str] = None
