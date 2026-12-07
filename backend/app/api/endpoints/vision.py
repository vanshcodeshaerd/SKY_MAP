"""Computer Vision Lab image processing endpoint."""

import logging
import re
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status

from app.core.config import settings
from app.schemas.vision import ImageDimensions, VisionCandidate, VisionProcessResponse
from app.services.image_processor import process_solar_image

router = APIRouter(prefix="/vision", tags=["Computer Vision"])
logger = logging.getLogger("skygazer.vision")

_JPEG_MAGIC = b"\xff\xd8\xff"
_PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
_READ_CHUNK_BYTES = 64 * 1024


def _has_valid_image_magic(data: bytes) -> bool:
    return data.startswith(_JPEG_MAGIC) or data.startswith(_PNG_MAGIC)


def _sanitize_filename(raw_name: str | None) -> str:
    base = Path(raw_name or "unknown.jpg").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:255] or "unknown.jpg"


@router.post("/process", response_model=VisionProcessResponse)
async def process_image(
    file: UploadFile = File(..., description="Uploaded sky image (JPEG or PNG)"),
    threshold: int = Query(
        240,
        ge=50,
        le=255,
        description="Grayscale brightness threshold (50-255)",
    ),
) -> VisionProcessResponse:
    """Analyze sky image with OpenCV to extract brightest connected solar centroids."""
    if file.content_type not in settings.allowed_image_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image type. Allowed types: JPEG, PNG.",
        )

    chunks: list[bytes] = []
    total_bytes = 0
    while True:
        chunk = await file.read(_READ_CHUNK_BYTES)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Image file exceeds maximum limit of {settings.max_upload_bytes // (1024 * 1024)}MB",
            )
        chunks.append(chunk)

    image_bytes = b"".join(chunks)
    if not image_bytes or not _has_valid_image_magic(image_bytes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image file signature. Expected JPEG or PNG.",
        )

    try:
        processed = process_solar_image(image_bytes, threshold_val=threshold)
    except ValueError as exc:
        logger.warning("Rejected image upload (%s): %s", _sanitize_filename(file.filename), exc)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid or unsupported image dimensions/encoding.",
        )
    except Exception:
        logger.exception("Unexpected error processing uploaded image")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Failed to process image buffer.",
        )

    return VisionProcessResponse(
        filename=_sanitize_filename(file.filename),
        dimensions=ImageDimensions(**processed["dimensions"]),
        processing_time_ms=processed["processing_time_ms"],
        candidates_count=processed["candidates_count"],
        primary_candidate=(
            VisionCandidate(**processed["primary_candidate"])
            if processed["primary_candidate"]
            else None
        ),
        all_candidates=[
            VisionCandidate(**c) for c in processed["all_candidates"]
        ],
    )
