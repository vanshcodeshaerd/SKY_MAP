# Security Audit
**Date:** 2026-12-08 | **Base Commit:** `98ad05c` | **Branch:** `security-audit-hardening` | **Scope:** Full-stack audit & hardening of SkyMap AR / SkyGazer AR (`frontend/`, `backend/`, `Dockerfile`, `vercel.json`, `.gitignore`, `.dockerignore`)

## Application Map
- **Frontend:** React 18, TypeScript, Vite 6, Three.js / React Three Fiber, Tailwind CSS (`frontend/`) — hosted on Vercel (`vercel.json`, `frontend/vercel.json`) or served as static SPA from FastAPI (`backend/static`).
- **Backend:** Python 3.11+, FastAPI, Uvicorn, Skyfield (NASA JPL DE421 local kernel), OpenCV 4 (`opencv-python-headless`), Pydantic v2 (`backend/`).
- **Database / Auth:** None (stateless astronomy & CV computation; client-side `localStorage` for UI mission/geolocation preferences).
- **Endpoints:**
  - `GET /api/health` — Public, read-only health/status metadata.
  - `GET /api/solar/position` — Public, stateless Skyfield ephemeris calculation from query coordinates.
  - `GET /api/solar/path` — Public, stateless 24-hour diurnal trajectory & solar event calculation.
  - `POST /api/vision/process` — Public, stateless OpenCV image upload & centroid extraction (JPEG/PNG).
  - `GET /{full_path:path}` — Public, static SPA file serving when `backend/static/index.html` exists.

## Summary
- **Critical:** 1 found, 1 fixed (`cross-spawn` command injection vulnerability in `frontend/` dependencies).
- **High:** 3 found, 3 fixed (SPA static path traversal & dotfile exposure, overly permissive production CORS regex/credentials, unbounded upload buffering + spoofable `Content-Type` + missing image dimension bounds).
- **Medium:** 3 found, 3 fixed (missing API rate limiting, missing HTTP security headers, unconditional Swagger/ReDoc exposure & raw exception detail leakage).
- **Low:** 2 found, 2 fixed (`.env.*` / `.dockerignore` coverage & `.env.example`, non-root container user in `Dockerfile`).
- **Open / Partial:** Python `pip-audit` and git-history secret scanners (`gitleaks`/`trufflehog`) are not installed in this environment (marked `Partial` based on manual inspection).

## Checklist
| # | Check | Status | Evidence |
| --- | --- | --- | --- |
| 1 | API keys | Pass | Searched `frontend/src` and `backend/app`; no API keys, tokens, or secrets found. Only `VITE_API_BASE_URL` is read in `frontend/src/services/api.ts:7`. |
| 2 | Env variables | Fixed | Added env-driven config in `backend/app/core/config.py`, `.env.example`, and expanded `.gitignore` to `.env*` (`!.env.example`). |
| 3 | Admin routes | N/A | Application has no admin pages or admin API routes. |
| 4 | Authentication | N/A | Application has no user accounts, sessions, or authentication flows. |
| 5 | Own data only | N/A | No multi-user backend state or database; all endpoints are stateless public computations. |
| 6 | Input validation | Fixed | Added streaming size-capped upload reading, JPEG/PNG magic-byte verification, filename sanitization (`backend/app/api/endpoints/vision.py`), and max pixel/dimension checks (`backend/app/services/image_processor.py`). |
| 7 | XSS | Pass | Searched `frontend/src` for `innerHTML`, `dangerouslySetInnerHTML`, `eval(`, `Function(`, `javascript:`; 0 matches. React JSX escaping used throughout. |
| 8 | Rate limiting | Fixed | Added `SlidingWindowRateLimiter` and `rate_limit_middleware` (`backend/app/core/rate_limit.py`) with stricter limits on `/api/vision/process` and `/api/solar/path`, and trusted-proxy `X-Forwarded-For` handling. |
| 9 | CORS | Fixed | Restricted `allow_methods` (`GET, POST, OPTIONS`), `allow_headers` (`Content-Type, Accept`), `allow_credentials=False`, env-configurable `CORS_ORIGINS`, and gated LAN regex to `development` (`backend/app/main.py`, `backend/app/core/config.py`). |
| 10 | Security headers | Fixed | Added `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy-Report-Only`, and `Strict-Transport-Security` in `backend/app/main.py`, `vercel.json`, and `frontend/vercel.json`. |
| 11 | Debug mode | Fixed | Disabled `/docs`, `/redoc`, and `/openapi.json` when `ENVIRONMENT=production` unless `ENABLE_DOCS=true`; removed raw `str(exc)` from HTTP 422 response in `backend/app/api/endpoints/vision.py`. |
| 12 | Dependencies | Partial | `npm audit fix` resolved Critical `cross-spawn` in `frontend/` (`found 0 vulnerabilities`). `pip-audit` is not installed in `.venv` for Python dependency CVE scanning. |
| 13 | Unused packages | Pass | Verified all 10 runtime dependencies in `frontend/package.json` are actively imported in `frontend/src`. |
| 14 | Exposed files | Fixed | Fixed path traversal & dotfile exposure in `_resolve_safe_static_path` (`backend/app/main.py`), excluded `.env*`, `_import_orbitarium`, `orbitarium-planet-atlas*.zip`, and `backend/tests` in `.dockerignore`, and added non-root `appuser` in `Dockerfile`. |
| 15 | Database | N/A | No database is used in this project. |
| 16 | Password hashing | N/A | No passwords or user credentials exist. |
| 17 | Git history | Partial | `gitleaks`/`trufflehog` unavailable; checked `git ls-files` for sensitive filenames (0 matches). Full commit-diff scan failed on sandbox `sh.exe` error. |
| 18 | Full audit | Fixed | Verified no SSRF, command injection, or open redirects; added security warning logging for rate limits & rejected image uploads; ran 18/18 pytest tests and frontend production build. |

