"""
Notebook-scoped API: documents, chat, notes.
"""

import os
import shutil
import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, status
from sse_starlette.sse import EventSourceResponse

from config import settings
from dependencies.auth import CurrentUser, get_current_user
from models.schemas import (
    NotebookCreateRequest,
    NotebookUpdateRequest,
    NotebookResponse,
    NotebookListResponse,
    DocumentResponse,
    DocumentListResponse,
    TextIngestRequest,
    UrlIngestRequest,
    ChatRequest,
    ChatHistoryResponse,
    ChatMessage,
    NoteCreateRequest,
    NoteUpdateRequest,
    NoteResponse,
    NoteListResponse,
    SynthesizeRequest,
)
from services import notebooks as notebook_service
from services.ingestion import (
    ingest_document,
    ingest_with_docling,
    ingest_text_content,
    ingest_url,
    pick_ingestion_method,
    delete_document_vectors,
)
from services import documents_store
from services.retrieval import retrieve
from services.generation import generate_chat_stream, get_chat_history, clear_chat_history
from services.synthesis import SynthesisType, generate_synthesis
from db.database import notes_collection
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/notebooks", tags=["notebooks"])

os.makedirs(settings.upload_dir, exist_ok=True)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ─── Notebooks CRUD ──────────────────────────────────────────────

