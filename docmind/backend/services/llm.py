import logging
from langchain_core.language_models import BaseChatModel
from config import settings

logger = logging.getLogger(__name__)

def get_llm(temperature: float = 0.3) -> BaseChatModel:
    """Return the configured LLM.
    
    If GOOGLE_API_KEY is configured, returns ChatGoogleGenerativeAI (gemini-2.5-flash).
    Otherwise, falls back to local ChatOllama.
    """
    if settings.google_api_key:
        try:
            from langchain_google_genai import ChatGoogleGenerativeAI
            logger.info("Using Google Gemini API (gemini-2.5-flash)")
            return ChatGoogleGenerativeAI(
                model="gemini-2.5-flash",
                google_api_key=settings.google_api_key,
                temperature=temperature,
            )
        except ImportError:
            logger.warning("langchain-google-genai not installed. Falling back to Ollama.")
            
    # Default to Ollama
    from langchain_ollama import ChatOllama
    logger.info("Using local Ollama (%s)", settings.llm_model)
    return ChatOllama(
        model=settings.llm_model,
        base_url=settings.ollama_base_url,
        temperature=temperature,
    )
