import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from jsonschema import ValidationError as JsonSchemaValidationError
from jsonschema import validate as validate_json_schema
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from metrichawk.core.config import get_settings
from metrichawk.db.models import EventQualityIssue, EventSchema, IngestionKey, Job, RawEvent
from metrichawk.db.session import get_db
from metrichawk.events.schemas import EventBatch, EventResult, IngestionResponse
from metrichawk.ingestion.keys import verify_ingestion_key, verify_ingestion_signature
from metrichawk.ingestion.ratelimit import SlidingWindowRateLimiter, check_upstash_rate_limit
from metrichawk.quality.hawktrace import classify_event_timeliness, scan_payload_pii_values

router = APIRouter(prefix="/api/v1/ingest", tags=["ingestion"])
_rate_limiter = SlidingWindowRateLimiter(max_requests=120, window_seconds=60)


def _safe_issue(
    db: Session,
    scope: IngestionKey,
    event_id: str,
    event_name: str,
    code: str,
    *,
    severity: str | None = None,
    safe_details: dict | None = None,
) -> None:
    resolved_severity = severity or (
        "critical"
        if code == "PRIVACY_POLICY_QUARANTINED"
        else "warning"
        if code in {"UNKNOWN_OR_UNAPPROVED_SCHEMA", "SCHEMA_VALIDATION_FAILED", "LATE_ARRIVAL"}
        else "error"
    )
    db.add(
        EventQualityIssue(
            id=str(uuid.uuid4()),
            workspace_id=scope.workspace_id,
            product_id=scope.product_id,
            environment_id=scope.environment_id,
            event_id=event_id,
            event_name=event_name,
            code=code,
            severity=resolved_severity,
            safe_details=safe_details or {},
        )
    )