@router.post("", response_model=NotebookResponse, status_code=status.HTTP_201_CREATED)
async def create_notebook(
    body: NotebookCreateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    nb = await notebook_service.create_notebook(user, body.title)
    return NotebookResponse(**nb)


@router.get("", response_model=NotebookListResponse)
async def list_notebooks(user: CurrentUser = Depends(get_current_user)):
    items = await notebook_service.list_notebooks(user)
    return NotebookListResponse(
        notebooks=[NotebookResponse(**n) for n in items]
    )


@router.get("/{notebook_id}", response_model=NotebookResponse)
async def get_notebook(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    nb = await notebook_service.get_notebook(notebook_id, user)
    return NotebookResponse(**nb)


@router.patch("/{notebook_id}", response_model=NotebookResponse)
async def update_notebook(
    notebook_id: str,
    body: NotebookUpdateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    nb = await notebook_service.update_notebook(notebook_id, user, body.title)
    return NotebookResponse(**nb)


@router.delete("/{notebook_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_notebook(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.delete_notebook(notebook_id, user)
    return None


# ─── Documents (per notebook) ────────────────────────────────────

@router.get("/{notebook_id}/documents", response_model=DocumentListResponse)
async def list_notebook_documents(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    docs = await documents_store.list_documents(notebook_id, user.user_id)
    return DocumentListResponse(
        documents=[DocumentResponse(**d) for d in docs]
    )


@router.post(
    "/{notebook_id}/documents/upload",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    notebook_id: str,
    file: Annotated[UploadFile, File(...)],
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename missing")

    doc_id = str(uuid.uuid4())
    pending = {
        "doc_id": doc_id,
        "filename": file.filename,
        "chunk_count": 0,
        "uploaded_at": _now_iso(),
        "source_type": "file",
        "notebook_id": notebook_id,
        "user_id": user.user_id,
        "status": "processing",
    }
    await documents_store.save_document(pending)

    temp_path = os.path.join(settings.upload_dir, f"{uuid.uuid4()}_{file.filename}")
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        method = pick_ingestion_method(file.filename)
        if method == "unstructured":
            doc_meta = ingest_document(
                temp_path, file.filename, notebook_id, user.user_id, doc_id=doc_id
            )
        else:
            doc_meta = ingest_with_docling(
                temp_path, file.filename, notebook_id, user.user_id, doc_id=doc_id
            )

        await documents_store.update_document(
            doc_id,
            notebook_id,
            user.user_id,
            {
                "chunk_count": doc_meta["chunk_count"],
                "status": "ready",
            },
        )

        return DocumentResponse(
            doc_id=doc_id,
            filename=doc_meta["filename"],
            chunk_count=doc_meta["chunk_count"],
            uploaded_at=doc_meta["uploaded_at"],
            source_type=doc_meta["source_type"],
            status="ready",
        )
    except ValueError as e:
        await documents_store.update_document(
            doc_id, notebook_id, user.user_id, {"status": "failed"}
        )
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        await documents_store.update_document(
            doc_id, notebook_id, user.user_id, {"status": "failed"}
        )
        logger.exception("Upload failed")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


@router.post(
    "/{notebook_id}/documents/text",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def ingest_text(
    notebook_id: str,
    body: TextIngestRequest,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    try:
        doc_meta = ingest_text_content(
            body.title, body.content, notebook_id, user.user_id
        )
        await documents_store.save_document(doc_meta)
        return DocumentResponse(
            doc_id=doc_meta["doc_id"],
            filename=doc_meta["filename"],
            chunk_count=doc_meta["chunk_count"],
            uploaded_at=doc_meta["uploaded_at"],
            source_type=doc_meta["source_type"],
            status="ready",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/{notebook_id}/documents/url",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def ingest_url_endpoint(
    notebook_id: str,
    body: UrlIngestRequest,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    try:
        doc_meta = ingest_url(body.url, notebook_id, user.user_id, body.title)
        await documents_store.save_document(doc_meta)
        return DocumentResponse(
            doc_id=doc_meta["doc_id"],
            filename=doc_meta["filename"],
            chunk_count=doc_meta["chunk_count"],
            uploaded_at=doc_meta["uploaded_at"],
            source_type=doc_meta["source_type"],
            status="ready",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete(
    "/{notebook_id}/documents/{doc_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_document(
    notebook_id: str,
    doc_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    doc = await documents_store.get_document(doc_id, notebook_id, user.user_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    delete_document_vectors(doc_id, doc["chunk_count"], notebook_id)
    await documents_store.delete_document_record(doc_id, notebook_id, user.user_id)
    return None


# ─── Chat (per notebook) ─────────────────────────────────────────

@router.post("/{notebook_id}/chat")
async def chat(
    notebook_id: str,
    request: ChatRequest,
    user: CurrentUser = Depends(get_current_user),
):
    if request.notebook_id != notebook_id:
        raise HTTPException(status_code=400, detail="notebook_id mismatch")

    await notebook_service.verify_notebook_access(notebook_id, user)

    doc_ids = request.selected_doc_ids or None
    retrieved_docs = retrieve(
        query=request.question,
        mode=request.retrieval_mode,
        notebook_id=notebook_id,
        doc_ids=doc_ids,
    )

    stream = generate_chat_stream(
        notebook_id=notebook_id,
        question=request.question,
        retrieved_docs=retrieved_docs,
        user_id=user.user_id,
    )
    return EventSourceResponse(stream)


@router.get("/{notebook_id}/history", response_model=ChatHistoryResponse)
async def get_history(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    history = await get_chat_history(notebook_id)
    return ChatHistoryResponse(
        notebook_id=notebook_id,
        messages=[ChatMessage(**m) for m in history],
    )


@router.delete("/{notebook_id}/history", status_code=status.HTTP_204_NO_CONTENT)
async def clear_history(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    await clear_chat_history(notebook_id)
    return None


# ─── Notes (per notebook) ────────────────────────────────────────

@router.get("/{notebook_id}/notes", response_model=NoteListResponse)
async def list_notes(
    notebook_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if notes_collection is None:
        return NoteListResponse(notes=[])

    cursor = notes_collection.find(
        {"notebook_id": notebook_id, "user_id": user.user_id}
    ).sort("created_at", -1)
    items = await cursor.to_list(length=200)
    return NoteListResponse(
        notes=[
            NoteResponse(
                note_id=n["_id"],
                notebook_id=n["notebook_id"],
                title=n["title"],
                content=n["content"],
                created_at=n.get("created_at", ""),
                ai_generated=n.get("ai_generated", False),
                pinned=n.get("pinned", False),
            )
            for n in items
        ]
    )


@router.post(
    "/{notebook_id}/notes",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_note(
    notebook_id: str,
    body: NoteCreateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if notes_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    note_id = str(uuid.uuid4())
    doc = {
        "_id": note_id,
        "notebook_id": notebook_id,
        "user_id": user.user_id,
        "title": body.title,
        "content": body.content,
        "ai_generated": body.ai_generated,
        "pinned": False,
        "created_at": _now_iso(),
    }
    await notes_collection.insert_one(doc)
    return NoteResponse(
        note_id=note_id,
        notebook_id=notebook_id,
        title=body.title,
        content=body.content,
        created_at=doc["created_at"],
        ai_generated=body.ai_generated,
    )


@router.patch("/{notebook_id}/notes/{note_id}", response_model=NoteResponse)
async def update_note(
    notebook_id: str,
    note_id: str,
    body: NoteUpdateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if notes_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No updates provided")

    result = await notes_collection.find_one_and_update(
        {"_id": note_id, "notebook_id": notebook_id, "user_id": user.user_id},
        {"$set": updates},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Note not found")

    n = await notes_collection.find_one({"_id": note_id})
    return NoteResponse(
        note_id=n["_id"],
        notebook_id=n["notebook_id"],
        title=n["title"],
        content=n["content"],
        created_at=n.get("created_at", ""),
        ai_generated=n.get("ai_generated", False),
        pinned=n.get("pinned", False),
    )


@router.post(
    "/{notebook_id}/synthesize",
    response_model=NoteResponse,
    status_code=status.HTTP_201_CREATED,
)
async def synthesize(
    notebook_id: str,
    body: SynthesizeRequest,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if notes_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        stype = SynthesisType(body.synthesis_type)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid synthesis_type. Use study_guide, briefing, faq, or timeline",
        )

    try:
        title, content = await generate_synthesis(
            notebook_id, stype, body.retrieval_mode
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("Synthesis failed")
        raise HTTPException(status_code=500, detail=str(e))

    note_id = str(uuid.uuid4())
    doc = {
        "_id": note_id,
        "notebook_id": notebook_id,
        "user_id": user.user_id,
        "title": title,
        "content": content,
        "ai_generated": True,
        "pinned": False,
        "created_at": _now_iso(),
    }
    await notes_collection.insert_one(doc)
    return NoteResponse(
        note_id=note_id,
        notebook_id=notebook_id,
        title=title,
        content=content,
        created_at=doc["created_at"],
        ai_generated=True,
    )


@router.delete("/{notebook_id}/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_note(
    notebook_id: str,
    note_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    await notebook_service.verify_notebook_access(notebook_id, user)
    if notes_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    result = await notes_collection.delete_one(
        {"_id": note_id, "notebook_id": notebook_id, "user_id": user.user_id}
    )
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Note not found")
    return None
