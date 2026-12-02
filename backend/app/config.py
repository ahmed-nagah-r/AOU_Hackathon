"""Application configuration — the single typed source of truth for env config.

Every environment variable consumed anywhere in the Masaar backend is declared,
typed, and validated here. No other module reads ``os.environ`` directly; they
all call :func:`get_settings` instead. Secrets are wrapped in
:class:`pydantic.SecretStr` so they never leak into logs, tracebacks, or
``repr`` output.

This module follows the reference template's ``config.py`` pattern: a
Pydantic v2 ``BaseSettings`` class loaded from ``.env``, exposed through a
cached singleton, with ``is_development`` / ``is_production`` helpers that other
kernel modules branch on (logging renderer, checkpointer fallback, etc.).
"""

from functools import lru_cache
from typing import Final

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

#: Recognised deployment environments.
_ALLOWED_ENVIRONMENTS: Final[frozenset[str]] = frozenset(
    {"development", "staging", "production"}
)

#: Required SQLAlchemy async URL scheme for the primary database.
_REQUIRED_DB_PREFIX: Final[str] = "postgresql+asyncpg://"

_MIN_SECRET_KEY_LENGTH: Final[int] = 32
_MIN_ADMIN_PASSWORD_LENGTH: Final[int] = 12
_WEAK_PASSWORDS: Final[frozenset[str]] = frozenset(
    {"admin", "password", "changeme", "change-me", "123456", "12345678", "masaar"}
)


def _looks_like_placeholder(value: str) -> bool:
    lowered = value.lower()
    return any(marker in lowered for marker in ("change-me", "changeme", "not-for-production"))


