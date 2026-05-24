#!/usr/bin/env python3
"""CLI entry point for batch Docling ingestion (mirrors repo ingestion_pipeline.py)."""

from services.ingestion_pipeline import run_directory_ingestion

if __name__ == "__main__":
    run_directory_ingestion(docs_path="docs")
