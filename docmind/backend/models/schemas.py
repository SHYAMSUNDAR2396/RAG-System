"""
DocMind Backend — Pydantic Schemas

Request and response models for all API endpoints.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

from config import RetrievalMode


# ─── Document Schemas ────────────────────────────────────────────

class DocumentResponse(BaseModel):
    """Response model for an uploaded document."""
    doc_id: str
    filename: str
    chunk_count: int
    uploaded_at: str
    source_type: str = "file"
    status: str = "ready"


class DocumentListResponse(BaseModel):
    """Response for listing all documents."""
    documents: list[DocumentResponse]


class TextIngestRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=10)


class UrlIngestRequest(BaseModel):
    url: str = Field(..., min_length=8)
    title: str | None = Field(default=None, max_length=200)


# ─── Notebook Schemas ────────────────────────────────────────────

class NotebookCreateRequest(BaseModel):
    title: str = Field(default="Untitled Research", max_length=200)


class NotebookUpdateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


class NotebookResponse(BaseModel):
    notebook_id: str
    title: str
    created_at: str
    updated_at: str


class NotebookListResponse(BaseModel):
    notebooks: list[NotebookResponse]


# ─── Note Schemas ──────────────────────────────────────────────────

class NoteCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=1)
    ai_generated: bool = False


class NoteUpdateRequest(BaseModel):
    title: str | None = None
    content: str | None = None
    pinned: bool | None = None


class NoteResponse(BaseModel):
    note_id: str
    notebook_id: str
    title: str
    content: str
    created_at: str
    ai_generated: bool = False
    pinned: bool = False


class NoteListResponse(BaseModel):
    notes: list[NoteResponse]


class SynthesizeRequest(BaseModel):
    synthesis_type: str = Field(
        ...,
        description="study_guide | briefing | faq | timeline",
    )
    retrieval_mode: RetrievalMode = Field(default=RetrievalMode.HYBRID_RERANK)


# ─── Chat Schemas ────────────────────────────────────────────────

class ChatRequest(BaseModel):
    """Request body for the chat endpoint."""
    notebook_id: str = Field(..., description="Notebook to scope RAG and history")
    question: str = Field(..., min_length=1, description="User question")
    retrieval_mode: RetrievalMode = Field(
        default=RetrievalMode.HYBRID_RERANK,
        description="Retrieval strategy to use",
    )
    selected_doc_ids: list[str] = Field(
        default_factory=list,
        description="If set, RAG only searches these source doc_ids",
    )


class SourceChunk(BaseModel):
    """A retrieved source chunk returned alongside an answer."""
    filename: str
    chunk_preview: str = Field(description="First 200 chars of chunk")
    chunk_index: int
    relevance_score: float = Field(description="Relevance score (can be unbounded logits)")


class ChatEvent(BaseModel):
    """A single Server-Sent Event during chat streaming."""
    token: str = ""
    done: bool = False
    sources: list[SourceChunk] = []
    error: Optional[str] = None


class ChatMessage(BaseModel):
    """A single message in chat history."""
    role: str = Field(description="'user' or 'assistant'")
    content: str


class ChatHistoryResponse(BaseModel):
    """Full chat history for a notebook."""
    notebook_id: str
    messages: list[ChatMessage]


# ─── Settings Schemas ────────────────────────────────────────────

class SettingsResponse(BaseModel):
    """Current app settings."""
    retrieval_mode: RetrievalMode
    chunk_size: int
    chunk_overlap: int
    k: int


class SettingsUpdateRequest(BaseModel):
    """Request to update settings."""
    retrieval_mode: Optional[RetrievalMode] = None
    chunk_size: Optional[int] = None
    chunk_overlap: Optional[int] = None
    k: Optional[int] = None


# ─── Health Schemas ──────────────────────────────────────────────

class HealthResponse(BaseModel):
    """Health check response."""
    status: str
    chroma_doc_count: int
    model: str


# ─── Error Schema ────────────────────────────────────────────────

class ErrorResponse(BaseModel):
    """Structured error response."""
    error: str
    detail: str
