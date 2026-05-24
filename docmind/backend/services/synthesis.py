"""Notebook-scoped AI synthesis (Study Guide, Briefing, FAQ, Timeline)."""

import logging
from enum import Enum

from services.llm import get_llm
from langchain_core.messages import HumanMessage, SystemMessage

from config import settings, RetrievalMode
from services.retrieval import retrieve

logger = logging.getLogger(__name__)


class SynthesisType(str, Enum):
    STUDY_GUIDE = "study_guide"
    BRIEFING = "briefing"
    FAQ = "faq"
    TIMELINE = "timeline"


PROMPTS = {
    SynthesisType.STUDY_GUIDE: (
        "Create a comprehensive **Study Guide** from the context. "
        "Use Markdown with clear sections, key terms, and bullet points."
    ),
    SynthesisType.BRIEFING: (
        "Create an executive **Briefing Document** from the context. "
        "Include summary, key findings, implications, and recommended actions."
    ),
    SynthesisType.FAQ: (
        "Create an **FAQ** (8-12 Q&A pairs) from the context. "
        "Format as Markdown with ### for each question."
    ),
    SynthesisType.TIMELINE: (
        "Create a **Timeline** of events, milestones, or developments from the context. "
        "Use chronological Markdown list with dates where available."
    ),
}

TITLES = {
    SynthesisType.STUDY_GUIDE: "Study Guide",
    SynthesisType.BRIEFING: "Briefing Doc",
    SynthesisType.FAQ: "FAQ",
    SynthesisType.TIMELINE: "Timeline",
}


def _format_context(retrieved_docs: list[tuple]) -> str:
    parts = []
    for i, (doc, _) in enumerate(retrieved_docs, 1):
        filename = doc.metadata.get("source", "Unknown")
        parts.append(f"--- Source {i}: {filename} ---\n{doc.page_content.strip()}")
    return "\n\n".join(parts)


async def generate_synthesis(
    notebook_id: str, synthesis_type: SynthesisType, retrieval_mode: RetrievalMode
) -> tuple[str, str]:
    """Return (title, markdown content) for a synthesis artifact."""
    query_map = {
        SynthesisType.STUDY_GUIDE: "main topics concepts definitions study material",
        SynthesisType.BRIEFING: "key findings summary recommendations executive overview",
        SynthesisType.FAQ: "common questions answers facts details",
        SynthesisType.TIMELINE: "dates events chronology milestones history sequence",
    }
    retrieved = retrieve(
        query_map[synthesis_type],
        retrieval_mode,
        notebook_id,
        k=settings.default_k,
    )
    if not retrieved:
        raise ValueError(
            "No sources in this notebook yet. Add documents before generating."
        )

    context = _format_context(retrieved)
    instruction = PROMPTS[synthesis_type]

    llm = get_llm(temperature=0.3)
    messages = [
        SystemMessage(
            content=(
                "You are a research assistant. Use ONLY the provided context. "
                "If context is thin, say what is missing. Output Markdown only.\n\n"
                f"Context:\n{context}"
            )
        ),
        HumanMessage(content=instruction),
    ]
    response = await llm.ainvoke(messages)
    content = response.content if isinstance(response.content, str) else str(response.content)
    return TITLES[synthesis_type], content
