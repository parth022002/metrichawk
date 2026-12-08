from functools import lru_cache

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env",), env_file_encoding="utf-8", extra="ignore")

    app_name: str = "MetricHawk API"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://metrichawk:local_only_change_me@localhost:5432/metrichawk"
    database_url_unpooled: str | None = Field(default=None, repr=False)
    ingestion_key_pepper: str = Field(default="", repr=False)
    experiment_assignment_salt: str = Field(default="local-dev-assignment-salt-change-me", repr=False)
    late_grace_hours: int = 24
    demo_auth_enabled: bool = False
    require_mfa_for_privileged: bool = False
    demo_workspace_id: str = "11111111-1111-4111-8111-111111111111"
    demo_user_id: str = "local-developer"
    oidc_issuer: str | None = None
    oidc_audience: str | None = None
    oidc_jwks_url: str | None = None
    cors_origins: str = "http://localhost:3000"
    cors_origin_regex: str | None = r"^https://metrichawk(?:-[a-z0-9-]+)*\.vercel\.app$"
    api_docs_enabled: bool = True
    embedded_worker_enabled: bool = False
    max_ingest_batch_size: int = 100
    max_ingest_body_bytes: int = 262_144  # 256 KB request ceiling
    max_event_bytes: int = 16_384  # 16 KB per-event ceiling
    ingest_rate_limit_per_minute: int = 120
    upstash_redis_rest_url: str | None = None
    upstash_redis_rest_token: str | None = Field(default=None, repr=False)
    ai_provider: str = "deterministic"  # deterministic | openrouter | groq
    openrouter_api_key: str | None = Field(default=None, repr=False)
    openrouter_model: str = "openai/gpt-4o-mini"
    groq_api_key: str | None = Field(default=None, repr=False)
    groq_model: str = "openai/gpt-oss-120b"
    ai_timeout_seconds: float = 12.0
    sentry_dsn: str | None = Field(default=None, repr=False)
    sentry_release: str | None = None
    otel_exporter_otlp_endpoint: str | None = None

    @field_validator("environment")
    @classmethod
    def normalize_environment(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("database_url", "database_url_unpooled")
    @classmethod
    def normalize_postgres_scheme(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            return None
        if trimmed.startswith("postgres://"):
            return "postgresql+psycopg://" + trimmed[len("postgres://") :]
        if trimmed.startswith("postgresql://"):
            return "postgresql+psycopg://" + trimmed[len("postgresql://") :]
        return trimmed

    @model_validator(mode="after")
    def validate_security_settings(self):
        if self.demo_auth_enabled and self.environment != "development":
            raise ValueError("DEMO_AUTH_ENABLED may only be true in development")
        if self.max_ingest_batch_size < 1:
            raise ValueError("MAX_INGEST_BATCH_SIZE must be positive")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
