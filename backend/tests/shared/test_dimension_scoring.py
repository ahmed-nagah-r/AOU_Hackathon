"""Unit tests for shared 1–10 dimension scoring helpers."""

from app.shared.dimension_scoring import (
    clamp_score,
    rate_to_score,
    score_from_objective,
    scores_from_stats,
)


def test_unassessed_dimension_is_none_not_one():
    assert rate_to_score(0, 3) is None
    assert rate_to_score(0, 0) is None


def test_full_engagement_is_ten():
    assert rate_to_score(3, 3) == 10


def test_clamp_score_bounds():
    assert clamp_score(0) == 1
    assert clamp_score(11) == 10
    assert clamp_score(7) == 7


def test_scores_from_stats_leaves_idle_dimensions_none():
    stats = {
        "thinking": {"signal_count": 2, "total": 3, "rate": 0.67},
        "soft": {"signal_count": 0, "total": 3, "rate": 0.0},
        "work": {"signal_count": 3, "total": 3, "rate": 1.0},
        "digital_ai": {"signal_count": 0, "total": 3, "rate": 0.0},
        "growth": {"signal_count": 0, "total": 0, "rate": 0.0},
    }
    scores = scores_from_stats(stats)
    assert scores["thinking"] == 7
    assert scores["work"] == 10
    assert scores["soft"] is None
    assert scores["digital_ai"] is None
    assert scores["growth"] is None


def test_score_from_objective_fills_only_named_dimension():
    scores = score_from_objective(0.8, "digital_ai")
    assert scores["digital_ai"] == 8
    assert scores["thinking"] is None
    assert scores["soft"] is None


def test_score_from_objective_failed_attempt_is_one():
    scores = score_from_objective(0.0, "thinking")
    assert scores["thinking"] == 1
