"""Standalone background automation & outbox worker loop for ADX OS."""

from __future__ import annotations

import asyncio
import logging
import os
import signal
import sys

from app.db.session import dispose_engine, get_session_factory
from app.services.automation_worker import AutomationEngineService

logger = logging.getLogger("app.worker")


async def run_once() -> list[dict[str, object]]:
    """Run one complete automation & outbox cycle across active organisations."""
    factory = get_session_factory()
    async with factory() as db:
        return await AutomationEngineService.run_all_active_organisations(db)


async def run_daemon(interval_seconds: int = 60) -> None:
    """Continuously run scheduled automation cycles until SIGINT/SIGTERM."""
    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    logger.info("worker.started", extra={"event": "worker.started", "interval_seconds": interval_seconds})
    try:
        while not stop_event.is_set():
            results = await run_once()
            logger.info("worker.cycle_complete", extra={"event": "worker.cycle_complete", "orgs_processed": len(results)})
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=interval_seconds)
            except TimeoutError:
                continue
    finally:
        await dispose_engine()
        logger.info("worker.stopped", extra={"event": "worker.stopped"})


def main() -> None:
    once = "--once" in sys.argv
    interval = max(10, int(os.environ.get("WORKER_INTERVAL_SECONDS", "60")))
    if once:
        results = asyncio.run(run_once())
        asyncio.run(dispose_engine())
        print({"worker_once_results": results})
        return
    asyncio.run(run_daemon(interval_seconds=interval))


if __name__ == "__main__":
    main()
