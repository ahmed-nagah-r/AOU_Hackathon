"""Tests for Celery pipeline task registration and eager execution."""

from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import patch

import pytest

from app.workers.celery_app import celery_app
from app.workers.pipeline_tasks import mcq_start_task


@pytest.fixture
def celery_eager() -> Iterator[None]:
    """Run Celery tasks synchronously in-process for unit tests."""
    previous = celery_app.conf.task_always_eager
    celery_app.conf.task_always_eager = True
    try:
        yield
    finally:
        celery_app.conf.task_always_eager = previous


def test_mcq_start_task_runs_in_celery_eager_mode(celery_eager: None) -> None:
    """Keyword-only pipeline tasks must accept Celery invocation (no bind=True)."""
    with (
        patch("app.workers.pipeline_tasks.run_async") as run_async_mock,
        patch("app.workers.pipeline_tasks.mcq_start"),
        patch("app.workers.pipeline_tasks._record_task"),
    ):
        result = mcq_start_task.apply(kwargs={"session_id": "sess-eager-1"})

    assert result.successful()
    assert result.result == {"session_id": "sess-eager-1", "status": "completed"}
    run_async_mock.assert_called_once()
