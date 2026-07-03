"""LLM grading quality evaluation (DeepEval / G-Eval)."""

from __future__ import annotations

__all__ = [
    "build_rubric_coherence_metric",
    "build_rubric_fairness_metric",
    "get_masaar_eval_judge",
]


def __getattr__(name: str) -> object:
    """Lazy imports so optional ``deepeval`` is not required at package import."""
    if name == "get_masaar_eval_judge":
        from app.evals.litellm_judge import get_masaar_eval_judge

        return get_masaar_eval_judge
    if name == "build_rubric_coherence_metric":
        from app.evals.grading_geval import build_rubric_coherence_metric

        return build_rubric_coherence_metric
    if name == "build_rubric_fairness_metric":
        from app.evals.grading_geval import build_rubric_fairness_metric

        return build_rubric_fairness_metric
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
