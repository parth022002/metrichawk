import re
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

EVENT_NAME_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$")
FORBIDDEN_PROPERTY_NAMES = {
    "password", "token", "authorization", "email", "phone", "mobile", "name",
    "full_name", "address", "document_text", "prompt", "message_body",
    "content", "clipboard", "secret", "api_key", "access_token",
}


def inspect_safe_properties(value: Any, prefix: str = "") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            normalized = str(key).strip().lower()
            if normalized in FORBIDDEN_PROPERTY_NAMES:
                raise ValueError(f"Property '{prefix + str(key)}' is not allowed in analytics payloads")
            inspect_safe_properties(child, f"{prefix}{key}.")
    elif isinstance(value, list):
        for child in value:
            inspect_safe_properties(child, prefix)


class EventEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(min_length=1, max_length=120)
    event_name: str = Field(min_length=3, max_length=120)
    event_version: int = Field(ge=1)
    occurred_at: datetime
    anonymous_id: str | None = Field(default=None, max_length=120)
    user_id: str | None = Field(default=None, max_length=120, description="Pseudonymous host user identifier")
    session_id: str | None = Field(default=None, max_length=120)
    event_properties: dict[str, Any] = Field(default_factory=dict)
    context: dict[str, Any] = Field(default_factory=dict)
    consent: dict[str, Any] = Field(default_factory=dict)

    @field_validator("event_name")
    @classmethod
    def valid_event_name(cls, value: str) -> str:
        if not EVENT_NAME_PATTERN.match(value):
            raise ValueError("event_name must be approved snake_case")
        return value

    @field_validator("occurred_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("occurred_at must include a timezone")
        return value.astimezone(UTC)

    @model_validator(mode="after")
    def safe_content(self):
        inspect_safe_properties(self.event_properties)
        inspect_safe_properties(self.context)
        return self


class EventBatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    events: list[EventEnvelope] = Field(min_length=1)


class EventResult(BaseModel):
    event_id: str
    status: str
    code: str | None = None


class IngestionResponse(BaseModel):
    accepted: int
    duplicates: int
    rejected: int
    results: list[EventResult]
