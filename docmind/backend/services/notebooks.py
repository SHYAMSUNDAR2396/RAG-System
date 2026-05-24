"""Notebook CRUD and ownership checks."""

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status

from db.database import notebooks_collection
from dependencies.auth import CurrentUser


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def create_notebook(user: CurrentUser, title: str = "Untitled Research") -> dict:
    if notebooks_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    notebook_id = str(uuid.uuid4())
    doc = {
        "_id": notebook_id,
        "user_id": user.user_id,
        "title": title,
        "created_at": _now_iso(),
        "updated_at": _now_iso(),
    }
    await notebooks_collection.insert_one(doc)
    return {
        "notebook_id": notebook_id,
        "title": title,
        "created_at": doc["created_at"],
        "updated_at": doc["updated_at"],
    }


async def list_notebooks(user: CurrentUser) -> list[dict]:
    if notebooks_collection is None:
        return []

    cursor = notebooks_collection.find(
        {"user_id": user.user_id},
        {"messages": 0},
    ).sort("updated_at", -1)
    items = await cursor.to_list(length=100)
    return [
        {
            "notebook_id": n["_id"],
            "title": n.get("title", "Untitled Research"),
            "created_at": n.get("created_at", ""),
            "updated_at": n.get("updated_at", ""),
        }
        for n in items
    ]


async def get_notebook(notebook_id: str, user: CurrentUser) -> dict:
    nb = await _get_owned_notebook(notebook_id, user)
    return {
        "notebook_id": nb["_id"],
        "title": nb.get("title", "Untitled Research"),
        "created_at": nb.get("created_at", ""),
        "updated_at": nb.get("updated_at", ""),
    }


async def update_notebook(notebook_id: str, user: CurrentUser, title: str) -> dict:
    await _get_owned_notebook(notebook_id, user)
    updated_at = _now_iso()
    await notebooks_collection.update_one(
        {"_id": notebook_id, "user_id": user.user_id},
        {"$set": {"title": title, "updated_at": updated_at}},
    )
    return await get_notebook(notebook_id, user)


async def delete_notebook(notebook_id: str, user: CurrentUser) -> None:
    await _get_owned_notebook(notebook_id, user)

    from db.database import (
        documents_collection,
        notes_collection,
        chat_sessions_collection,
    )
    from services.ingestion import delete_notebook_collection
    if documents_collection is not None:
        docs = await documents_collection.find(
            {"notebook_id": notebook_id, "user_id": user.user_id}
        ).to_list(length=500)
        for d in docs:
            from services.ingestion import delete_document_vectors
            delete_document_vectors(
                d["doc_id"], d.get("chunk_count", 0), notebook_id
            )
        await documents_collection.delete_many(
            {"notebook_id": notebook_id, "user_id": user.user_id}
        )

    if notes_collection is not None:
        await notes_collection.delete_many(
            {"notebook_id": notebook_id, "user_id": user.user_id}
        )

    if chat_sessions_collection is not None:
        await chat_sessions_collection.delete_one({"_id": notebook_id})

    delete_notebook_collection(notebook_id)
    await notebooks_collection.delete_one(
        {"_id": notebook_id, "user_id": user.user_id}
    )


async def _get_owned_notebook(notebook_id: str, user: CurrentUser) -> dict:
    if notebooks_collection is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    nb = await notebooks_collection.find_one(
        {"_id": notebook_id, "user_id": user.user_id}
    )
    if not nb:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notebook not found",
        )
    return nb


async def verify_notebook_access(notebook_id: str, user: CurrentUser) -> None:
    await _get_owned_notebook(notebook_id, user)
