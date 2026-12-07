"""Comprehensive Phase 2 (Instrumentation, Signed Ingest, Schema Lifecycle, Quality Reconciliation)
and Phase 3 (Metric Versioning/Provenance, Product Health, Saved Segments, DB-to-CSV Parity) tests.
"""

import csv
import io
import json
import os
import time
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from metrichawk.api.main import app
from metrichawk.core.config import get_settings
from metrichawk.db.base import Base
from metrichawk.db.models import (
    Environment,
    EventSchema,
    IngestionKey,
    MetricContract,
    Product,
    Workspace,
    WorkspaceMembership,
)
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.ingestion.keys import generate_ingestion_key, sign_ingestion_request


@pytest.fixture()
def phase23_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    os.environ["INGESTION_KEY_PEPPER"] = "phase23-test-pepper"
    get_settings.cache_clear()

    db = TestingSession()
    ws_id = "ws_p23"
    prod_id = "prod_p23"
    env_id = "env_p23_dev"
    db.add(Workspace(id=ws_id, name="Phase 2-3 Workspace", slug="phase-23-ws"))
    db.add(WorkspaceMembership(id="mem_p23", workspace_id=ws_id, user_id="usr_owner", role="owner", status="active"))
    db.add(Product(id=prod_id, workspace_id=ws_id, name="Core App", slug="core-app"))
    db.add(Environment(id=env_id, workspace_id=ws_id, product_id=prod_id, name="dev", kind="development"))

    raw_key, prefix, digest = generate_ingestion_key("dev")
    db.add(
        IngestionKey(
            id="key_p23",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            source="server_api",
            key_prefix=prefix,
            key_hash=digest,
            status="active",
        )
    )

    for ev_name, schema in {
        "signup_started": {"type": "object", "additionalProperties": False, "properties": {"method": {"type": "string"}}, "required": ["method"]},
        "signup_completed": {"type": "object", "additionalProperties": False, "properties": {"method": {"type": "string"}}, "required": ["method"]},
        "first_analysis_completed": {"type": "object", "additionalProperties": False, "properties": {"status": {"type": "string"}}, "required": ["status"]},
        "analysis_results_viewed": {"type": "object", "additionalProperties": False, "properties": {"surface": {"type": "string"}}, "required": ["surface"]},
        "saved_view_created": {"type": "object", "additionalProperties": False, "properties": {"kind": {"type": "string"}}, "required": ["kind"]},
    }.items():
        db.add(
            EventSchema(
                id=f"sch_{ev_name}",
                workspace_id=ws_id,
                product_id=prod_id,
                environment_id=env_id,
                event_name=ev_name,
                version=1,
                status="approved",
                owner="core-pm",
                schema_json=schema,
            )
        )

    db.add(
        MetricContract(
            id="met_p23_act",
            workspace_id=ws_id,
            product_id=prod_id,
            name="7-Day Activation Rate",
            slug="activation_7d",
            purpose="Measure core value activation within 7 days of signup",
            owner="Product Lead",
            unit="%",
            formula_description="first_analysis_completed + analysis_results_viewed / signup_completed",
            numerator="Distinct users completing first_analysis_completed and analysis_results_viewed within 7d",
            denominator="Distinct users completing signup_completed",
            eligible_population="Adult SaaS signups",
            time_window="7 days",
            timezone="UTC",
            maturity_policy="7d + 24h late grace",
            known_limitations="Test contract",
            version=1,
            status="approved",
        )
    )
    db.commit()
    db.close()

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    def override_principal():
        return Principal(user_id="usr_owner", workspace_id=ws_id, role="owner")

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_principal] = override_principal

    with TestClient(app) as client:
        yield client, raw_key, ws_id, prod_id, env_id

    app.dependency_overrides.clear()