## Findings
1. **[Critical] Command Injection in `cross-spawn` (`frontend/package-lock.json`)**
   - **Risk:** `cross-spawn` 7.0.0–7.1.0 had known Windows command/argument injection advisories (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f).
   - **Fix:** Ran `npm audit fix` in `frontend/`.
   - **Verified:** `npm audit` returned `found 0 vulnerabilities` and `npm run build` succeeded.

2. **[High] Path Traversal & Dotfile Exposure in SPA Static Handler (`backend/app/main.py`)**
   - **Risk:** `STATIC_DIR / full_path` did not canonicalize paths or reject `..` / dotfiles (`.env`, `.git`).
   - **Fix:** Added `_resolve_safe_static_path` using `.resolve()`, `.is_relative_to(static_root)`, and rejecting any path segment starting with `.` or `..`.
   - **Verified:** `test_static_path_traversal_and_dotfiles_blocked` in `backend/tests/test_security.py` passes (404 raised).

3. **[High] Overly Permissive CORS & `allow_credentials=True` (`backend/app/main.py`)**
   - **Risk:** Private-LAN regex was active in all environments with `allow_credentials=True` and wildcard methods/headers.
   - **Fix:** Gated `CORS_ALLOW_LAN_REGEX` to `development`, set `allow_credentials=False`, restricted methods/headers, and made `CORS_ORIGINS` env-configurable.
   - **Verified:** Inspected `backend/app/main.py` and `backend/app/core/config.py`; full API test suite passes.

4. **[High] Unbounded Upload Read, Spoofable `Content-Type`, & Decompression Bomb Risk (`backend/app/api/endpoints/vision.py`, `backend/app/services/image_processor.py`)**
   - **Risk:** `await file.read()` buffered entire uploads before size checking, relied solely on client-supplied `Content-Type`, and decoded arbitrary image dimensions.
   - **Fix:** Stream-read uploads in 64 KB chunks up to `max_upload_bytes`, verified JPEG/PNG magic bytes, sanitized `filename`, and enforced `max_image_dimension` (8192) and `max_image_pixels` (25M).
   - **Verified:** `test_vision_rejects_spoofed_magic_bytes`, `test_vision_rejects_oversized_upload`, and `test_vision_sanitizes_filename_and_hides_internal_errors` pass.

5. **[Medium] Missing Rate Limiting (`backend/app/core/rate_limit.py`, `backend/app/main.py`)**
   - **Risk:** CPU/memory-intensive endpoints (`/api/vision/process`, `/api/solar/path`) had no request throttling.
   - **Fix:** Added per-IP sliding-window rate limiting middleware with trusted-proxy `X-Forwarded-For` handling and `429 Retry-After` responses.
   - **Verified:** `test_rate_limiting_enforced_and_ignores_spoofed_xff` passes.

6. **[Medium] Missing Security Headers (`backend/app/main.py`, `vercel.json`, `frontend/vercel.json`)**
   - **Risk:** Responses lacked clickjacking, MIME-sniffing, referrer, permissions, and CSP protections.
   - **Fix:** Added security headers middleware in FastAPI and `headers` rules in both `vercel.json` files (CSP starts in `Content-Security-Policy-Report-Only` mode).
   - **Verified:** `test_security_headers_present` passes.

7. **[Medium] Unconditional `/docs` & Raw Exception Leakage (`backend/app/main.py`, `backend/app/api/endpoints/vision.py`)**
   - **Risk:** OpenAPI/Swagger UI was enabled in production and `vision.py` returned raw `str(exc)` on 422 errors.
   - **Fix:** Disabled docs when `ENVIRONMENT=production` (unless `ENABLE_DOCS=true`) and replaced `str(exc)` with a generic error message while logging server-side.
   - **Verified:** `test_vision_sanitizes_filename_and_hides_internal_errors` passes.

8. **[Low] Container & Env Hygiene (`Dockerfile`, `.dockerignore`, `.gitignore`, `.env.example`)**
   - **Risk:** Docker image ran as `root` and `.dockerignore` did not exclude `.env*`, `_import_orbitarium`, or `backend/tests`.
   - **Fix:** Added non-root `appuser` and `ENVIRONMENT=production` defaults in `Dockerfile`, updated `.dockerignore` and `.gitignore`, and created `.env.example`.

## Actions for You
1. **Production Environment Variables:** When deploying the backend to Render/Railway/Docker, set `CORS_ORIGINS` to your exact Vercel/production origin (e.g. `https://your-app.vercel.app`) and `TRUSTED_PROXY_IPS` if behind a reverse proxy so per-IP rate limiting uses the real client IP.
2. **CSP Enforcement:** Monitor browser console for any `Content-Security-Policy-Report-Only` violations during AR/3D/CV testing, then switch the header name to `Content-Security-Policy` in `backend/app/main.py` and add it to `vercel.json`.
3. **Python & Git History Scans (Optional):** Run `pip-audit -r backend/requirements.txt` and `gitleaks git --redact` locally where those tools are installed, and pin exact versions in `backend/requirements.txt`.
4. **Merge Branch:** Review `git diff main..security-audit-hardening` and merge `security-audit-hardening` into `main` when ready.

## Limits
- `pip-audit`, `gitleaks`, and `trufflehog` were not installed in the workspace environment, so Python package CVEs and full git-history blob scanning could not be executed automatically.
- Vercel hosting dashboard settings and live production headers were not probed remotely.
- This audit reduces risk; it does not guarantee the application cannot be compromised.
