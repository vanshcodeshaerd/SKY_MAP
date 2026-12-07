"""In-memory sliding-window rate limiter middleware."""

import logging
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.config import settings

logger = logging.getLogger("skygazer.security")


class SlidingWindowRateLimiter:
    """Thread-safe per-IP sliding-window rate limiter."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._hits: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def check(self, key: str, bucket: str, limit: int) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        composite = (key, bucket)
        with self._lock:
            q = self._hits[composite]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(self.window_seconds - (now - q[0])) + 1)
                return False, retry_after
            q.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter(window_seconds=60)


def get_client_ip(request: Request) -> str:
    """Extract client IP, trusting X-Forwarded-For only from configured proxies."""
    peer_ip = request.client.host if request.client else "unknown"
    if peer_ip in settings.trusted_proxy_ips:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return peer_ip


def get_route_bucket_and_limit(path: str) -> Tuple[str, int]:
    if path.startswith("/api/vision/process"):
        return "vision", settings.rate_limit_vision_per_min
    if path.startswith("/api/solar/path"):
        return "solar_path", settings.rate_limit_path_per_min
    return "general", settings.rate_limit_general_per_min


async def rate_limit_middleware(request: Request, call_next):
    if not settings.rate_limit_enabled or not request.url.path.startswith("/api"):
        return await call_next(request)

    client_ip = get_client_ip(request)
    bucket, limit = get_route_bucket_and_limit(request.url.path)
    allowed, retry_after = rate_limiter.check(client_ip, bucket, limit)
    if not allowed:
        logger.warning(
            "rate_limit_exceeded ip=%s bucket=%s path=%s",
            client_ip,
            bucket,
            request.url.path,
        )
        return JSONResponse(
            status_code=429,
            content={"detail": "Rate limit exceeded. Please retry later."},
            headers={"Retry-After": str(retry_after)},
        )

    return await call_next(request)
