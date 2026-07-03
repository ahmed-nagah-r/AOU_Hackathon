"""Offline checks for the DeepEval G-Eval metric factories (mocked deepeval)."""

from __future__ import annotations

import sys
from types import ModuleType
from unittest.mock import MagicMock


def _install_deepeval_stubs() -> None:
    """Stub deepeval so grading_geval can be imported without the full package."""
    metrics_mod = ModuleType("deepeval.metrics")

    class _GEval:
        def __init__(self, **kwargs: object) -> None:
            self.kwargs = kwargs

    metrics_mod.GEval = _GEval  # type: ignore[attr-defined]

    test_case_mod = ModuleType("deepeval.test_case")

    class _LLMTestCaseParams:
        INPUT = "input"
        ACTUAL_OUTPUT = "actual_output"

    test_case_mod.LLMTestCaseParams = _LLMTestCaseParams  # type: ignore[attr-defined]

    deepeval_root = ModuleType("deepeval")
    sys.modules["deepeval"] = deepeval_root
    sys.modules["deepeval.metrics"] = metrics_mod
    sys.modules["deepeval.test_case"] = test_case_mod


def test_geval_metrics_use_llm_test_case_params() -> None:
    """GEval factories must wire LLMTestCaseParams (not SingleTurnParams)."""
    _install_deepeval_stubs()

    for module_name in list(sys.modules):
        if module_name.startswith("app.evals"):
            sys.modules.pop(module_name, None)

    judge_mod = ModuleType("app.evals.litellm_judge")
    judge_mod.MasaarLiteLLMJudge = MagicMock  # type: ignore[attr-defined]
    judge_mod.get_masaar_eval_judge = MagicMock(return_value=MagicMock())  # type: ignore[attr-defined]
    sys.modules["app.evals.litellm_judge"] = judge_mod

    from app.evals.grading_geval import (
        build_rubric_coherence_metric,
        build_rubric_fairness_metric,
        voice_grading_input,
    )

    fairness = build_rubric_fairness_metric()
    coherence = build_rubric_coherence_metric()
    assert fairness.kwargs["evaluation_params"] == [
        "input",
        "actual_output",
    ]
    assert coherence.kwargs["evaluation_params"] == ["actual_output"]

    payload = voice_grading_input("Explain REST", "Uses HTTP verbs", "beginner")
    assert "Explain REST" in payload