@router.post("/events", response_model=IngestionResponse)
async def ingest_events(
    batch: EventBatch,
    request: Request,
    authorization: str | None = Header(default=None),
    x_metrichawk_signature: str | None = Header(default=None, alias="X-MetricHawk-Signature"),
    x_metrichawk_timestamp: str | None = Header(default=None, alias="X-MetricHawk-Timestamp"),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    raw_body = await request.body()
    if len(raw_body) > settings.max_ingest_body_bytes:
        raise HTTPException(status_code=413, detail={"code": "PAYLOAD_TOO_LARGE"})
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > settings.max_ingest_body_bytes:
        raise HTTPException(status_code=413, detail={"code": "PAYLOAD_TOO_LARGE"})
    if len(batch.events) > settings.max_ingest_batch_size:
        raise HTTPException(status_code=413, detail={"code": "BATCH_TOO_LARGE"})
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail={"code": "INVALID_INGESTION_KEY"})

    raw_key = authorization.split(" ", 1)[1].strip()
    key_prefix = raw_key.rsplit(".", 1)[0] if "." in raw_key else ""
    key_record = db.scalar(select(IngestionKey).where(IngestionKey.key_prefix == key_prefix))
    if (
        not key_record
        or key_record.status != "active"
        or not verify_ingestion_key(raw_key, key_record.key_hash)
    ):
        raise HTTPException(status_code=401, detail={"code": "INVALID_INGESTION_KEY"})

    if x_metrichawk_signature is not None or x_metrichawk_timestamp is not None:
        sig_ok, sig_err = verify_ingestion_signature(
            raw_token=raw_key,
            signature_header=x_metrichawk_signature,
            timestamp_header=x_metrichawk_timestamp,
            body_bytes=raw_body,
        )
        if not sig_ok:
            raise HTTPException(status_code=401, detail={"code": sig_err or "INVALID_REQUEST_SIGNATURE"})

    if settings.upstash_redis_rest_url and settings.upstash_redis_rest_token:
        allowed, retry_after = check_upstash_rate_limit(
            rest_url=settings.upstash_redis_rest_url,
            rest_token=settings.upstash_redis_rest_token,
            key=key_record.id,
            max_requests=settings.ingest_rate_limit_per_minute,
            window_seconds=60,
        )
    else:
        _rate_limiter.max_requests = settings.ingest_rate_limit_per_minute
        allowed, retry_after = _rate_limiter.check(key_record.id)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail={"code": "RATE_LIMITED"},
            headers={"Retry-After": str(retry_after)},
        )

    accepted = duplicates = rejected = 0
    results: list[EventResult] = []
    accepted_event_ids: list[str] = []

    for event in batch.events:
        existing = db.scalar(
            select(RawEvent.id).where(
                RawEvent.environment_id == key_record.environment_id,
                RawEvent.event_id == event.event_id,
            )
        )
        if existing:
            duplicates += 1
            results.append(EventResult(event_id=event.event_id, status="duplicate", code="DUPLICATE_EVENT"))
            _safe_issue(db, key_record, event.event_id, event.event_name, "DUPLICATE_EVENT", severity="low")
            db.commit()
            continue

        # HawkTrace value-level PII / secret quarantine check (never echoes sensitive values)
        pii_findings = scan_payload_pii_values(event.event_properties)
        if pii_findings:
            rejected += 1
            code = "PRIVACY_POLICY_QUARANTINED"
            _safe_issue(
                db,
                key_record,
                event.event_id,
                event.event_name,
                code,
                severity="critical",
                safe_details={
                    "rules": [f.rule for f in pii_findings],
                    "paths": [f.property_path for f in pii_findings],
                },
            )
            results.append(EventResult(event_id=event.event_id, status="rejected", code=code))
            db.commit()
            continue

        schema = db.scalar(
            select(EventSchema).where(
                EventSchema.environment_id == key_record.environment_id,
                EventSchema.event_name == event.event_name,
                EventSchema.version == event.event_version,
                EventSchema.status == "approved",
            )
        )
        if not schema:
            rejected += 1
            code = "UNKNOWN_OR_UNAPPROVED_SCHEMA"
            _safe_issue(db, key_record, event.event_id, event.event_name, code)
            results.append(EventResult(event_id=event.event_id, status="rejected", code=code))
            db.commit()
            continue

        try:
            validate_json_schema(instance=event.event_properties, schema=schema.schema_json)
        except JsonSchemaValidationError as exc:
            rejected += 1
            code = "MISSING_REQUIRED_PROPERTY" if exc.validator == "required" else "SCHEMA_VALIDATION_FAILED"
            _safe_issue(
                db,
                key_record,
                event.event_id,
                event.event_name,
                code,
                severity="high",
                safe_details={"validator": str(exc.validator)},
            )
            results.append(EventResult(event_id=event.event_id, status="rejected", code=code))
            db.commit()
            continue

        now_utc = datetime.now(UTC)
        timeliness = classify_event_timeliness(
            event.occurred_at,
            now_utc,
            late_grace_hours=settings.late_grace_hours,
        )
        if timeliness["is_future_skewed"]:
            rejected += 1
            code = "CLOCK_SKEW_FUTURE"
            _safe_issue(
                db,
                key_record,
                event.event_id,
                event.event_name,
                code,
                severity="warning",
                safe_details={"lag_seconds": timeliness["lag_seconds"]},
            )
            results.append(EventResult(event_id=event.event_id, status="rejected", code=code))
            db.commit()
            continue

        try:
            raw = RawEvent(
                id=str(uuid.uuid4()),
                workspace_id=key_record.workspace_id,
                product_id=key_record.product_id,
                environment_id=key_record.environment_id,
                event_id=event.event_id,
                event_name=event.event_name,
                event_version=event.event_version,
                occurred_at=event.occurred_at,
                received_at=now_utc,
                anonymous_id=event.anonymous_id,
                user_id=event.user_id,
                session_id=event.session_id,
                event_properties=event.event_properties,
                context=event.context,
                consent=event.consent,
                source=key_record.source,
            )
            db.add(raw)
            if timeliness["is_late"]:
                _safe_issue(
                    db,
                    key_record,
                    event.event_id,
                    event.event_name,
                    "LATE_ARRIVAL",
                    severity="medium",
                    safe_details={"lag_seconds": timeliness["lag_seconds"]},
                )
            db.flush()
            accepted_event_ids.append(raw.id)
            db.commit()
            accepted += 1
            results.append(EventResult(event_id=event.event_id, status="accepted"))
        except IntegrityError:
            db.rollback()
            duplicates += 1
            results.append(EventResult(event_id=event.event_id, status="duplicate", code="DUPLICATE_EVENT"))

    if accepted_event_ids:
        db.add(
            Job(
                id=str(uuid.uuid4()),
                workspace_id=key_record.workspace_id,
                product_id=key_record.product_id,
                environment_id=key_record.environment_id,
                job_type="events.refresh_quality_summary",
                payload={"accepted_count": accepted, "event_record_ids": accepted_event_ids},
                status="pending",
            )
        )
        db.commit()

    return IngestionResponse(accepted=accepted, duplicates=duplicates, rejected=rejected, results=results)
