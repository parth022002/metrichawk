"""Test isolation fixtures preventing local .env secrets from hitting external networks."""

import os

import pytest

from metrichawk.core.config import get_settings

# Ensure collection-time imports (e.g. metrichawk.api.main) run offline with Sentry disabled.
os.environ.setdefault("ENVIRONMENT", "test")
os.environ["ENVIRONMENT"] = "test"
os.environ["DEMO_AUTH_ENABLED"] = "false"
os.environ["SENTRY_DSN"] = ""
get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _isolate_test_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "test")
    monkeypatch.setenv("DEMO_AUTH_ENABLED", "false")
    monkeypatch.setenv("EMBEDDED_WORKER_ENABLED", "false")
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "")
    monkeypatch.setenv("UPSTASH_REDIS_REST_URL", "")
    monkeypatch.setenv("UPSTASH_REDIS_REST_TOKEN", "")
    monkeypatch.setenv("AI_PROVIDER", "deterministic")
    monkeypatch.setenv("OPENROUTER_API_KEY", "")
    monkeypatch.setenv("GROQ_API_KEY", "")
    monkeypatch.setenv("SENTRY_DSN", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
