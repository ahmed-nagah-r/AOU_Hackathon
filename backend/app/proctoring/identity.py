"""Server-side face-match identity verification."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass
from typing import Protocol

from app.core.logging import get_logger
from app.proctoring.settings import ProctoringSettings, get_proctoring_settings

_logger = get_logger(__name__)


class IdentityUnavailableError(Exception):
    """Raised when face-match credentials are missing or the provider fails."""


@dataclass(frozen=True)
class FaceMatchResult:
    """Outcome of comparing a reference photo to a live capture."""

    score: float
    matched: bool


class FaceMatchProvider(Protocol):
    """Pluggable face comparison — swap for mocks in tests."""

    async def compare(self, reference_b64: str, live_b64: str) -> FaceMatchResult:
        """Compare two base64-encoded images and return match confidence."""
        ...


def _decode_image(b64_value: str) -> bytes:
    """Decode a base64 image string, tolerating a data-URL prefix."""
    payload = b64_value.strip()
    if "," in payload and payload.startswith("data:"):
        payload = payload.split(",", 1)[1]
    try:
        return base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("invalid base64 image payload") from exc


def get_face_match_provider() -> FaceMatchProvider:
    """Return the configured face-match provider (VLM or Hugging Face ArcFace)."""
    from app.proctoring.hf_face import HuggingFaceArcFaceMatchProvider
    from app.proctoring.vlm_face import VLMFaceMatchProvider

    settings = get_proctoring_settings()
    provider = settings.FACE_PROVIDER

    if provider == "huggingface":
        return HuggingFaceArcFaceMatchProvider(settings)
    if provider == "vlm":
        return VLMFaceMatchProvider(settings)

    # Prefer local ArcFace in auto mode so identity verify does not burn Groq
    # vision rate limits needed for the assessment itself.
    if settings.hf_face_configured:
        return HuggingFaceArcFaceMatchProvider(settings)
    if settings.vlm_configured:
        return VLMFaceMatchProvider(settings)
    return HuggingFaceArcFaceMatchProvider(settings)


__all__ = [
    "FaceMatchProvider",
    "FaceMatchResult",
    "IdentityUnavailableError",
    "_decode_image",
    "get_face_match_provider",
]
