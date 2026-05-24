"""MongoDB-backed document metadata registry."""

from datetime import datetime, timezone

from db.database import documents_collection


async def save_document(meta: dict) -> dict:
    if documents_collection is None:
        return meta
    record = {**meta, "_id": meta["doc_id"]}
    await documents_collection.insert_one(record)
    return meta


async def get_document(doc_id: str, notebook_id: str, user_id: str) -> dict | None:
    if documents_collection is None:
        return None
    return await documents_collection.find_one(
        {"doc_id": doc_id, "notebook_id": notebook_id, "user_id": user_id}
    )


async def list_documents(notebook_id: str, user_id: str) -> list[dict]:
    if documents_collection is None:
        return []
    cursor = documents_collection.find(
        {"notebook_id": notebook_id, "user_id": user_id}
    ).sort("uploaded_at", -1)
    docs = await cursor.to_list(length=500)
    return [
        {
            "doc_id": d["doc_id"],
            "filename": d["filename"],
            "chunk_count": d.get("chunk_count", 0),
            "uploaded_at": d.get("uploaded_at", ""),
            "source_type": d.get("source_type", "file"),
            "status": d.get("status", "ready"),
        }
        for d in docs
    ]


async def delete_document_record(doc_id: str, notebook_id: str, user_id: str) -> bool:
    if documents_collection is None:
        return False
    result = await documents_collection.delete_one(
        {"doc_id": doc_id, "notebook_id": notebook_id, "user_id": user_id}
    )
    return result.deleted_count > 0


async def update_document_status(
    doc_id: str, notebook_id: str, user_id: str, status: str
) -> None:
    if documents_collection is None:
        return
    await documents_collection.update_one(
        {"doc_id": doc_id, "notebook_id": notebook_id, "user_id": user_id},
        {"$set": {"status": status}},
    )


async def update_document(
    doc_id: str, notebook_id: str, user_id: str, updates: dict
) -> None:
    if documents_collection is None:
        return
    await documents_collection.update_one(
        {"doc_id": doc_id, "notebook_id": notebook_id, "user_id": user_id},
        {"$set": updates},
    )
