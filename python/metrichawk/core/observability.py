"""Sentry initialization for MetricHawk FastAPI & Worker with strict PII scrubbing."""

from __future__ import annotations

import os
from typing import Any

import sentry_sdk

from metrichawk.core.config import get_settings

_SENSITIVE_HEADERS = {"authorization", "cookie", "set-cookie", "x-api-key", "x-metrichawk-signature"}


def resolve_sentry_release() -> str:
    settings = get_settings()
    return (
        settings.sentry_release
        or os.getenv("RENDER_GIT_COMMIT")
        or os.getenv("GITHUB_SHA")
        or "metrichawk-api@0.2.0"
    )


def _scrub_sentry_event(event: dict[str, Any], _hint: dict[str, Any]) -> dict[str, Any] | None:
    """Strip headers, cookies, and raw request payloads before leaving MetricHawk."""
    req = event.get("request")
    if isinstance(req, dict):
        req.pop("cookies", None)
        req.pop("data", None)
        headers = req.get("headers")
        if isinstance(headers, dict):
            for key in list(headers.keys()):
                if key.lower() in _SENSITIVE_HEADERS:
                    headers[key] = "[Filtered]"
    event.pop("user", None)
    return event


def _scrub_sentry_log(log: dict[str, Any], _hint: dict[str, Any]) -> dict[str, Any] | None:
    attrs = log.get("attributes")
    if isinstance(attrs, dict):
        for key in list(attrs.keys()):
            if any(tok in key.lower() for tok in ("token", "secret", "password", "email", "key", "auth")):
                attrs[key] = "[Filtered]"
    return log


def init_sentry() -> bool:
    """Initialize Sentry SDK when SENTRY_DSN is set outside test runs. Returns True if enabled."""
    settings = get_settings()
    if settings.environment in {"test", "testing"} or not settings.sentry_dsn:
        return False

    rate = 1.0 if settings.environment == "development" else 0.2
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.environment,
        release=resolve_sentry_release(),
        auto_session_tracking=True,
        data_collection={"user_info": False},
        traces_sample_rate=rate,
        before_send=_scrub_sentry_event,
        before_send_log=_scrub_sentry_log,
    )
    sentry_sdk.set_tag("service", "metrichawk-api")
    return True


def get_observability_status() -> dict[str, Any]:
    """Return safe, secret-free observability status for health verification."""
    settings = get_settings()
    return {
        "service": "metrichawk-api",
        "environment": settings.environment,
        "release": resolve_sentry_release(),
        "sentry_enabled": bool(settings.sentry_dsn) and settings.environment not in {"test", "testing"},
        "otlp_configured": bool(settings.otel_exporter_otlp_endpoint),
        "embedded_worker_enabled": settings.embedded_worker_enabled,
        "pii_scrubbing": "strict_enabled",
    }


def emit_observability_check(*, actor_role: str) -> str | None:
    """Emit a safe, non-PII verification telemetry signal to Sentry if active."""
    if not get_observability_status()["sentry_enabled"]:
        return None
    sentry_sdk.logger.info("MetricHawk observability verification check", attributes={"actor_role": actor_role})
    sentry_sdk.metrics.count("metrichawk.observability.verify", 1)
    return sentry_sdk.capture_message(
        f"MetricHawk observability verification ({get_settings().environment})",
        level="info",
    )
