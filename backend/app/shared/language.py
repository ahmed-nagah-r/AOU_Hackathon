"""Learner-facing language helpers for generated assessment content."""

from __future__ import annotations

from typing import Literal

LanguageCode = Literal["en", "ar"]


def normalize_language(value: str | None) -> LanguageCode:
    raw = (value or "en").strip().lower()
    if raw in {"ar", "arabic", "العربية"}:
        return "ar"
    return "en"


def language_instruction(language: str | None) -> str:
    """Return a generation constraint for learner-visible LLM content."""
    if normalize_language(language) == "ar":
        return (
            "Language requirement: write every learner-facing title, question, "
            "option, prompt, and short rubric phrase in Modern Standard Arabic "
            "(العربية الفصحى). Keep JSON keys in English."
        )
    return (
        "Language requirement: write every learner-facing title, question, "
        "option, and prompt in clear English."
    )


def detect_language_from_prompt(prompt: str) -> LanguageCode:
    text = prompt or ""
    lower = text.lower()
    if "[language:ar]" in lower or "language: ar" in lower:
        return "ar"
    if "بالعربية" in text or "اللغة العربية" in text:
        return "ar"
    return "en"
