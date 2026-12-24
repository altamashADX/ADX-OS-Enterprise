"""Pluggable sliding-window rate limiter with bounded in-memory storage.

Note: `InMemorySlidingWindowBackend` keeps counters in per-process memory only.
It protects single-process deployments and local development, but does NOT share
state across multiple worker processes. For multi-worker production deployments,
configure a Redis-backed implementation of `RateLimiterBackend`.
"""

from __future__ import annotations

import math
import threading
import time
from collections import OrderedDict, deque
from collections.abc import Callable, Sequence
from typing import Protocol, runtime_checkable


@runtime_checkable
class RateLimiterBackend(Protocol):
    """Storage backend abstraction enabling future Redis drop-in support."""

    async def check_and_record(
        self,
        keys: Sequence[str],
        *,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """Verify all keys are under limit and atomically record an attempt."""

    def reset(self) -> None:
        """Clear stored rate-limit buckets (used primarily in tests)."""


class InMemorySlidingWindowBackend:
    """Thread-safe, bounded per-process sliding-window store with expired-key eviction."""

    def __init__(
        self,
        *,
        max_keys: int = 10_000,
        clock: Callable[[], float] | None = None,
    ) -> None:
        if max_keys < 1:
            raise ValueError("max_keys must be >= 1.")
        self._lock = threading.Lock()
        self._max_keys = max_keys
        self._clock = clock or time.monotonic
        # Map key -> (max_window_seconds_seen, timestamps deque)
        self._buckets: OrderedDict[str, tuple[int, deque[float]]] = OrderedDict()

    def _evict_expired_unlocked(self, now: float) -> int:
        """Remove all buckets whose newest recorded attempt has expired."""
        expired_keys = [
            key
            for key, (win_sec, bucket) in self._buckets.items()
            if not bucket or bucket[-1] <= now - win_sec
        ]
        for key in expired_keys:
            del self._buckets[key]
        return len(expired_keys)

    def prune_expired(self) -> int:
        """Prune expired rate-limit keys and return the count removed."""
        now = self._clock()
        with self._lock:
            return self._evict_expired_unlocked(now)

    def key_count(self) -> int:
        """Return the current number of tracked buckets."""
        with self._lock:
            return len(self._buckets)

    async def check_and_record(
        self,
        keys: Sequence[str],
        *,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """Check all keys against the sliding window and record if permitted."""
        if max_attempts < 1:
            raise ValueError("max_attempts must be >= 1.")
        if window_seconds < 1:
            raise ValueError("window_seconds must be >= 1.")

        unique_keys = tuple(dict.fromkeys(key for key in keys if key))
        if not unique_keys:
            return True, 0

        now = self._clock()
        cutoff = now - window_seconds

        with self._lock:
            for key in unique_keys:
                entry = self._buckets.get(key)
                if entry is None:
                    continue
                _, bucket = entry
                while bucket and bucket[0] <= cutoff:
                    bucket.popleft()
                if not bucket:
                    del self._buckets[key]
                    continue
                if len(bucket) >= max_attempts:
                    self._buckets.move_to_end(key)
                    remaining = bucket[0] + window_seconds - now
                    retry_after = max(1, math.ceil(remaining))
                    return False, retry_after

            new_keys_needed = sum(1 for key in unique_keys if key not in self._buckets)
            if new_keys_needed and len(self._buckets) + new_keys_needed > self._max_keys:
                self._evict_expired_unlocked(now)
                while (
                    self._buckets
                    and len(self._buckets) + new_keys_needed > self._max_keys
                ):
                    self._buckets.popitem(last=False)

            for key in unique_keys:
                existing = self._buckets.get(key)
                if existing is not None:
                    prev_window, bucket = existing
                    bucket.append(now)
                    if window_seconds > prev_window:
                        self._buckets[key] = (window_seconds, bucket)
                    self._buckets.move_to_end(key)
                else:
                    self._buckets[key] = (window_seconds, deque((now,)))

            return True, 0

    def reset(self) -> None:
        """Clear all tracked rate-limit buckets."""
        with self._lock:
            self._buckets.clear()


class SlidingWindowRateLimiter:
    """Rate limiter delegating storage/coordination to a pluggable backend."""

    def __init__(self, backend: RateLimiterBackend | None = None) -> None:
        self._backend: RateLimiterBackend = backend or InMemorySlidingWindowBackend()

    @property
    def backend(self) -> RateLimiterBackend:
        return self._backend

    async def check_and_record(
        self,
        keys: Sequence[str],
        *,
        max_attempts: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """Check whether all keys are within limits and record this attempt."""
        return await self._backend.check_and_record(
            keys,
            max_attempts=max_attempts,
            window_seconds=window_seconds,
        )

    def reset(self) -> None:
        """Reset all rate-limiter state on the configured backend."""
        self._backend.reset()


login_rate_limiter = SlidingWindowRateLimiter()
refresh_rate_limiter = SlidingWindowRateLimiter()
enquiry_rate_limiter = SlidingWindowRateLimiter()
recovery_rate_limiter = SlidingWindowRateLimiter()
