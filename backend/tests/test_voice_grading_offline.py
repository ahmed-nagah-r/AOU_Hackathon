"""Offline voice grading checks that do not require DeepEval or live LLM calls."""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.evals.grading_goldens import VOICE_GRADING_GOLDENS
from app.features.voice.evaluation import _grade_transcript_with_llm


@pytest.mark.asyncio
async def test_offline_voice_grader_mock_serializes_rubric():
    """Sanity: mocked grader output is JSON-safe for the G-Eval harness (no API)."""
    golden = VOICE_GRADING_GOLDENS[0]
    mock_response = MagicMock()
    mock_response.content = golden.rubric_json
    mock_llm = AsyncMock()
    mock_llm.ainvoke = AsyncMock(return_value=mock_response)

    rubric = await _grade_transcript_with_llm(
        golden.question,
        golden.transcript,
        golden.difficulty,
        mock_llm,
    )
    assert rubric.overall > 0.5
    payload = json.loads(json.dumps(rubric.model_dump()))
    assert 0.0 <= payload["overall"] <= 1.0
