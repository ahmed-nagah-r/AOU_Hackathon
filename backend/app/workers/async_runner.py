"""Run async coroutines from synchronous Celery task bodies."""

from __future__ import annotations

import asyncio
import concurrent.futures
from collections.abc import Coroutine
from typing import Any, TypeVar

T = TypeVar("T")


def run_async(coro: Coroutine[Any, Any, T]) -> T:
    """Execute a coroutine even when already inside a running event loop.

    Celery workers call this from sync task bodies (no loop). The in-process
    fallback schedules report/email work from FastAPI's loop, so ``asyncio.run``
    alone raises. In that case run the coroutine on a worker thread.
    """
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


__all__ = ["run_async"]
