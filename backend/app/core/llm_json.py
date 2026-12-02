"""Shared helpers for JSON-shaped LLM responses (text and vision)."""

from __future__ import annotations

import json
from typing import Any

from app.config import get_settings


def extract_llm_text(content: str | list[object] | None) -> str:
    """Flatten model message content, skipping reasoning blocks."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        # LangChain content blocks are sometimes objects with .type/.text
        text_attr = getattr(content, "text", None)
        if isinstance(text_attr, str):
            return text_attr
        return str(content)

    parts: list[str] = []
    for block in content:
        if isinstance(block, str):
            parts.append(block)
            continue
        if isinstance(block, dict):
            block_type = block.get("type")
            if block_type in {"thinking", "reasoning"}:
                continue
            if block_type == "text":
                text = block.get("text")
                if isinstance(text, str):
                    parts.append(text)
                continue
            possible = block.get("text") or block.get("content")
            if isinstance(possible, str) and possible.strip():
                parts.append(possible)
            continue
        block_type = getattr(block, "type", None)
        if block_type in {"thinking", "reasoning"}:
            continue
        text_attr = getattr(block, "text", None)
        if isinstance(text_attr, str) and text_attr.strip():
            parts.append(text_attr)
    return "".join(parts) if parts else ""


def message_content_to_text(message: object) -> str:
    """Best-effort plain text from a LangChain AIMessage / similar."""
    content = getattr(message, "content", None)
    text = extract_llm_text(content).strip()
    if text:
        return text
    additional = getattr(message, "additional_kwargs", None) or {}
    if isinstance(additional, dict):
        for key in ("reasoning_content", "reasoning", "content"):
            value = additional.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    metadata = getattr(message, "response_metadata", None) or {}
    if isinstance(metadata, dict):
        for key in ("reasoning_content", "reasoning"):
            value = metadata.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    return ""


def extract_json(content: str) -> str:
    """Extract a JSON object substring from model output."""
    start = content.find("{")
    if start == -1:
        return content
    decoder = json.JSONDecoder()
    try:
        _, end = decoder.raw_decode(content[start:])
        return content[start : start + end]
    except json.JSONDecodeError:
        end = content.rfind("}")
        if end > start:
            return content[start : end + 1]
        return content


def parse_llm_json(content: str | list[object] | None) -> dict[str, Any]:
    """Parse JSON from raw or block-structured LLM output."""
    text = extract_llm_text(content).strip()
    if text.startswith("```json"):
        text = text.removeprefix("```json").strip()
    if text.startswith("```"):
        text = text.removeprefix("```").strip()
    if text.endswith("```"):
        text = text.removesuffix("```").strip()

    start = text.find("{")
    if start == -1:
        raise json.JSONDecodeError("No JSON object found", text, 0)
    decoder = json.JSONDecoder()
    obj, _ = decoder.raw_decode(text[start:])
    if not isinstance(obj, dict):
        raise json.JSONDecodeError("Expected JSON object", text, start)
    return obj


def prefers_raw_json_model(model: str | None = None) -> bool:
    """Return True when structured output should be skipped for this model."""
    name = (model or get_settings().LITELLM_MODEL).lower()
    # Groq/OpenAI-compat structured schemas reject optional nested fields;
    # reasoning models also emit better JSON via free-form completion.
    return any(
        token in name
        for token in (
            "kimi",
            "k2.",
            "k2-",
            "gpt-oss",
            "groq/",
            "qwen",
        )
    )


def resolve_vision_model(model: str | None = None) -> str:
    """Return the vision model id, falling back to the default LLM model."""
    settings = get_settings()
    return model or settings.LITELLM_VISION_MODEL or settings.LITELLM_MODEL


__all__ = [
    "extract_json",
    "extract_llm_text",
    "message_content_to_text",
    "parse_llm_json",
    "prefers_raw_json_model",
    "resolve_vision_model",
]
