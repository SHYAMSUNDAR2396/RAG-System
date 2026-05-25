"""
DocMind Backend — Ingestion Service

Handles document parsing, chunking (AI-enhanced mixed content strategy), embedding, and ChromaDB storage.
"""

import os
import uuid
import logging
import json
from datetime import datetime, timezone
from typing import Optional, List

from langchain_core.documents import Document
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_core.messages import HumanMessage

from unstructured.partition.pdf import partition_pdf
from unstructured.chunking.title import chunk_by_title

from config import settings

logger = logging.getLogger(__name__)

# ─── Shared embedding model (singleton) ──────────────────────────

_embedding_model: Optional[HuggingFaceEmbeddings] = None


def get_embedding_model() -> HuggingFaceEmbeddings:
    global _embedding_model
    if _embedding_model is None:
        logger.info("Loading embedding model: %s", settings.embedding_model)
        _embedding_model = HuggingFaceEmbeddings(
            model_name=settings.embedding_model,
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    return _embedding_model


# ─── Per-notebook ChromaDB vector stores ─────────────────────────

_vectorstore_cache: dict[str, Chroma] = {}
_chroma_client = None


def _collection_name(notebook_id: str) -> str:
    safe = notebook_id.replace("-", "_")
    name = f"{settings.chroma_collection_prefix}_{safe}"
    return name[:63]


def _get_chroma_client():
    global _chroma_client
    if _chroma_client is not None:
        return _chroma_client
    if settings.chroma_api_key and settings.chroma_tenant and settings.chroma_database:
        import chromadb
        _chroma_client = chromadb.CloudClient(
            api_key=settings.chroma_api_key,
            tenant=settings.chroma_tenant,
            database=settings.chroma_database,
        )
        logger.info("Using ChromaDB Cloud")
    return _chroma_client


def get_vectorstore(notebook_id: str) -> Chroma:
    """Return Chroma collection isolated per notebook."""
    if notebook_id in _vectorstore_cache:
        return _vectorstore_cache[notebook_id]

    collection = _collection_name(notebook_id)
    client = _get_chroma_client()

    if client is not None:
        vs = Chroma(
            client=client,
            collection_name=collection,
            embedding_function=get_embedding_model(),
            collection_metadata={"hnsw:space": "cosine"},
        )
    else:
        vs = Chroma(
            collection_name=collection,
            embedding_function=get_embedding_model(),
            persist_directory=settings.chroma_persist_dir,
            collection_metadata={"hnsw:space": "cosine"},
        )

    _vectorstore_cache[notebook_id] = vs
    return vs


def _base_chunk_metadata(
    doc_id: str, filename: str, notebook_id: str, user_id: str, i: int, **extra
) -> dict:
    meta = {
        "source": filename,
        "chunk_index": i,
        "doc_id": doc_id,
        "notebook_id": notebook_id,
        "user_id": user_id,
    }
    meta.update(extra)
    return meta


# ─── File Parsing & Chunking ─────────────────────────────────────

def partition_document(file_path: str):
    logger.info("Partitioning document: %s", file_path)
    elements = partition_pdf(
        filename=file_path,
        strategy="hi_res",
        infer_table_structure=True,
        extract_image_block_types=["Image"],
        extract_image_block_to_payload=True
    )
    return elements


def create_chunks_by_title(elements):
    logger.info("Creating smart chunks by title...")
    chunks = chunk_by_title(
        elements,
        max_characters=3000,
        new_after_n_chars=2400,
        combine_text_under_n_chars=500
    )
    return chunks


def separate_content_types(chunk):
    content_data = {
        'text': chunk.text,
        'tables': [],
        'images': [],
        'types': ['text']
    }
    
    if hasattr(chunk, 'metadata') and hasattr(chunk.metadata, 'orig_elements'):
        for element in chunk.metadata.orig_elements:
            element_type = type(element).__name__
            if element_type == 'Table':
                content_data['types'].append('table')
                table_html = getattr(element.metadata, 'text_as_html', element.text)
                content_data['tables'].append(table_html)
            elif element_type == 'Image':
                if hasattr(element, 'metadata') and hasattr(element.metadata, 'image_base64'):
                    content_data['types'].append('image')
                    content_data['images'].append(element.metadata.image_base64)
                    
    content_data['types'] = list(set(content_data['types']))
    return content_data


def create_ai_enhanced_summary(text: str, tables: List[str], images: List[str]) -> str:
    try:
        from services.llm import get_llm

        llm = get_llm(temperature=0)
        
        prompt_text = f"You are creating a searchable description for document content retrieval.\n\nCONTENT TO ANALYZE:\nTEXT CONTENT:\n{text}\n\n"
        if tables:
            prompt_text += "TABLES:\n"
            for i, table in enumerate(tables):
                prompt_text += f"Table {i+1}:\n{table}\n\n"
        
        prompt_text += "YOUR TASK:\nGenerate a comprehensive, searchable description that covers:\n1. Key facts, numbers, and data points from text and tables\n2. Main topics and concepts discussed\n3. Questions this content could answer\n4. Visual content analysis (charts, diagrams, patterns in images)\n5. Alternative search terms users might use\n\nMake it detailed and searchable - prioritize findability over brevity.\n\nSEARCHABLE DESCRIPTION:"

        message_content = [{"type": "text", "text": prompt_text}]
        
        for image_base64 in images:
            message_content.append({
                "type": "image_url",
                "image_url": {"url": f"data:image/jpeg;base64,{image_base64}"}
            })
            
        message = HumanMessage(content=message_content)
        response = llm.invoke([message])
        return response.content
        
    except Exception as e:
        logger.error("AI summary failed: %s", e)
        summary = f"{text[:300]}..."
        if tables:
            summary += f" [Contains {len(tables)} table(s)]"
        if images:
            summary += f" [Contains {len(images)} image(s)]"
        return summary


def summarise_chunks(chunks) -> List[Document]:
    logger.info("Processing %d chunks with AI Summaries...", len(chunks))
    langchain_documents = []
    
    import os
    disable_summaries = os.getenv("DISABLE_AI_SUMMARIES", "false").lower() == "true"
    if disable_summaries:
        logger.info("AI summaries are disabled via DISABLE_AI_SUMMARIES. Bypassing LLM summary generation.")
    
    for i, chunk in enumerate(chunks):
        content_data = separate_content_types(chunk)
        
        if not disable_summaries and (content_data['tables'] or content_data['images']):
            logger.info("Creating AI summary for mixed content (chunk %d)...", i+1)
            enhanced_content = create_ai_enhanced_summary(
                content_data['text'],
                content_data['tables'], 
                content_data['images']
            )
        else:
            enhanced_content = content_data['text']
            
        doc = Document(
            page_content=enhanced_content,
            metadata={
                "original_content": json.dumps({
                    "raw_text": content_data['text'],
                    "tables_html": content_data['tables'],
                    "images_base64": content_data['images']
                })
            }
        )
        langchain_documents.append(doc)
        
    return langchain_documents


# ─── Main Ingestion Pipeline ────────────────────────────────────

def ingest_document(
    file_path: str,
    filename: str,
    notebook_id: str,
    user_id: str,
    doc_id: str | None = None,
) -> dict:
    doc_id = doc_id or str(uuid.uuid4())
    logger.info("Ingesting '%s', doc_id=%s, notebook=%s", filename, doc_id, notebook_id)

    elements = partition_document(file_path)
    if not elements:
        raise ValueError(f"No text content extracted from '{filename}'")

    raw_chunks = create_chunks_by_title(elements)
    chunks = summarise_chunks(raw_chunks)
    logger.info("Created %d AI enhanced chunks from '%s'", len(chunks), filename)

    for i, chunk in enumerate(chunks):
        chunk.metadata.update(
            _base_chunk_metadata(doc_id, filename, notebook_id, user_id, i)
        )

    vectorstore = get_vectorstore(notebook_id)
    ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    vectorstore.add_documents(documents=chunks, ids=ids)

    return {
        "doc_id": doc_id,
        "filename": filename,
        "chunk_count": len(chunks),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "source_type": "file",
        "notebook_id": notebook_id,
        "user_id": user_id,
        "status": "ready",
    }


def delete_document_vectors(
    doc_id: str, chunk_count: int, notebook_id: str
) -> None:
    vectorstore = get_vectorstore(notebook_id)
    ids_to_delete = [f"{doc_id}_chunk_{i}" for i in range(chunk_count)]
    try:
        vectorstore.delete(ids=ids_to_delete)
    except Exception as e:
        logger.error("Error deleting chunks for doc_id=%s: %s", doc_id, e)


def delete_notebook_collection(notebook_id: str) -> None:
    """Remove cached vectorstore and delete Chroma collection for a notebook."""
    _vectorstore_cache.pop(notebook_id, None)
    collection = _collection_name(notebook_id)
    client = _get_chroma_client()
    try:
        if client is not None:
            client.delete_collection(name=collection)
        else:
            vs = Chroma(
                collection_name=collection,
                embedding_function=get_embedding_model(),
                persist_directory=settings.chroma_persist_dir,
            )
            vs.delete_collection()
    except Exception as e:
        logger.warning("Could not delete collection %s: %s", collection, e)


def get_chroma_doc_count(notebook_id: str | None = None) -> int:
    try:
        if notebook_id:
            return get_vectorstore(notebook_id)._collection.count()
        return 0
    except Exception:
        return 0


# ─── Docling pipeline (ingestion_pipeline.py) ───────────────────

def ingest_with_docling(
    file_path: str,
    filename: str,
    notebook_id: str,
    user_id: str,
    doc_id: str | None = None,
) -> dict:
    """Ingest a single file using Docling + recursive chunking."""
    from services.ingestion_pipeline import load_single_file, split_documents

    doc_id = doc_id or str(uuid.uuid4())
    logger.info("Docling ingest '%s', doc_id=%s", filename, doc_id)

    doc = load_single_file(file_path)
    chunks = split_documents([doc])

    for i, chunk in enumerate(chunks):
        chunk.metadata.update(
            _base_chunk_metadata(doc_id, filename, notebook_id, user_id, i)
        )

    vectorstore = get_vectorstore(notebook_id)
    ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    vectorstore.add_documents(documents=chunks, ids=ids)

    return {
        "doc_id": doc_id,
        "filename": filename,
        "chunk_count": len(chunks),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "source_type": "file",
        "notebook_id": notebook_id,
        "user_id": user_id,
        "status": "ready",
    }


def ingest_text_content(
    title: str, content: str, notebook_id: str, user_id: str
) -> dict:
    """Ingest raw text into the vector store."""
    from services.ingestion_pipeline import split_documents

    doc_id = str(uuid.uuid4())
    doc = Document(page_content=content, metadata={"source": title})
    chunks = split_documents([doc])

    for i, chunk in enumerate(chunks):
        chunk.metadata.update(
            _base_chunk_metadata(doc_id, title, notebook_id, user_id, i)
        )

    vectorstore = get_vectorstore(notebook_id)
    ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    vectorstore.add_documents(documents=chunks, ids=ids)

    return {
        "doc_id": doc_id,
        "filename": title,
        "chunk_count": len(chunks),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "source_type": "text",
        "notebook_id": notebook_id,
        "user_id": user_id,
        "status": "ready",
    }


def ingest_url(
    url: str, notebook_id: str, user_id: str, title: str | None = None
) -> dict:
    """Fetch URL content and ingest."""
    import re
    import httpx
    from bs4 import BeautifulSoup

    doc_id = str(uuid.uuid4())
    display_name = title or url

    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        response = client.get(url, headers={"User-Agent": "DocMind/1.0"})
        response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header"]):
        tag.decompose()
    text = soup.get_text(separator="\n", strip=True)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()

    if len(text) < 50:
        raise ValueError("Could not extract enough text from URL")

    from services.ingestion_pipeline import split_documents

    doc = Document(page_content=text, metadata={"source": url})
    chunks = split_documents([doc])

    for i, chunk in enumerate(chunks):
        chunk.metadata.update(
            _base_chunk_metadata(
                doc_id, display_name, notebook_id, user_id, i, url=url
            )
        )

    vectorstore = get_vectorstore(notebook_id)
    ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    vectorstore.add_documents(documents=chunks, ids=ids)

    return {
        "doc_id": doc_id,
        "filename": display_name,
        "chunk_count": len(chunks),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "source_type": "url",
        "notebook_id": notebook_id,
        "user_id": user_id,
        "status": "ready",
    }


def pick_ingestion_method(filename: str) -> str:
    """Return 'docling' or 'unstructured' based on file type."""
    ext = os.path.splitext(filename)[1].lower()
    if ext == ".pdf":
        return "unstructured"
    from services.ingestion_pipeline import SUPPORTED_EXTENSIONS
    if ext in SUPPORTED_EXTENSIONS:
        return "docling"
    return "docling"
