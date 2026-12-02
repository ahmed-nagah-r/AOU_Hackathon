"""Celery application for async grading, report and email jobs.

The ``worker`` Compose service runs this app whenever ``CELERY_PIPELINES`` is
true (required in production). Tasks are acknowledged only after they finish,
so a worker crash or redeploy re-queues in-flight jobs instead of losing them.
"""

from __future__ import annotations

from celery import Celery

from app.config import get_settings

_settings = get_settings()
_TASK_TIME_LIMIT_SECONDS = 300
_TASK_SOFT_TIME_LIMIT_SECONDS = 270
_TASK_RETRY_OPTS: dict[str, object] = {
    "autoretry_for": (Exception,),
    "retry_backoff": True,
    "retry_backoff_max": 60,
    "retry_jitter": True,
    "max_retries": 3,
}

celery_app = Celery(
    "masaar",
    broker=_settings.REDIS_URL,
    backend=_settings.REDIS_URL,
)

celery_app.conf.update(
    task_default_queue="default",
    task_track_started=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    # Redis redelivers unacked tasks after this window; keep it above the
    # longest task time limit so running jobs are not duplicated.
    broker_transport_options={"visibility_timeout": 3600},
    broker_connection_retry_on_startup=True,
    result_expires=86400,
    worker_prefetch_multiplier=1,
    task_time_limit=_TASK_TIME_LIMIT_SECONDS,
    task_soft_time_limit=_TASK_SOFT_TIME_LIMIT_SECONDS,
    task_annotations={"*": _TASK_RETRY_OPTS},
    include=[
        "app.workers.report_tasks",
        "app.workers.email_tasks",
        "app.workers.pipeline_tasks",
    ],
)

__all__ = ["celery_app"]
