"""Production ingestion rate limiter and payload guardrails.

Supports thread-safe in-memory sliding-window limiting for single-instance/dev
and optional Upstash Redis REST sliding-window limiting when configured.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

import httpx


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, *, now: float | None = None) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        ts = now if now is not None else time.monotonic()
        cutoff = ts - self.window_seconds
        with self._lock:
            q = self._buckets[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (ts - q[0])) + 1)
                return False, retry_after
            q.append(ts)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


def check_upstash_rate_limit(
    *,
    rest_url: str,
    rest_token: str,
    key: str,
    max_requests: int,
    window_seconds: int,
) -> tuple[bool, int]:
    """Optional distributed rate limit via Upstash Redis REST INCR + EXPIRE."""
    redis_key = f"mh:rl:{key}:{int(time.time() // window_seconds)}"
    headers = {"Authorization": f"Bearer {rest_token}"}
    with httpx.Client(timeout=1.5) as client:
        resp = client.post(
            f"{rest_url.rstrip('/')}/pipeline",
            headers=headers,
            json=[["INCR", redis_key], ["EXPIRE", redis_key, window_seconds, "NX"]],
        )
        resp.raise_for_status()
        data = resp.json()
        count = int(data[0]["result"])
        if count > max_requests:
            return False, window_seconds
        return True, 0