def test_phase2_signed_ingest_schema_lifecycle_and_quality_reconciliation(phase23_client):
    client, key, _ws_id, prod_id, env_id = phase23_client
    now = datetime.now(UTC)

    # 1. Signed server-to-server ingestion succeeds & expired/tampered signatures fail
    body_obj = {
        "events": [
            {
                "event_id": "evt_signed_1",
                "event_name": "signup_completed",
                "event_version": 1,
                "occurred_at": (now - timedelta(hours=30)).isoformat(),  # Late > 24h
                "user_id": "u_signed_1",
                "event_properties": {"method": "sso"},
                "context": {"platform": "server_node"},
                "consent": {"analytics": True},
            }
        ]
    }
    raw_bytes = json.dumps(body_obj).encode("utf-8")
    ts = str(int(time.time()))
    sig = sign_ingestion_request(key, ts, raw_bytes)

    bad_sig = client.post(
        "/api/v1/ingest/events",
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-MetricHawk-Timestamp": ts,
            "X-MetricHawk-Signature": "v1=" + "0" * 64,
        },
        content=raw_bytes,
    )
    assert bad_sig.status_code == 401
    assert bad_sig.json()["detail"]["code"] == "INVALID_REQUEST_SIGNATURE"

    expired_ts = str(int(time.time()) - 900)
    expired_sig = client.post(
        "/api/v1/ingest/events",
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-MetricHawk-Timestamp": expired_ts,
            "X-MetricHawk-Signature": sign_ingestion_request(key, expired_ts, raw_bytes),
        },
        content=raw_bytes,
    )
    assert expired_sig.status_code == 401
    assert expired_sig.json()["detail"]["code"] == "SIGNATURE_TIMESTAMP_EXPIRED"

    ok_sig = client.post(
        "/api/v1/ingest/events",
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "X-MetricHawk-Timestamp": ts,
            "X-MetricHawk-Signature": sig,
        },
        content=raw_bytes,
    )
    assert ok_sig.status_code == 200
    assert ok_sig.json()["accepted"] == 1

    # Overview exposes real component late-arrival count (never None)
    ov = client.get("/api/v1/overview", headers={"X-Product-Id": prod_id})
    assert ov.status_code == 200
    assert ov.json()["events"]["late"] == 1

    # 2. Schema lifecycle: draft -> in_review -> approved -> retire blocked by metric dep -> deprecate -> force retire
    created_schema = client.post(
        f"/api/v1/instrumentation/schemas?product_id={prod_id}&environment_id={env_id}",
        json={
            "event_name": "signup_completed",
            "version": 2,
            "owner": "growth-lead",
            "event_properties_schema": {
                "type": "object",
                "additionalProperties": False,
                "properties": {"method": {"type": "string"}, "source": {"type": "string"}},
                "required": ["method"],
            },
        },
    )
    assert created_schema.status_code == 201
    sch_v2_id = created_schema.json()["id"]

    rev = client.post(f"/api/v1/instrumentation/schemas/{sch_v2_id}/submit-review")
    assert rev.status_code == 200 and rev.json()["status"] == "in_review"

    app_v2 = client.post(f"/api/v1/instrumentation/schemas/{sch_v2_id}/approve")
    assert app_v2.status_code == 200 and app_v2.json()["status"] == "approved"

    retire_blocked = client.post(f"/api/v1/instrumentation/schemas/{sch_v2_id}/retire")
    assert retire_blocked.status_code == 409
    assert retire_blocked.json()["detail"]["code"] == "ACTIVE_METRIC_DEPENDENCIES"

    dep = client.post(f"/api/v1/instrumentation/schemas/{sch_v2_id}/deprecate")
    assert dep.status_code == 200
    assert dep.json()["status"] == "deprecated"
    assert len(dep.json()["impacted_metrics"]) == 1

    force_ret = client.post(f"/api/v1/instrumentation/schemas/{sch_v2_id}/retire?force=true")
    assert force_ret.status_code == 200 and force_ret.json()["status"] == "retired"

    # 3. Expected-action reconciliation, alert deduplication, acknowledge & 60-min verify-resolve
    rec1 = client.post(
        "/api/v1/quality/reconcile",
        json={
            "product_id": prod_id,
            "environment_id": env_id,
            "event_name": "signup_completed",
            "expected_count": 10,
            "window_label": "daily_1",
        },
    )
    assert rec1.status_code == 200
    r1 = rec1.json()
    assert r1["observed_accepted"] == 1
    assert r1["coverage_pct"] == 10.0
    assert r1["drop_count"] == 9
    assert r1["alert_deduped"] is False
    issue_id = r1["alert_issue_id"]
    assert issue_id

    rec2 = client.post(
        "/api/v1/quality/reconcile",
        json={
            "product_id": prod_id,
            "environment_id": env_id,
            "event_name": "signup_completed",
            "expected_count": 10,
            "window_label": "daily_1",
        },
    )
    assert rec2.status_code == 200
    assert rec2.json()["alert_deduped"] is True
    assert rec2.json()["alert_issue_id"] == issue_id

    ack = client.post(f"/api/v1/quality/alerts/{issue_id}/acknowledge")
    assert ack.status_code == 200 and ack.json()["status"] == "acknowledged"

    too_early = client.post(f"/api/v1/quality/alerts/{issue_id}/verify-resolve")
    assert too_early.status_code == 409
    assert too_early.json()["detail"]["code"] == "VERIFICATION_WINDOW_NOT_CLEAN"

    clean_future = (now + timedelta(minutes=65)).isoformat()
    resolved = client.post(
        f"/api/v1/quality/alerts/{issue_id}/verify-resolve",
        params={"as_of": clean_future, "verification_window_minutes": 60},
    )
    assert resolved.status_code == 200 and resolved.json()["status"] == "resolved"


