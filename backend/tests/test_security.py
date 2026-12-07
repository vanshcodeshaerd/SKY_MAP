"""Security regression tests for SkyGazer AR FastAPI backend."""

from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.rate_limit import rate_limiter
from app.main import _resolve_safe_static_path, app

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    rate_limiter.reset()
    yield
    rate_limiter.reset()


def test_security_headers_present():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "camera=(self)" in res.headers.get("permissions-policy", "")
    assert "frame-ancestors 'none'" in res.headers.get(
        "content-security-policy-report-only", ""
    )


def test_static_path_traversal_and_dotfiles_blocked(tmp_path: Path):
    static_dir = tmp_path / "static"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html></html>")
    (static_dir / ".env").write_text("SECRET=1234")
    outside = tmp_path / "secret.txt"
    outside.write_text("top-secret")

    with pytest.raises(HTTPException) as exc1:
        _resolve_safe_static_path(static_dir, "../secret.txt")
    assert exc1.value.status_code == 404

    with pytest.raises(HTTPException) as exc2:
        _resolve_safe_static_path(static_dir, ".env")
    assert exc2.value.status_code == 404

    with pytest.raises(HTTPException) as exc3:
        _resolve_safe_static_path(static_dir, ".git/config")
    assert exc3.value.status_code == 404


def test_vision_rejects_spoofed_magic_bytes():
    fake_png = b"not-a-real-png-payload"
    res = client.post(
        "/api/vision/process",
        files={"file": ("payload.png", fake_png, "image/png")},
    )
    assert res.status_code == 400
    assert "signature" in res.json()["detail"].lower()


def test_vision_rejects_oversized_upload(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_bytes", 128)
    big_payload = b"\x89PNG\r\n\x1a\n" + (b"\x00" * 256)
    res = client.post(
        "/api/vision/process",
        files={"file": ("big.png", big_payload, "image/png")},
    )
    assert res.status_code == 413


def test_vision_sanitizes_filename_and_hides_internal_errors():
    # Valid PNG magic bytes but corrupted body -> 422 without raw Python traceback/exception
    corrupt_png = b"\x89PNG\r\n\x1a\ncorrupted-body"
    res = client.post(
        "/api/vision/process",
        files={"file": ("../../evil.png", corrupt_png, "image/png")},
    )
    assert res.status_code == 422
    assert res.json()["detail"] == "Invalid or unsupported image dimensions/encoding."

    # Valid PNG with traversal filename -> sanitized filename in response
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    cv2.circle(img, (50, 50), 10, (255, 255, 255), -1)
    _, encoded = cv2.imencode(".png", img)
    ok_res = client.post(
        "/api/vision/process",
        files={"file": ("../../sky.png", encoded.tobytes(), "image/png")},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["filename"] == "sky.png"


def test_rate_limiting_enforced_and_ignores_spoofed_xff(monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_general_per_min", 2)
    monkeypatch.setattr(settings, "rate_limit_enabled", True)

    r1 = client.get("/api/health", headers={"X-Forwarded-For": "1.1.1.1"})
    r2 = client.get("/api/health", headers={"X-Forwarded-For": "2.2.2.2"})
    r3 = client.get("/api/health", headers={"X-Forwarded-For": "3.3.3.3"})

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert "retry-after" in {k.lower() for k in r3.headers.keys()}
