"""LiteLLM gateway fallback wiring."""

from unittest.mock import MagicMock, patch

from app.core.llm import get_llm


def test_get_llm_passes_fallback_models():
    settings = MagicMock()
    settings.LITELLM_MODEL = "groq/openai/gpt-oss-120b"
    settings.LITELLM_API_KEY.get_secret_value.return_value = "gsk_test"
    settings.LITELLM_BASE_URL = ""
    settings.fallback_models_list = ["groq/llama-3.3-70b-versatile"]

    with (
        patch("app.core.llm.get_settings", return_value=settings),
        patch("app.core.llm.ChatLiteLLM") as chat,
    ):
        get_llm()

    kwargs = chat.call_args.kwargs
    assert kwargs["model"] == "groq/openai/gpt-oss-120b"
    assert kwargs["streaming"] is False
    assert kwargs["fallbacks"] == [{"model": "groq/llama-3.3-70b-versatile"}]


def test_get_llm_omits_fallbacks_when_empty():
    settings = MagicMock()
    settings.LITELLM_MODEL = "groq/openai/gpt-oss-120b"
    settings.LITELLM_API_KEY.get_secret_value.return_value = "gsk_test"
    settings.LITELLM_BASE_URL = ""
    settings.fallback_models_list = []

    with (
        patch("app.core.llm.get_settings", return_value=settings),
        patch("app.core.llm.ChatLiteLLM") as chat,
    ):
        get_llm()

    assert "fallbacks" not in chat.call_args.kwargs
