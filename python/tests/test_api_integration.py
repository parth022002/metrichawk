import os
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
from metrichawk.ingestion.keys import generate_ingestion_key


@pytest.fixture()
def api_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    db = TestingSession()
    ws_id = "ws_test_01"
    prod_id = "prod_test_01"
    env_id = "env_test_dev"
    db.add(Workspace(id=ws_id, name="Test Workspace", slug="test-ws"))
    db.add(WorkspaceMembership(id="mem_1", workspace_id=ws_id, user_id="usr_owner", role="owner", status="active"))
    db.add(Product(id=prod_id, workspace_id=ws_id, name="Core SaaS App", slug="core-saas-app"))
    db.add(Environment(id=env_id, workspace_id=ws_id, product_id=prod_id, name="Development", kind="development"))

    os.environ["INGESTION_KEY_PEPPER"] = "test-pepper-for-integration-suite"
    get_settings.cache_clear()
    raw_ingest_key, key_prefix, key_hash = generate_ingestion_key("development")
    db.add(
        IngestionKey(
            id="key_1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            source="browser_sdk",
            key_prefix=key_prefix,
            key_hash=key_hash,
            status="active",
        )
    )
    db.add(
        EventSchema(
            id="sch_1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_name="signup_completed",
            version=1,
            status="approved",
            owner="growth",
            schema_json={
                "type": "object",
                "additionalProperties": False,
                "required": ["plan_tier"],
                "properties": {"plan_tier": {"type": "string"}},
            },
        )
    )
    db.add(
        EventSchema(
            id="sch_2_v1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_name="first_analysis_completed",
            version=1,
            status="approved",
            owner="core",
            schema_json={
                "type": "object",
                "additionalProperties": False,
                "required": ["status"],
                "properties": {"status": {"type": "string"}},
            },
        )
    )
    db.add(
        EventSchema(
            id="sch_2_v2",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_name="first_analysis_completed",
            version=2,
            status="draft",
            owner="core",
            schema_json={
                "type": "object",
                "additionalProperties": False,
                "required": ["status", "model_tier"],
                "properties": {"status": {"type": "string"}, "model_tier": {"type": "string"}},
            },
        )
    )
    db.add(
        MetricContract(
            id="met_act",
            workspace_id=ws_id,
            product_id=prod_id,
            name="7-day activation",
            slug="activation_7d",
            purpose="Measure first value within 7 days",
            owner="pm",
            unit="%",
            formula_description="first_analysis_completed / signup_completed",
            numerator="Distinct users completing first_analysis_completed",
            denominator="Distinct users completing signup_completed",
            eligible_population="Adult signups",
            time_window="7 days",
            timezone="UTC",
            maturity_policy="7d + 24h grace",
            known_limitations="Test fixture",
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
        yield client, raw_ingest_key, prod_id, env_id

    app.dependency_overrides.clear()


def test_end_to_end_ingest_pii_quarantine_diff_blast_analytics_and_experiment_lifecycle(api_client):
    client, key, prod_id, env_id = api_client
    now = datetime.now(UTC)
    t_old = (now - timedelta(days=10)).isoformat()

    # 1. Ingest valid event + PII-violating event + duplicate retry
    res_ingest = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "events": [
                {
                    "event_id": "evt_ok_1",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": t_old,
                    "user_id": "u_01",
                    "event_properties": {"plan_tier": "free"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
                {
                    "event_id": "evt_ok_2",
                    "event_name": "first_analysis_completed",
                    "event_version": 1,
                    "occurred_at": (now - timedelta(days=9)).isoformat(),
                    "user_id": "u_01",
                    "event_properties": {"status": "completed"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
                {
                    "event_id": "evt_pii_bad",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now.isoformat(),
                    "user_id": "u_02",
                    "event_properties": {"plan_tier": "leaky@example.com"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                },
            ]
        },
    )
    assert res_ingest.status_code == 200
    body = res_ingest.json()
    assert body["accepted"] == 2
    assert body["rejected"] == 1
    assert body["results"][2]["code"] == "PRIVACY_POLICY_QUARANTINED"

    # 2. Schema structural diff & blast radius
    diff_res = client.get("/api/v1/instrumentation/schemas/sch_2_v2/diff")
    assert diff_res.status_code == 200
    assert diff_res.json()["has_breaking_changes"] is True

    blast_res = client.get(f"/api/v1/instrumentation/blast-radius/signup_completed?product_id={prod_id}")
    assert blast_res.status_code == 200
    assert blast_res.json()["recommended_gate_action"] == "BLOCK_DOWNSTREAM"
    assert "met_act" in blast_res.json()["impacted_metric_ids"]

    # 3. Funnel & Cohort endpoints
    funnel_res = client.post(
        "/api/v1/analytics/funnels",
        json={
            "product_id": prod_id,
            "environment_id": env_id,
            "steps": [
                {"event_name": "signup_completed", "label": "Signup"},
                {"event_name": "first_analysis_completed", "label": "Analysis"},
            ],
        },
    )
    assert funnel_res.status_code == 200
    assert funnel_res.json()["steps"][1]["unique_users"] == 1

    cohort_res = client.post(
        "/api/v1/analytics/cohorts",
        json={"product_id": prod_id, "environment_id": env_id, "horizons": [0, 1, 7]},
    )
    assert cohort_res.status_code == 200
    assert len(cohort_res.json()["cohorts"]) == 1

    # 4. Power plan + Experiment plan + Assign + Expose + Preflight
    power_res = client.post(
        "/api/v1/experiments/power-plan",
        json={"baseline_rate": 0.30, "absolute_mde": 0.03, "expected_exposure_rate": 0.8},
    )
    assert power_res.status_code == 200
    assert power_res.json()["dilution_adjusted_per_arm"] > power_res.json()["naive_per_arm"]

    exp_res = client.post(
        f"/api/v1/experiments?product_id={prod_id}&environment_id={env_id}",
        json={
            "name": "Onboarding preview test",
            "hypothesis": "Preview lifts 7d activation by 3pp.",
            "eligibility": "All adult signups",
            "randomization_unit": "user",
            "variants": {"control": "Old", "treatment": "New"},
            "primary_metric_contract_id": "met_act",
            "allocation": {"control": 50, "treatment": 50},
            "stop_rule": "Fixed 14 days",
            "outcome_window": "7 days",
        },
    )
    assert exp_res.status_code == 201
    exp_id = exp_res.json()["id"]

    a1 = client.post(f"/api/v1/experiments/{exp_id}/assign", json={"subject_key": "u_01"}).json()
    a2 = client.post(f"/api/v1/experiments/{exp_id}/assign", json={"subject_key": "u_01"}).json()
    assert a1["variant"] == a2["variant"]
    assert a2["immutable_reused"] is True

    client.post(f"/api/v1/experiments/{exp_id}/expose", json={"subject_key": "u_01", "variant": a1["variant"]})
    pre = client.post(f"/api/v1/experiments/{exp_id}/preflight").json()
    # Blocked because of the quarantined PII issue in environment!
    assert pre["status"] == "BLOCKED"

    # 5. CSV export SEC-010 sanitization + Audit query
    csv_res = client.post(
        "/api/v1/governance/export",
        json={
            "report_name": "test_export",
            "environment": "development",
            "headers": ["Metric", "Formula"],
            "rows": [["activation", "=1+1"]],
            "metric_versions": ["activation_7d@v1"],
        },
    )
    assert csv_res.status_code == 200
    assert "'=1+1" in csv_res.text

    audit_res = client.get("/api/v1/governance/audit")
    assert audit_res.status_code == 200
    assert len(audit_res.json()["items"]) >= 2
    assert "X-Request-Id" in audit_res.headers
    assert audit_res.headers.get("X-Content-Type-Options") == "nosniff"
    assert audit_res.headers.get("X-Frame-Options") == "DENY"

    # 6. Key rotation & workspace member RBAC APIs
    rot_res = client.post("/api/v1/ingestion-keys/key_1/rotate")
    assert rot_res.status_code == 200
    rotated = rot_res.json()
    assert rotated["revoked_key_id"] == "key_1"
    assert rotated["raw_key"].startswith("mkh_")

    # Old revoked key must immediately fail with 401
    revoked_ingest = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "events": [
                {
                    "event_id": "evt_after_revoke",
                    "event_name": "signup_completed",
                    "event_version": 1,
                    "occurred_at": now.isoformat(),
                    "user_id": "u_01",
                    "event_properties": {"plan_tier": "free"},
                    "context": {"platform": "web"},
                    "consent": {"analytics": True},
                }
            ]
        },
    )
    assert revoked_ingest.status_code == 401

    invite_res = client.post("/api/v1/workspace/members", json={"user_id": "usr_analyst_1", "role": "analyst"})
    assert invite_res.status_code == 201
    member_id = invite_res.json()["id"]
    patch_res = client.patch(f"/api/v1/workspace/members/{member_id}", json={"role": "admin"})
    assert patch_res.status_code == 200
    assert patch_res.json()["role"] == "admin"


def test_rate_limiter_enforces_429_and_retry_after():
    from metrichawk.ingestion.ratelimit import SlidingWindowRateLimiter

    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    assert limiter.check("k1", now=100.0) == (True, 0)
    assert limiter.check("k1", now=101.0) == (True, 0)
    allowed, retry_after = limiter.check("k1", now=102.0)
    assert allowed is False
    assert retry_after >= 58
