"""Helpers for building next-question adaptive plans (MCQ / diagram).

The async pipelines historically passed only ``next_question_index``, so the
generator never received difficulty, focus dimension, or an avoid-list — which
produced repeated beginner questions. These helpers derive a concrete plan from
session evidence without requiring an extra LLM call.
"""

from __future__ import annotations

from typing import Any, Iterable, Sequence

_DIFFICULTY_ORDER = ("beginner", "intermediate", "advanced")
_DIMENSIONS = ("thinking", "soft", "work", "digital_ai", "growth")


def normalize_difficulty(value: str | None, default: str = "beginner") -> str:
    raw = (value or "").strip().lower()
    aliases = {
        "easy": "beginner",
        "medium": "intermediate",
        "hard": "advanced",
    }
    mapped = aliases.get(raw, raw)
    return mapped if mapped in _DIFFICULTY_ORDER else default


def step_difficulty(current: str, mastery_level: str, *, max_difficulty: str = "advanced") -> str:
    """Step difficulty up/hold/down from mastery, clamped to admin max."""
    current_n = normalize_difficulty(current)
    max_n = normalize_difficulty(max_difficulty, default="advanced")
    idx = _DIFFICULTY_ORDER.index(current_n)
    max_idx = _DIFFICULTY_ORDER.index(max_n)
    if mastery_level == "high":
        next_idx = min(idx + 1, max_idx)
    elif mastery_level == "medium":
        next_idx = min(idx, max_idx)
    else:
        next_idx = max(idx - 1, 0)
    return _DIFFICULTY_ORDER[next_idx]


def mastery_from_binary_outcomes(outcomes: Sequence[bool]) -> str:
    """Map recent correct/incorrect outcomes to low/medium/high mastery."""
    if not outcomes:
        return "medium"
    rate = sum(1 for ok in outcomes if ok) / len(outcomes)
    if rate >= 0.7:
        return "high"
    if rate >= 0.4:
        return "medium"
    return "low"


def next_focus_dimension(
    used_dimensions: Iterable[str | None],
    *,
    prefer: str | None = None,
) -> str:
    """Pick the next focus dimension, preferring unused then ``prefer``."""
    seen: list[str] = []
    for raw in used_dimensions:
        if not raw:
            continue
        dim = str(raw).strip().lower()
        if dim in _DIMENSIONS:
            seen.append(dim)
    used = set(seen)
    if prefer and prefer in _DIMENSIONS and prefer not in used:
        return prefer
    for dim in _DIMENSIONS:
        if dim not in used:
            return dim
    if prefer and prefer in _DIMENSIONS:
        return prefer
    # Cycle from the most recent dimension when all have been seen.
    if seen:
        last = seen[-1]
        return _DIMENSIONS[(_DIMENSIONS.index(last) + 1) % len(_DIMENSIONS)]
    return "thinking"


def build_next_plan(
    *,
    next_question_index: int,
    session_id: str | None = None,
    memory_summary: str = "",
    current_difficulty: str | None = None,
    mastery_level: str = "medium",
    max_difficulty: str = "advanced",
    next_dimension: str | None = None,
    prior_questions: list[str] | None = None,
    prior_answers: list[str] | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Assemble the dict injected into MCQ/diagram generation prompts."""
    difficulty = step_difficulty(
        normalize_difficulty(current_difficulty),
        mastery_level,
        max_difficulty=max_difficulty,
    )
    dimension = next_dimension if next_dimension in _DIMENSIONS else "thinking"
    plan: dict[str, Any] = {
        "session_id": session_id,
        "next_question_index": next_question_index,
        "question_index": next_question_index,
        "next_difficulty": difficulty,
        "difficulty": difficulty,
        "next_dimension": dimension,
        "next_focus": dimension,
        "dimension": dimension,
        "memory_summary": memory_summary or "",
        "prior_questions": prior_questions or [],
        "avoid_questions": prior_questions or [],
        "avoid_answers": prior_answers or [],
        "mastery_level": mastery_level,
    }
    if extra:
        plan.update(extra)
    return plan


__all__ = [
    "build_next_plan",
    "mastery_from_binary_outcomes",
    "next_focus_dimension",
    "normalize_difficulty",
    "step_difficulty",
]
