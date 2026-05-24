"""
Docling-based ingestion pipeline — load, chunk, and embed documents.
"""

import os
import logging
from typing import List

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma

from config import settings

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".html", ".md", ".txt"]


def document_loader(docs_path: str) -> List[Document]:
    """Load all supported files from a directory using Docling."""
    from docling.document_converter import DocumentConverter

    if not os.path.exists(docs_path):
        raise FileNotFoundError(f"Directory '{docs_path}' does not exist.")

    documents: List[Document] = []
    converter = DocumentConverter()

    for root, _, files in os.walk(docs_path):
        for file in files:
            file_ext = os.path.splitext(file)[1].lower()
            if file_ext not in SUPPORTED_EXTENSIONS:
                continue
            file_path = os.path.join(root, file)
            try:
                result = converter.convert(file_path)
                documents.append(
                    Document(
                        page_content=result.document.export_to_markdown(),
                        metadata={"source": file_path},
                    )
                )
                logger.info("Loaded: %s", file_path)
            except Exception as e:
                logger.warning("Could not load %s: %s", file_path, e)

    if not documents:
        raise ValueError(
            f"No supported documents in '{docs_path}'. "
            f"Supported: {', '.join(SUPPORTED_EXTENSIONS)}"
        )
    return documents


def load_single_file(file_path: str) -> Document:
    """Load one file via Docling."""
    from docling.document_converter import DocumentConverter

    file_ext = os.path.splitext(file_path)[1].lower()
    if file_ext == ".txt":
        with open(file_path, encoding="utf-8", errors="replace") as f:
            content = f.read()
        return Document(page_content=content, metadata={"source": file_path})

    if file_ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported format: {file_ext}")

    converter = DocumentConverter()
    result = converter.convert(file_path)
    return Document(
        page_content=result.document.export_to_markdown(),
        metadata={"source": file_path},
    )


def split_documents(
    documents: List[Document],
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> List[Document]:
    chunk_size = chunk_size or settings.default_chunk_size
    chunk_overlap = chunk_overlap or settings.default_chunk_overlap
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
    return splitter.split_documents(documents)


def create_vector_store(
    chunks: List[Document],
    embedding_model: HuggingFaceEmbeddings,
    persist_directory: str,
) -> Chroma:
    return Chroma.from_documents(
        documents=chunks,
        embedding=embedding_model,
        persist_directory=persist_directory,
        collection_metadata={"hnsw:space": "cosine"},
    )


def run_directory_ingestion(docs_path: str = "docs", persist_directory: str | None = None) -> Chroma:
    """CLI-style batch ingestion from a docs folder."""
    persist_directory = persist_directory or settings.chroma_persist_dir
    documents = document_loader(docs_path)
    chunks = split_documents(documents)
    embedding_model = HuggingFaceEmbeddings(
        model_name=settings.embedding_model,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )
    return create_vector_store(chunks, embedding_model, persist_directory)
