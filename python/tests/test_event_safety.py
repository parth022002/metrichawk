import pytest
from pydantic import ValidationError

from metrichawk.events.schemas import EventEnvelope

BASE = {
    "event_id": "evt_123",
    "event_name": "sign_up_completed",
    "event_version": 1,
    "occurred_at": "2026-11-15T10:00:00Z",
    "anonymous_id": "anon_123",
    "event_properties": {"method": "email"},
    "context": {"platform": "web"},
    "consent": {"analytics": True},
}


def test_valid_event_is_accepted_by_schema():
    event = EventEnvelope.model_validate(BASE)
    assert event.event_name == "sign_up_completed"
    assert event.occurred_at.tzinfo is not None


def test_event_name_must_be_snake_case():
    payload = {**BASE, "event_name": "Sign Up Completed"}
    with pytest.raises(ValidationError):
        EventEnvelope.model_validate(payload)


def test_direct_identifier_property_is_rejected():
    payload = {**BASE, "event_properties": {"email": "person@example.com"}}
    with pytest.raises(ValidationError):
        EventEnvelope.model_validate(payload)


def test_raw_private_prompt_property_is_rejected():
    payload = {**BASE, "event_properties": {"prompt": "private text"}}
    with pytest.raises(ValidationError):
        EventEnvelope.model_validate(payload)


def test_naive_timestamp_is_rejected():
    payload = {**BASE, "occurred_at": "2026-11-15T10:00:00"}
    with pytest.raises(ValidationError):
        EventEnvelope.model_validate(payload)