class Settings(BaseSettings):
    """Strongly typed, validated application settings.

    Settings are loaded from the process environment and, as a fallback, from a
    ``.env`` file in the working directory. Field names are matched
    case-insensitively. Unknown environment variables are ignored rather than
    rejected.

    Attributes:
        DATABASE_URL: Async SQLAlchemy connection URL. Must use the
            ``postgresql+asyncpg://`` scheme.
        REDIS_URL: Redis connection URL used by the Celery broker/result
            backend and other transient state.
        LITELLM_API_KEY: API key forwarded to LiteLLM for LLM calls.
        LITELLM_BASE_URL: Optional base URL for a LiteLLM proxy/gateway. Empty
            string means use the provider's default endpoint.
        LITELLM_MODEL: Default model identifier used when a caller does not
            specify one explicitly.
        LITELLM_VISION_MODEL: Optional vision/VLM model for diagram grading and
            identity/proctoring. When empty, ``LITELLM_MODEL`` is used.
        TRANSCRIPTION_MODEL: LiteLLM model identifier used for speech-to-text
            transcription (e.g. ``"groq/whisper-large-v3"``).
        QDRANT_URL: Base URL of the Qdrant vector database.
        QDRANT_API_KEY: API key for Qdrant (may be empty for local instances).
        QDRANT_COLLECTION: Name of the Qdrant collection that stores platform
            memory-card vectors.
        EMBEDDING_MODEL: SentenceTransformers model id used to embed memory-card
            evidence summaries before upserting them to Qdrant.
        LANGFUSE_PUBLIC_KEY: Langfuse public key for observability tracing.
        LANGFUSE_SECRET_KEY: Langfuse secret key for observability tracing.
        LANGFUSE_HOST: Base URL of the Langfuse server.
        SECRET_KEY: Symmetric key used to sign and verify admin JWT tokens.
        ACCESS_TOKEN_EXPIRE_MINUTES: Admin JWT lifetime in minutes.
        ENVIRONMENT: Deployment environment; one of ``development``,
            ``staging``, or ``production``.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Database / cache ──────────────────────────────────────────────────────
    DATABASE_URL: str
    REDIS_URL: str

    # ── LLM gateway ───────────────────────────────────────────────────────────
    LITELLM_API_KEY: SecretStr
    LITELLM_BASE_URL: str = ""
    LITELLM_MODEL: str = "groq/openai/gpt-oss-120b"
    LITELLM_VISION_MODEL: str = "groq/qwen/qwen3.8-27b"
    #: Comma-separated models tried in order when the primary model is rate
    #: limited or unavailable (same API key/base URL).
    LITELLM_FALLBACK_MODELS: str = ""

    # ── Speech-to-text ────────────────────────────────────────────────────────
    TRANSCRIPTION_MODEL: str = "groq/whisper-large-v3"

    # ── Vector database ───────────────────────────────────────────────────────
    QDRANT_URL: str = ""
    QDRANT_API_KEY: str = ""
    QDRANT_COLLECTION: str = "platform_memory"
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"

    # ── Observability ─────────────────────────────────────────────────────────
    LANGFUSE_PUBLIC_KEY: SecretStr
    LANGFUSE_SECRET_KEY: SecretStr
    LANGFUSE_HOST: str

    # ── Security / runtime ────────────────────────────────────────────────────
    SECRET_KEY: SecretStr
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: SecretStr = SecretStr("admin")
    ENVIRONMENT: str = "development"

    # ── Email (Resend) ────────────────────────────────────────────────────────
    RESEND_API_KEY: SecretStr = SecretStr("")
    RESEND_FROM: str = "Masaar <reports@sprints.ai>"
    ADMIN_REPORT_EMAIL: str = ""

    # ── HTTP ──────────────────────────────────────────────────────────────────
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001"
    #: Public URL learners and admins open (used for links in emails).
    PUBLIC_BASE_URL: str = "http://localhost"

    # ── Data retention ────────────────────────────────────────────────────────
    #: Days after completion before CVs, transcripts, emails and names are
    #: erased. ID-card images and face captures are erased at completion.
    PII_RETENTION_DAYS: int = 30
    PII_SWEEP_INTERVAL_HOURS: int = 6

    # ── Workers ───────────────────────────────────────────────────────────────
    CELERY_PIPELINES: bool = False
    MCQ_ASYNC_PIPELINE: bool = True
    DIAGRAM_ASYNC_PIPELINE: bool = True
    CODE_ASYNC_GRADING: bool = True
    MCQ_GENERATION_TIMEOUT_SECONDS: int = 120
    DIAGRAM_GENERATION_TIMEOUT_SECONDS: int = 120

    # ── Code sandbox ──────────────────────────────────────────────────────────
    E2B_API_KEY: SecretStr = SecretStr("")

    @field_validator("DATABASE_URL")
    @classmethod
    def _validate_database_url(cls, value: str) -> str:
        """Ensure the database URL targets the async ``asyncpg`` driver.

        Args:
            value: The raw ``DATABASE_URL`` value.

        Returns:
            The validated, unmodified database URL.

        Raises:
            ValueError: If the URL does not start with
                ``postgresql+asyncpg://``.
        """
        if not value.startswith(_REQUIRED_DB_PREFIX):
            raise ValueError(
                f"DATABASE_URL must start with {_REQUIRED_DB_PREFIX!r} "
                "so SQLAlchemy uses the asyncpg async driver."
            )
        return value

    @field_validator("ENVIRONMENT")
    @classmethod
    def _validate_environment(cls, value: str) -> str:
        """Ensure ``ENVIRONMENT`` is one of the recognised deployment targets.

        Args:
            value: The raw ``ENVIRONMENT`` value.

        Returns:
            The validated, unmodified environment name.

        Raises:
            ValueError: If the value is not one of ``development``, ``staging``,
                or ``production``.
        """
        if value not in _ALLOWED_ENVIRONMENTS:
            allowed = ", ".join(sorted(_ALLOWED_ENVIRONMENTS))
            raise ValueError(f"ENVIRONMENT must be one of: {allowed}.")
        return value

    @model_validator(mode="after")
    def _validate_production(self) -> "Settings":
        """Refuse to boot production with demo credentials or unsafe settings."""
        if not self.is_production:
            return self

        problems: list[str] = []
        if not self.E2B_API_KEY.get_secret_value().strip():
            problems.append("E2B_API_KEY must be set (code runs in the E2B sandbox).")
        if not self.LITELLM_API_KEY.get_secret_value().strip():
            problems.append("LITELLM_API_KEY must be set.")

        secret_key = self.SECRET_KEY.get_secret_value()
        if len(secret_key) < _MIN_SECRET_KEY_LENGTH or _looks_like_placeholder(secret_key):
            problems.append(
                f"SECRET_KEY must be a random value of at least {_MIN_SECRET_KEY_LENGTH} "
                "characters (e.g. `openssl rand -hex 32`)."
            )

        admin_password = self.ADMIN_PASSWORD.get_secret_value()
        if (
            len(admin_password) < _MIN_ADMIN_PASSWORD_LENGTH
            or admin_password.lower() in _WEAK_PASSWORDS
            or admin_password.lower() == self.ADMIN_USERNAME.lower()
        ):
            problems.append(
                f"ADMIN_PASSWORD must be at least {_MIN_ADMIN_PASSWORD_LENGTH} characters "
                "and not a default/guessable value."
            )

        if ":password@" in self.DATABASE_URL or ":postgres@" in self.DATABASE_URL:
            problems.append("DATABASE_URL uses a default database password.")

        origins = self.cors_origins_list
        if not origins or "*" in origins:
            problems.append("CORS_ORIGINS must list explicit origins (no '*').")

        if not self.CELERY_PIPELINES:
            problems.append(
                "CELERY_PIPELINES must be true so grading/report/email jobs survive restarts."
            )

        if problems:
            raise ValueError(
                "Unsafe production configuration:\n- " + "\n- ".join(problems)
            )
        return self

    @property
    def is_development(self) -> bool:
        """Whether the app is running in the development environment.

        Returns:
            ``True`` if ``ENVIRONMENT`` is ``development``, otherwise ``False``.
        """
        return self.ENVIRONMENT == "development"

    @property
    def is_production(self) -> bool:
        """Whether the app is running in the production environment.

        Returns:
            ``True`` if ``ENVIRONMENT`` is ``production``, otherwise ``False``.
        """
        return self.ENVIRONMENT == "production"

    @property
    def cors_origins_list(self) -> list[str]:
        """Parsed CORS allow-list from comma-separated ``CORS_ORIGINS``."""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def fallback_models_list(self) -> list[str]:
        """Parsed LLM fallback models from ``LITELLM_FALLBACK_MODELS``."""
        return [
            model.strip()
            for model in self.LITELLM_FALLBACK_MODELS.split(",")
            if model.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide :class:`Settings` singleton.

    The result is cached so the environment is read and validated exactly once
    per process. Import-time and request-time callers share the same instance.

    Returns:
        The cached, validated application settings.
    """
    return Settings()


__all__ = ["Settings", "get_settings"]
