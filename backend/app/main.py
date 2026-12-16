"""SkyGazer AR FastAPI Application Factory."""

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.core.config import settings
from app.core.rate_limit import rate_limit_middleware

_LAN_ORIGIN_REGEX = (
    r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?"
)

app = FastAPI(
    title=settings.project_name,
    version=settings.version,
    description="SkyGazer AR Ephemeris & Computer Vision Microservice for solar tracking and augmented reality.",
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy",
        "camera=(self), geolocation=(self), gyroscope=(self), magnetometer=(self), accelerometer=(self)",
    )
    response.headers.setdefault(
        "Content-Security-Policy-Report-Only",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    )
    if request.url.scheme == "https" or settings.environment == "production":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


app.middleware("http")(rate_limit_middleware)

# CORS: explicit origins, no wildcard+credentials, LAN regex only in development
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex or (_LAN_ORIGIN_REGEX if settings.cors_allow_lan_regex else None),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

app.include_router(api_router)


# Resolve production static files directory (built React frontend)
_BACKEND_ROOT = Path(__file__).resolve().parents[1]
STATIC_DIR = Path(os.getenv("FRONTEND_DIST_DIR", _BACKEND_ROOT / "static")).resolve()


def _resolve_safe_static_path(static_root: Path, requested_path: str) -> Path | None:
    """Resolve a static path safely, blocking traversal and dotfiles."""
    if not requested_path:
        return None
    normalized = requested_path.lstrip("/")
    if not normalized:
        return None
    parts = Path(normalized).parts
    if any(part.startswith(".") or part == ".." for part in parts):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    candidate = (static_root / normalized).resolve()
    if not candidate.is_relative_to(static_root):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if candidate.exists() and candidate.is_file():
        return candidate
    return None


if STATIC_DIR.exists() and (STATIC_DIR / "index.html").exists():
    if (STATIC_DIR / "assets").exists():
        app.mount("/assets", StaticFiles(directory=str(STATIC_DIR / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = _resolve_safe_static_path(STATIC_DIR, full_path)
        if candidate is not None:
            return FileResponse(candidate)
        return FileResponse(STATIC_DIR / "index.html")
else:
    @app.get("/")
    def root():
        payload = {
            "project": settings.project_name,
            "version": settings.version,
            "health": "/api/health",
        }
        if settings.enable_docs:
            payload["docs"] = "/docs"
        return payload
