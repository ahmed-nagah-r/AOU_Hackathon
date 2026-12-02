"""Production settings refuse demo credentials and accept a hardened config."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.config import Settings

_PROD_OK = {
    "DATABASE_URL": "postgresql+asyncpg://masaar:strong-db-pass@db:5432/masaar",
    "REDIS_URL": "redis://redis:6379/0",
    "LITELLM_API_KEY": "gsk_live_not_a_placeholder",
    "LANGFUSE_PUBLIC_KEY": "pk-lf-test",
    "LANGFUSE_SECRET_KEY": "sk-lf-test",
    "LANGFUSE_HOST": "https://cloud.langfuse.com",
    "SECRET_KEY": "a" * 32,
    "ENVIRONMENT": "production",
    "ADMIN_USERNAME": "admin",
    "ADMIN_PASSWORD": "correct-horse-battery",
    "CORS_ORIGINS": "https://assess.example.com",
    "CELERY_PIPELINES": True,
    "E2B_API_KEY": "e2b_live_key",
}


def test_production_rejects_weak_admin_password():
    with pytest.raises(ValidationError, match="ADMIN_PASSWORD"):
        Settings(**{**_PROD_OK, "ADMIN_PASSWORD": "admin"})


def test_production_rejects_wildcard_cors():
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        Settings(**{**_PROD_OK, "CORS_ORIGINS": "*"})


def test_production_rejects_disabled_celery():
    with pytest.raises(ValidationError, match="CELERY_PIPELINES"):
        Settings(**{**_PROD_OK, "CELERY_PIPELINES": False})


def test_production_rejects_missing_e2b():
    with pytest.raises(ValidationError, match="E2B_API_KEY"):
        Settings(**{**_PROD_OK, "E2B_API_KEY": ""})


def test_production_accepts_hardened_settings():
    settings = Settings(**_PROD_OK)
    assert settings.is_production
    assert settings.CELERY_PIPELINES is True
    assert settings.fallback_models_list == []


def test_fallback_models_list_parses_csv():
    settings = Settings(
        **{
            **_PROD_OK,
            "ENVIRONMENT": "development",
            "ADMIN_PASSWORD": "admin",
            "CELERY_PIPELINES": False,
            "E2B_API_KEY": "",
            "LITELLM_FALLBACK_MODELS": "groq/llama-3.3-70b-versatile, groq/llama-3.1-8b-instant",
        }
    )
    assert settings.fallback_models_list == [
        "groq/llama-3.3-70b-versatile",
        "groq/llama-3.1-8b-instant",
    ]


def test_development_allows_demo_admin():
    settings = Settings(
        DATABASE_URL="postgresql+asyncpg://postgres:password@db:5432/masaar",
        REDIS_URL="redis://redis:6379/0",
        LITELLM_API_KEY="dev",
        LANGFUSE_PUBLIC_KEY="pk",
        LANGFUSE_SECRET_KEY="sk",
        LANGFUSE_HOST="https://cloud.langfuse.com",
        SECRET_KEY="change-me-in-local-dev",
        ENVIRONMENT="development",
        ADMIN_PASSWORD="admin",
    )
    assert settings.is_development