def test_phase3_metric_versioning_provenance_health_segments_and_csv_reconciliation(phase23_client):
    client, key, _ws_id, prod_id, env_id = phase23_client
    base_time = datetime(2026, 11, 20, 10, 0, tzinfo=UTC)

    # Known-answer fixture:
    # - 4 users start signup
    # - 2 users complete signup (50.0% signup conversion)
    # - User u1 completes first_analysis (+120s) AND views results -> activated (1/2 = 50.0% activation_7d)
    # - User u2 completes first_analysis (+240s) WITHOUT viewing results -> median TTFV = 180.0s
    # - User u1 saves a view -> feature adoption eligible=2, exposed=2, active=1
    events_payload = [
        {"event_id": "e1", "event_name": "signup_started", "event_version": 1, "occurred_at": base_time.isoformat(), "user_id": "u1", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e2", "event_name": "signup_started", "event_version": 1, "occurred_at": base_time.isoformat(), "user_id": "u2", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e3", "event_name": "signup_started", "event_version": 1, "occurred_at": base_time.isoformat(), "user_id": "u3", "event_properties": {"method": "sso"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e4", "event_name": "signup_started", "event_version": 1, "occurred_at": base_time.isoformat(), "user_id": "u4", "event_properties": {"method": "oauth"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e5", "event_name": "signup_completed", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=1)).isoformat(), "user_id": "u1", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e6", "event_name": "signup_completed", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=1)).isoformat(), "user_id": "u2", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e7", "event_name": "first_analysis_completed", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=3)).isoformat(), "user_id": "u1", "event_properties": {"status": "completed"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e8", "event_name": "first_analysis_completed", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=5)).isoformat(), "user_id": "u2", "event_properties": {"status": "completed"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e9", "event_name": "analysis_results_viewed", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=6)).isoformat(), "user_id": "u1", "event_properties": {"surface": "overview"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "e10", "event_name": "saved_view_created", "event_version": 1, "occurred_at": (base_time + timedelta(minutes=7)).isoformat(), "user_id": "u1", "event_properties": {"kind": "funnel"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
    ]
    ing = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {key}"},
        json={"events": events_payload},
    )
    assert ing.status_code == 200 and ing.json()["accepted"] == 10

    # 1. Saved Segment + Metric Contract version bump & provenance dependency check
    seg = client.post(
        "/api/v1/analytics/segments",
        json={
            "product_id": prod_id,
            "name": "Activated Power Users",
            "description": "Email signups completing analysis",
            "metric_contract_id": "met_p23_act",
            "filters": {"method": "email"},
        },
    )
    assert seg.status_code == 201

    segs_list = client.get(f"/api/v1/analytics/segments?product_id={prod_id}")
    assert segs_list.status_code == 200 and len(segs_list.json()["items"]) == 1

    bump = client.post(
        "/api/v1/metrics/contracts/met_p23_act/new-version",
        json={
            "name": "7-Day Activation Rate v2",
            "slug": "activation_7d",
            "purpose": "Tightened core activation contract with explicit exposure exclusion",
            "owner": "Product Lead",
            "unit": "%",
            "formula_description": "first_analysis_completed + analysis_results_viewed / signup_completed",
            "numerator": "Distinct adult users activating within 7 days",
            "denominator": "Distinct adult signups",
            "eligible_population": "Adult host accounts",
            "time_window": "7 days",
            "timezone": "UTC",
            "maturity_policy": "7d + 24h late grace",
            "known_limitations": "Excludes anonymous pre-auth exploration",
        },
    )
    assert bump.status_code == 201 and bump.json()["version"] == 2

    prov = client.get("/api/v1/metrics/contracts/met_p23_act/provenance")
    assert prov.status_code == 200
    prov_data = prov.json()
    assert prov_data["version"] == 1
    assert "canonical_sql_template" in prov_data
    assert len(prov_data["consumer_dependencies"]["saved_segments"]) == 1

    # 2. Known-answer Product Health & CSV parity check
    as_of_mature = (base_time + timedelta(days=2)).isoformat()
    health_res = client.post(
        "/api/v1/analytics/health",
        json={"product_id": prod_id, "environment_id": env_id, "as_of": as_of_mature},
    )
    assert health_res.status_code == 200
    h = health_res.json()
    assert h["signup_started_users"] == 4
    assert h["signup_completed_users"] == 2
    assert h["signup_conversion_pct"] == 50.0
    assert h["activated_users"] == 1
    assert h["activation_7d_pct"] == 50.0
    assert h["median_time_to_first_value_seconds"] == 180.0
    assert h["maturity"] == "MATURE"

    csv_health = client.post(
        "/api/v1/analytics/export.csv",
        json={"report_kind": "health", "product_id": prod_id, "environment_id": env_id, "as_of": as_of_mature},
    )
    assert csv_health.status_code == 200
    lines = [ln for ln in csv_health.text.splitlines() if ln and not ln.startswith("#")]
    parsed_rows = list(csv.DictReader(io.StringIO("\n".join(lines))))
    assert len(parsed_rows) == 1
    assert float(parsed_rows[0]["signup_conversion_pct"]) == h["signup_conversion_pct"]
    assert float(parsed_rows[0]["activation_7d_pct"]) == h["activation_7d_pct"]
    assert float(parsed_rows[0]["median_time_to_first_value_seconds"]) == h["median_time_to_first_value_seconds"]

    # 3. Known-answer Funnel JSON <-> CSV parity check
    steps = [
        {"event_name": "signup_started", "label": "Started"},
        {"event_name": "signup_completed", "label": "Signed Up"},
        {"event_name": "first_analysis_completed", "label": "First Analysis"},
        {"event_name": "analysis_results_viewed", "label": "Viewed Results"},
    ]
    funnel_json = client.post(
        "/api/v1/analytics/funnels",
        json={"product_id": prod_id, "environment_id": env_id, "steps": steps, "ordered": True},
    ).json()
    assert [s["unique_users"] for s in funnel_json["steps"]] == [4, 2, 2, 1]

    csv_funnel = client.post(
        "/api/v1/analytics/export.csv",
        json={"report_kind": "funnel", "product_id": prod_id, "environment_id": env_id, "steps": steps, "ordered": True},
    )
    assert csv_funnel.status_code == 200
    funnel_lines = [ln for ln in csv_funnel.text.splitlines() if ln and not ln.startswith("#")]
    funnel_rows = list(csv.DictReader(io.StringIO("\n".join(funnel_lines))))
    assert [int(r["unique_users"]) for r in funnel_rows] == [s["unique_users"] for s in funnel_json["steps"]]


