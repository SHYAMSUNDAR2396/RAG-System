import logging
from langchain_core.language_models import BaseChatModel
from config import settings

logger = logging.getLogger(__name__)

def get_llm(temperature: float = 0.3) -> BaseChatModel:
    """Return the configured LLM.
    
    Checks the LLM_PROVIDER env variable ('gemini' or 'ollama').
    Defaults to 'gemini' if GOOGLE_API_KEY is set, otherwise 'ollama'.
    """
    import os
    default_provider = "gemini" if settings.google_api_key else "ollama"
    provider = os.getenv("LLM_PROVIDER", default_provider).lower()

    if provider == "gemini" and settings.google_api_key:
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
