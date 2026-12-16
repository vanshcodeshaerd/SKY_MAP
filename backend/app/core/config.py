"""Application metadata, environment configuration, and security settings."""

import os
from typing import List, Optional


def _parse_csv_env(name: str, default: List[str]) -> List[str]:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    return [item.strip() for item in raw.split(",") if item.strip()]


def _parse_bool_env(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    project_name: str = "SkyGazer AR"
    version: str = "1.0.0"
    ephemeris_engine: str = "Skyfield (NASA JPL DE421)"

    environment: str = os.getenv("ENVIRONMENT", "development").strip().lower()
    enable_docs: bool = _parse_bool_env(
        "ENABLE_DOCS", environment != "production"
    )

    cors_origins: List[str] = _parse_csv_env(
        "CORS_ORIGINS",
        [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
        ],
    )
    cors_allow_lan_regex: bool = _parse_bool_env(
        "CORS_ALLOW_LAN_REGEX", environment == "development"
    )
    cors_origin_regex: Optional[str] = os.getenv("CORS_ORIGIN_REGEX") or None

    rate_limit_enabled: bool = _parse_bool_env("RATE_LIMIT_ENABLED", True)
    rate_limit_general_per_min: int = int(os.getenv("RATE_LIMIT_GENERAL_PER_MIN", "120"))
    rate_limit_vision_per_min: int = int(os.getenv("RATE_LIMIT_VISION_PER_MIN", "20"))
    rate_limit_path_per_min: int = int(os.getenv("RATE_LIMIT_PATH_PER_MIN", "30"))
    trusted_proxy_ips: frozenset[str] = frozenset(
        _parse_csv_env("TRUSTED_PROXY_IPS", [])
    )

    max_upload_bytes: int = 10 * 1024 * 1024
    max_image_dimension: int = 8192
    max_image_pixels: int = 25_000_000
    allowed_image_types: frozenset[str] = frozenset(
        {"image/jpeg", "image/jpg", "image/png"}
    )
    refraction_pressure_mbar: float = 1013.25
    refraction_temperature_c: float = 15.0
    sunrise_altitude_deg: float = -0.8333


settings = Settings()
