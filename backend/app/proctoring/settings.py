"""Proctoring-specific environment configuration."""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

FaceProviderName = Literal["huggingface", "vlm", "auto"]


class ProctoringSettings(BaseSettings):
    """Face-match and proctoring thresholds.

    Attributes:
        FACE_PROVIDER: ``huggingface``, ``vlm`` (LiteLLM vision), or ``auto``
            (prefer VLM when LiteLLM is configured, else Hugging Face ArcFace).
        HF_TOKEN: Hugging Face token for gated model downloads (optional for public models).
        HF_FACE_MODEL_REPO: Hugging Face repo hosting the ArcFace ONNX weights.
        HF_FACE_MODEL_FILE: ONNX filename inside the repo.
        FACE_MATCH_THRESHOLD: Minimum cosine similarity (0–1) to treat two faces as a match.
        PROCTORING_HIGH_SEVERITY_THRESHOLD: Dev fallback when assessment config omits a threshold.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )

    FACE_PROVIDER: FaceProviderName = "auto"
    HF_TOKEN: SecretStr = SecretStr("")
    HF_FACE_MODEL_REPO: str = "onnx-community/arcface-onnx"
    HF_FACE_MODEL_FILE: str = "arcface.onnx"
    FACE_MATCH_THRESHOLD: float = 0.7
    PROCTORING_HIGH_SEVERITY_THRESHOLD: int = 3
    PROCTORING_CANDIDATE_ABSENCE_GRACE_SECONDS: float = 5.0
    # Reasoning VLMs spend tokens on chain-of-thought before emitting JSON.
    PROCTORING_VLM_MAX_TOKENS: int = 2048

    @property
    def hf_face_configured(self) -> bool:
        """Whether Hugging Face ArcFace verification can run."""
        return bool(self.HF_FACE_MODEL_REPO.strip()) and bool(
            self.HF_FACE_MODEL_FILE.strip()
        )

    @property
    def vlm_configured(self) -> bool:
        """Whether LiteLLM vision can run for identity and camera proctoring."""
        from app.config import get_settings

        settings = get_settings()
        return bool(settings.LITELLM_API_KEY.get_secret_value().strip())


@lru_cache
def get_proctoring_settings() -> ProctoringSettings:
    """Return cached proctoring settings."""
    return ProctoringSettings()