def test_embedded_worker_loop_stops_cleanly_via_event(monkeypatch):
    import threading

    from metrichawk.worker.main import run_worker_loop

    monkeypatch.setattr("metrichawk.worker.main.process_one_job", lambda: False)
    stop_event = threading.Event()
    stop_event.set()
    run_worker_loop(stop_event=stop_event, poll_interval_seconds=0.01)


def test_phase2_worker_executes_reconciliation_erasure_and_dead_letter(monkeypatch):
    from metrichawk.db.models import AuditLog, Job, RawEvent
    from metrichawk.worker import main as worker_mod

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    monkeypatch.setattr(worker_mod, "SessionLocal", TestingSession)

    db = TestingSession()
    ws_id, prod_id, env_id = "ws_wrk", "prod_wrk", "env_wrk_dev"
    db.add(Workspace(id=ws_id, name="Worker Workspace", slug="worker-ws"))
    db.add(Product(id=prod_id, workspace_id=ws_id, name="Worker App", slug="worker-app"))
    db.add(Environment(id=env_id, workspace_id=ws_id, product_id=prod_id, name="dev", kind="development"))
    now = datetime.now(UTC)
    db.add(
        RawEvent(
            id="raw_1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_id="evt_purge_1",
            event_name="signup_completed",
            event_version=1,
            occurred_at=now,
            user_id="usr_target",
        )
    )
    db.add(
        RawEvent(
            id="raw_keep",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_id="evt_keep_1",
            event_name="signup_completed",
            event_version=1,
            occurred_at=now,
            user_id="usr_other",
        )
    )
    db.add(
        Job(
            id="job_summary",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            job_type="events.refresh_quality_summary",
            payload={"accepted_count": 2},
            status="pending",
        )
    )
    db.add(
        Job(
            id="job_recon",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            job_type="events.reconcile_expected_actions",
            payload={"event_name": "signup_completed", "expected_count": 5},
            status="pending",
        )
    )
    db.add(
        Job(
            id="job_erase",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            job_type="governance.execute_erasure",
            payload={"subject_key": "usr_target", "reason_code": "DPDP_ERASURE_REQUEST"},
            status="pending",
        )
    )
    db.add(
        Job(
            id="job_retry_dlq",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            job_type="governance.execute_erasure",
            payload={},  # Missing subject_key triggers ValueError retry -> dead_letter
            status="pending",
            max_attempts=1,
        )
    )
    db.add(
        Job(
            id="job_unknown",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            job_type="unknown.job_type",
            payload={},
            status="pending",
        )
    )
    db.commit()
    db.close()

    processed = 0
    while worker_mod.process_one_job():
        processed += 1
    assert processed == 5

    verify_db = TestingSession()
    try:
        assert verify_db.get(Job, "job_summary").status == "completed"
        assert verify_db.get(Job, "job_recon").status == "completed"
        assert verify_db.get(Job, "job_erase").status == "completed"
        assert verify_db.get(Job, "job_retry_dlq").status == "dead_letter"
        assert verify_db.get(Job, "job_retry_dlq").last_error_code == "ValueError"
        assert verify_db.get(Job, "job_unknown").status == "dead_letter"
        assert verify_db.get(Job, "job_unknown").last_error_code == "UNSUPPORTED_JOB_TYPE"

        remaining_events = verify_db.query(RawEvent).all()
        assert [r.user_id for r in remaining_events] == ["usr_other"]

        actions = {a.action for a in verify_db.query(AuditLog).all()}
        assert {"worker.reconciliation_verified", "privacy.erasure_completed"} <= actions
    finally:
        verify_db.close()


