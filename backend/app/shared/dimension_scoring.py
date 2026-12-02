"""Shared helpers for 1–10 skill-dimension scores.

False or missing dimension signals are "not assessed" (SQL NULL), never 1/10.
Radar aggregation then skips those dimensions instead of dragging Soft/Growth
into every report.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Final

DIMENSIONS: Final[tuple[str, ...]] = (
    "thinking",
    "soft",
    "work",
    "digital_ai",
    "growth",
)


def clamp_score(raw: int) -> int:
    """Force a whole-integer skill score into the 1–10 range."""
    return max(1, min(10, raw))


def rate_to_score(signal_count: int, total: int) -> int | None:
    """Map an engagement rate to 1–10, or ``None`` when the dimension was idle."""
    if signal_count <= 0 or total <= 0:
        return None
    return clamp_score(round((signal_count / total) * 10))


def scores_from_stats(
    dimension_stats: Mapping[str, Mapping[str, Any]],
) -> dict[str, int | None]:
    """Build a five-dimension score dict from analysis tallies."""
    scores: dict[str, int | None] = {}
    for dim in DIMENSIONS:
        stats = dimension_stats.get(dim) or {}
        scores[dim] = rate_to_score(
            int(stats.get("signal_count") or 0),
            int(stats.get("total") or 0),
        )
    return scores


def score_from_objective(score: float, dimension: str) -> dict[str, int | None]:
    """Map a 0–1 tool score onto one named dimension; others stay ``None``."""
    scores: dict[str, int | None] = {name: None for name in DIMENSIONS}
    if dimension in scores:
        clamped = max(0.0, min(1.0, float(score)))
        scores[dimension] = clamp_score(round(clamped * 10))
    return scores


__all__ = [
    "DIMENSIONS",
    "clamp_score",
    "rate_to_score",
    "score_from_objective",
    "scores_from_stats",
]