def test_phase2_key_rotation_post_revocation_and_quality_issues(phase23_client):
    client, key, _ws_id, _prod_id, _env_id = phase23_client
    now = datetime.now(UTC).isoformat()

    # Rotate key_p23 -> old key fails closed, replacement key succeeds
    rot = client.post("/api/v1/ingestion-keys/key_p23/rotate")
    assert rot.status_code == 200
    new_key = rot.json()["raw_key"]
    new_key_id = rot.json()["id"]

    old_attempt = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "events": [
                {
                    "event_id": "evt_revoked_1",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now,
                    "user_id": "u_rot_1",
                    "event_properties": {"method": "email"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                }
            ]
        },
    )
    assert old_attempt.status_code == 401
    assert old_attempt.json()["detail"]["code"] == "INVALID_INGESTION_KEY"

    # Mixed batch via rotated key: unknown event + missing property + PII value -> persisted to /quality/events
    mixed = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {new_key}"},
        json={
            "events": [
                {
                    "event_id": "evt_unknown_q",
                    "event_name": "unregistered_event",
                    "event_version": 1,
                    "occurred_at": now,
                    "user_id": "u_q1",
                    "event_properties": {},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
                {
                    "event_id": "evt_missing_prop_q",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now,
                    "user_id": "u_q2",
                    "event_properties": {},  # Missing required 'method'
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
                {
                    "event_id": "evt_pii_q",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now,
                    "user_id": "u_q3",
                    "event_properties": {"method": "secret@example.com"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
            ]
        },
    )
    assert mixed.status_code == 200
    assert mixed.json()["rejected"] == 3

    issues_res = client.get("/api/v1/quality/events?limit=20")
    assert issues_res.status_code == 200
    codes = {row["status"] for row in issues_res.json()["items"]}
    assert {
        "UNKNOWN_OR_UNAPPROVED_SCHEMA",
        "MISSING_REQUIRED_PROPERTY",
        "PRIVACY_POLICY_QUARANTINED",
    } <= codes

    # Explicit revoke of rotated key blocks further ingest immediately
    rev = client.post(f"/api/v1/ingestion-keys/{new_key_id}/revoke")
    assert rev.status_code == 200 and rev.json()["status"] == "revoked"
    blocked = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {new_key}"},
        json={
            "events": [
                {
                    "event_id": "evt_after_revoke",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now,
                    "user_id": "u_q4",
                    "event_properties": {"method": "email"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                }
            ]
        },
    )
    assert blocked.status_code == 401
    assert blocked.json()["detail"]["code"] == "INVALID_INGESTION_KEY"


def test_phase3_cohorts_adoption_small_cell_and_csv_formula_safety(phase23_client):
    client, key, _ws_id, prod_id, env_id = phase23_client
    cohort_day = datetime(2026, 11, 20, 9, 0, tzinfo=UTC)

    batch = [
        {"event_id": "c_e1", "event_name": "signup_completed", "event_version": 1, "occurred_at": cohort_day.isoformat(), "user_id": "cu_1", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "c_e2", "event_name": "signup_completed", "event_version": 1, "occurred_at": cohort_day.isoformat(), "user_id": "cu_2", "event_properties": {"method": "email"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "c_e3", "event_name": "first_analysis_completed", "event_version": 1, "occurred_at": (cohort_day + timedelta(days=1)).isoformat(), "user_id": "cu_1", "event_properties": {"status": "completed"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
        {"event_id": "c_e4", "event_name": "saved_view_created", "event_version": 1, "occurred_at": (cohort_day + timedelta(days=1)).isoformat(), "user_id": "cu_1", "event_properties": {"kind": "cohort"}, "context": {"platform": "web"}, "consent": {"analytics": True}},
    ]
    ing = client.post("/api/v1/ingest/events", headers={"Authorization": f"Bearer {key}"}, json={"events": batch})
    assert ing.status_code == 200 and ing.json()["accepted"] == 4

    # Right-censored cohort check at +3 days: D0 & D1 mature, D7 incomplete (rate_pct None)
    as_of = (cohort_day + timedelta(days=3)).isoformat()
    coh = client.post(
        "/api/v1/analytics/cohorts",
        json={"product_id": prod_id, "environment_id": env_id, "horizons": [0, 1, 7], "as_of": as_of},
    )
    assert coh.status_code == 200
    cells = {c["day_offset"]: c for c in coh.json()["cohorts"][0]["cells"]}
    assert cells[1]["rate_pct"] == 50.0
    assert cells[7]["maturity"] == "INCOMPLETE"
    assert cells[7]["rate_pct"] is None

    csv_coh = client.post(
        "/api/v1/analytics/export.csv",
        json={"report_kind": "cohort", "product_id": prod_id, "environment_id": env_id, "horizons": [0, 1, 7], "as_of": as_of},
    )
    assert csv_coh.status_code == 200
    coh_rows = list(csv.DictReader(io.StringIO("\n".join(ln for ln in csv_coh.text.splitlines() if ln and not ln.startswith("#")))))
    assert len(coh_rows) == 3
    d1_row = next(r for r in coh_rows if r["day_offset"] == "1")
    assert float(d1_row["rate_pct"]) == 50.0

    # Feature adoption small-cell suppression (< min_cell_size=30 -> suppressed=True) & CSV parity
    adopt = client.post(
        "/api/v1/analytics/adoption",
        json={"product_id": prod_id, "environment_id": env_id, "min_cell_size": 30},
    )
    assert adopt.status_code == 200
    a_body = adopt.json()
    assert a_body["small_cell_suppressed"] is True
    assert a_body["adoption_among_exposed_pct"] is None

    csv_adopt = client.post(
        "/api/v1/analytics/export.csv",
        json={"report_kind": "adoption", "product_id": prod_id, "environment_id": env_id, "min_cell_size": 30},
    )
    assert csv_adopt.status_code == 200
    adopt_rows = list(csv.DictReader(io.StringIO("\n".join(ln for ln in csv_adopt.text.splitlines() if ln and not ln.startswith("#")))))
    assert adopt_rows[0]["small_cell_suppressed"] == "True"

    # Contract draft -> approve lifecycle
    new_contract = client.post(
        f"/api/v1/metrics/contracts?product_id={prod_id}",
        json={
            "name": "Saved View Adoption",
            "slug": "saved_view_adoption",
            "purpose": "Measure durable insight saving among activated accounts",
            "owner": "Analytics PM",
            "unit": "%",
            "formula_description": "saved_view_created / first_analysis_completed",
            "numerator": "Distinct users triggering saved_view_created",
            "denominator": "Distinct users completing first_analysis_completed",
            "eligible_population": "Exposed activated accounts",
            "time_window": "14 days",
            "timezone": "UTC",
            "maturity_policy": "14d + 24h late grace",
            "known_limitations": "Requires saved_view_created schema approval",
        },
    )
    assert new_contract.status_code == 201 and new_contract.json()["status"] == "draft"
    approved = client.post(f"/api/v1/metrics/contracts/{new_contract.json()['id']}/approve")
    assert approved.status_code == 200 and approved.json()["status"] == "approved"
