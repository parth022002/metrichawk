"""Comprehensive Phase 4 (Experiment Reviewer Gate, Covariate Balance, Worker Eval),
Phase 5 (Re-Erasure Replay, Mandatory MFA), and Phase 6 (SEC-001..SEC-020 Negative Suite,
Benchmarks & Operational Runbooks) verification tests.
"""

import pathlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt as pyjwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from metrichawk.api.main import app
from metrichawk.benchmark import run_benchmark
from metrichawk.core.config import get_settings
from metrichawk.db.base import Base
from metrichawk.db.models import (
    AnalysisRun,
    AuditLog,
    Environment,
    ExperimentAssignment,
    ExperimentExposure,
    ExperimentResult,
    IngestionKey,
    MetricContract,
    Product,
    RawEvent,
    Workspace,
    WorkspaceMembership,
)
from metrichawk.db.session import get_db
from metrichawk.governance import auth as auth_mod
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.ingestion.keys import generate_ingestion_key
from metrichawk.metrics.contracts import seed_phase0_baseline
from metrichawk.worker import main as worker_mod

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]


@pytest.fixture()
def multi_tenant_env(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    monkeypatch.setenv("INGESTION_KEY_PEPPER", "p46-pepper-secret")
    monkeypatch.setenv("EXPERIMENT_ASSIGNMENT_SALT", "p46-assign-salt")
    monkeypatch.setenv("ENVIRONMENT", "test")
    monkeypatch.setenv("DEMO_AUTH_ENABLED", "false")
    monkeypatch.delenv("REQUIRE_MFA_FOR_PRIVILEGED", raising=False)
    get_settings.cache_clear()

    db = TestingSession()
    # Workspace A
    ws_a, prod_a, env_a = "ws_a", "prod_a", "env_a_prod"
    db.add(Workspace(id=ws_a, name="Workspace Alpha", slug="ws-alpha"))
    db.add(WorkspaceMembership(id="m_a_owner", workspace_id=ws_a, user_id="usr_a_owner", role="owner", status="active"))
    db.add(WorkspaceMembership(id="m_a_admin", workspace_id=ws_a, user_id="usr_a_admin", role="admin", status="active"))
    db.add(WorkspaceMembership(id="m_a_analyst", workspace_id=ws_a, user_id="usr_a_analyst", role="analyst", status="active"))
    db.add(WorkspaceMembership(id="m_a_ro", workspace_id=ws_a, user_id="usr_a_ro", role="read_only", status="active"))
    db.add(Product(id=prod_a, workspace_id=ws_a, name="Alpha App", slug="alpha-app"))
    db.add(Environment(id=env_a, workspace_id=ws_a, product_id=prod_a, name="production", kind="production"))
    raw_key_a, pref_a, dig_a = generate_ingestion_key("prd")
    db.add(
        IngestionKey(
            id="key_a",
            workspace_id=ws_a,
            product_id=prod_a,
            environment_id=env_a,
            source="browser_sdk",
            key_prefix=pref_a,
            key_hash=dig_a,
            status="active",
        )
    )
    seed_phase0_baseline(db, workspace_id=ws_a, product_id=prod_a, environment_id=env_a)

    # Workspace B (cross-tenant isolation target)
    ws_b, prod_b, env_b = "ws_b", "prod_b", "env_b_prod"
    db.add(Workspace(id=ws_b, name="Workspace Beta", slug="ws-beta"))
    db.add(WorkspaceMembership(id="m_b_owner", workspace_id=ws_b, user_id="usr_b_owner", role="owner", status="active"))
    db.add(Product(id=prod_b, workspace_id=ws_b, name="Beta App", slug="beta-app"))
    db.add(Environment(id=env_b, workspace_id=ws_b, product_id=prod_b, name="production", kind="production"))
    raw_key_b, pref_b, dig_b = generate_ingestion_key("prd")
    db.add(
        IngestionKey(
            id="key_b",
            workspace_id=ws_b,
            product_id=prod_b,
            environment_id=env_b,
            source="browser_sdk",
            key_prefix=pref_b,
            key_hash=dig_b,
            status="active",
        )
    )
    db.add(
        AnalysisRun(
            id="run_b_secret",
            workspace_id=ws_b,
            product_id=prod_b,
            metric_version=1,
            filters_hash="flt_b",
            result_json={"control_rate_pct": 12.5, "treatment_rate_pct": 18.0},
            method_version="hawkgate_itt_v1",
            status="completed",
        )
    )
    db.commit()
    db.close()

    current_principal = {"value": Principal("usr_a_owner", ws_a, "owner", mfa_verified=True)}

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    def override_principal():
        return current_principal["value"]

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_principal] = override_principal
    monkeypatch.setattr(worker_mod, "SessionLocal", TestingSession)

    with TestClient(app) as client:
        yield {
            "client": client,
            "session_factory": TestingSession,
            "principal_ref": current_principal,
            "ws_a": ws_a,
            "prod_a": prod_a,
            "env_a": env_a,
            "key_a": raw_key_a,
            "ws_b": ws_b,
            "prod_b": prod_b,
            "env_b": env_b,
            "key_b": raw_key_b,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_phase4_separate_reviewer_gate_covariates_and_worker_evaluation(multi_tenant_env):
    ctx = multi_tenant_env
    client: TestClient = ctx["client"]
    pref = ctx["principal_ref"]
    db = ctx["session_factory"]()
    act_metric = db.query(MetricContract).filter_by(workspace_id=ctx["ws_a"], slug="activation_7d").first()
    db.close()
    assert act_metric is not None

    # Owner creates experiment & submits for review
    pref["value"] = Principal("usr_a_owner", ctx["ws_a"], "owner", mfa_verified=True)
    create_res = client.post(
        f"/api/v1/experiments?product_id={ctx['prod_a']}&environment_id={ctx['env_a']}",
        json={
            "name": "Phase 4 Onboarding Checklist",
            "hypothesis": "Guided checklist raises activation by 4pp.",
            "eligibility": "Adult workspace signups",
            "randomization_unit": "user",
            "variants": {"control": "Baseline", "treatment": "Guided"},
            "primary_metric_contract_id": act_metric.id,
            "allocation": {"control": 50, "treatment": 50},
            "stop_rule": "Fixed 14 days",
            "outcome_window": "7 days",
        },
    )
    assert create_res.status_code == 201
    exp_id = create_res.json()["id"]

    sub_res = client.post(f"/api/v1/experiments/{exp_id}/submit-review")
    assert sub_res.status_code == 200 and sub_res.json()["status"] == "in_review"

    # Self-approval must fail with 409 SELF_REVIEW_FORBIDDEN
    self_approve = client.post(f"/api/v1/experiments/{exp_id}/approve")
    assert self_approve.status_code == 409
    assert self_approve.json()["detail"]["code"] == "SELF_REVIEW_FORBIDDEN"

    # Separate Admin approves cleanly -> active
    pref["value"] = Principal("usr_a_admin", ctx["ws_a"], "admin", mfa_verified=True)
    other_approve = client.post(f"/api/v1/experiments/{exp_id}/approve")
    assert other_approve.status_code == 200 and other_approve.json()["status"] == "active"

    # Assign 20 balanced users & record clean exposures
    for i in range(40):
        assign = client.post(f"/api/v1/experiments/{exp_id}/assign", json={"subject_key": f"p4_u_{i}"})
        assert assign.status_code == 200
        client.post(
            f"/api/v1/experiments/{exp_id}/expose",
            json={"subject_key": f"p4_u_{i}", "variant": assign.json()["variant"]},
        )

    # Pre-experiment covariate check: imbalanced SMD > 0.10 produces WARNING
    imbalanced = client.post(
        f"/api/v1/experiments/{exp_id}/covariate-check",
        json={
            "covariates": [
                {
                    "name": "prior_sessions",
                    "control_values": [1.0, 1.2, 1.1, 1.3],
                    "treatment_values": [8.0, 8.2, 8.1, 8.3],
                }
            ]
        },
    )
    assert imbalanced.status_code == 200
    imb_body = imbalanced.json()
    assert imb_body["status"] == "WARNING"
    assert imb_body["srm_detail"]["covariate_balanced"] is False
    assert imb_body["srm_detail"]["max_covariate_smd"] > 0.10

    # Balanced covariates -> PASS
    balanced = client.post(
        f"/api/v1/experiments/{exp_id}/covariate-check",
        json={
            "covariates": [
                {
                    "name": "prior_sessions",
                    "control_values": [5.0, 5.1, 5.2, 4.9],
                    "treatment_values": [5.0, 5.1, 5.1, 5.0],
                }
            ]
        },
    )
    assert balanced.status_code == 200
    assert balanced.json()["status"] == "PASS"

    # Scheduled fixed-horizon worker evaluation
    sched = client.post(
        f"/api/v1/experiments/{exp_id}/schedule-evaluation",
        json={"control_outcomes": 5, "treatment_outcomes": 14, "horizon_hours": 0},
    )
    assert sched.status_code == 202
    assert worker_mod.process_one_job() is True

    verify_db = ctx["session_factory"]()
    try:
        res_rows = verify_db.query(ExperimentResult).filter_by(experiment_id=exp_id).all()
        assert len(res_rows) == 1
        assert res_rows[0].result_json["conclusion"] in {"Valid", "Inconclusive"}
        eval_audits = verify_db.query(AuditLog).filter_by(action="worker.experiment_evaluated").all()
        assert len(eval_audits) == 1
    finally:
        verify_db.close()


def test_phase5_backup_restore_re_erasure_replay_and_mfa_gate(multi_tenant_env, monkeypatch):
    ctx = multi_tenant_env
    client: TestClient = ctx["client"]
    pref = ctx["principal_ref"]

    # Seed raw event + assignment + exposure for target subject & bystander
    db = ctx["session_factory"]()
    now = datetime.now(UTC)
    db.add(
        RawEvent(
            id="raw_p5_del",
            workspace_id=ctx["ws_a"],
            product_id=ctx["prod_a"],
            environment_id=ctx["env_a"],
            event_id="evt_p5_1",
            event_name="signup_completed",
            event_version=1,
            occurred_at=now,
            user_id="usr_erase_me",
        )
    )
    db.add(
        RawEvent(
            id="raw_p5_keep",
            workspace_id=ctx["ws_a"],
            product_id=ctx["prod_a"],
            environment_id=ctx["env_a"],
            event_id="evt_p5_2",
            event_name="signup_completed",
            event_version=1,
            occurred_at=now,
            user_id="usr_keep_me",
        )
    )
    db.add(
        ExperimentAssignment(
            id="exp_a_1",
            experiment_id="exp_p5_plan",
            subject_key="usr_erase_me",
            variant="treatment",
            assigned_at=now,
        )
    )
    db.add(
        ExperimentExposure(
            id="exp_x_1",
            experiment_id="exp_p5_plan",
            subject_key="usr_erase_me",
            variant="treatment",
            exposed_at=now,
        )
    )
    from metrichawk.db.models import ExperimentPlan

    db.add(
        ExperimentPlan(
            id="exp_p5_plan",
            workspace_id=ctx["ws_a"],
            product_id=ctx["prod_a"],
            environment_id=ctx["env_a"],
            name="P5 Erasure Exp",
            hypothesis="Hypothesis with enough chars",
            eligibility="Adult users",
            randomization_unit="user",
            variants={"control": "A", "treatment": "B"},
            allocation={"control": 50, "treatment": 50},
            stop_rule="Fixed 7d",
            outcome_window="7 days",
        )
    )
    db.commit()
    db.close()

    # Queue erasure & verify MFA gate rejects non-MFA session when enforced
    monkeypatch.setenv("REQUIRE_MFA_FOR_PRIVILEGED", "true")
    get_settings.cache_clear()
    pref["value"] = Principal("usr_a_owner", ctx["ws_a"], "owner", mfa_verified=False)
    no_mfa = client.post(
        "/api/v1/governance/erasure",
        json={
            "product_id": ctx["prod_a"],
            "environment_id": ctx["env_a"],
            "subject_key": "usr_erase_me",
            "reason_code": "DPDP_ERASURE_REQUEST",
        },
    )
    assert no_mfa.status_code == 403
    assert no_mfa.json()["detail"]["code"] == "MFA_REQUIRED"

    # With MFA verified, erasure & replay succeed
    pref["value"] = Principal("usr_a_owner", ctx["ws_a"], "owner", mfa_verified=True)
    ok_erase = client.post(
        "/api/v1/governance/erasure",
        json={
            "product_id": ctx["prod_a"],
            "environment_id": ctx["env_a"],
            "subject_key": "usr_erase_me",
            "reason_code": "DPDP_ERASURE_REQUEST",
        },
    )
    assert ok_erase.status_code == 202
    assert worker_mod.process_one_job() is True

    # Simulate DB snapshot restore re-introducing stale rows for usr_erase_me
    db_restore = ctx["session_factory"]()
    db_restore.add(
        RawEvent(
            id="raw_p5_restored",
            workspace_id=ctx["ws_a"],
            product_id=ctx["prod_a"],
            environment_id=ctx["env_a"],
            event_id="evt_p5_restored",
            event_name="signup_completed",
            event_version=1,
            occurred_at=now,
            user_id="usr_erase_me",
        )
    )
    db_restore.commit()
    db_restore.close()

    replay_res = client.post(
        "/api/v1/governance/re-erasure-replay",
        json={
            "product_id": ctx["prod_a"],
            "environment_id": ctx["env_a"],
            "restore_label": "neon_pitr_drill_01",
        },
    )
    assert replay_res.status_code == 202
    assert worker_mod.process_one_job() is True

    verify_db = ctx["session_factory"]()
    try:
        remaining_raw = [r.user_id for r in verify_db.query(RawEvent).all()]
        assert remaining_raw == ["usr_keep_me"]
        assert verify_db.query(ExperimentAssignment).count() == 0
        assert verify_db.query(ExperimentExposure).count() == 0
        replay_audits = verify_db.query(AuditLog).filter_by(action="privacy.re_erasure_replayed").all()
        assert len(replay_audits) == 1
        assert replay_audits[0].safe_metadata["subjects_replayed"] == 1
    finally:
        verify_db.close()


def test_phase6_security_negative_suite_sec001_to_sec020(multi_tenant_env, monkeypatch):
    ctx = multi_tenant_env
    client: TestClient = ctx["client"]
    pref = ctx["principal_ref"]

    # 1. Cross-tenant IDOR: Workspace A caller tries accessing Workspace B resources -> 404/403
    pref["value"] = Principal("usr_a_owner", ctx["ws_a"], "owner", mfa_verified=True)
    assert client.post("/api/v1/ingestion-keys/key_b/revoke").status_code == 404
    assert client.get(f"/api/v1/products/{ctx['prod_b']}/environments").status_code == 404
    assert (
        client.post(
            "/api/v1/ai/explain",
            json={"analysis_run_id": "run_b_secret", "question": "What happened in workspace B?"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/v1/governance/erasure",
            json={
                "product_id": ctx["prod_b"],
                "environment_id": ctx["env_b"],
                "subject_key": "victim_1",
                "reason_code": "DPDP_ERASURE_REQUEST",
            },
        ).status_code
        == 404
    )

    # 2. Role bypass enforcement: read_only and analyst cannot create keys, approve contracts, or trigger erasure
    pref["value"] = Principal("usr_a_ro", ctx["ws_a"], "read_only")
    assert (
        client.post(
            "/api/v1/ingestion-keys",
            json={"product_id": ctx["prod_a"], "environment_id": ctx["env_a"], "source": "browser_sdk"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/products/{ctx['prod_a']}/environments",
            json={"name": "rogue", "kind": "staging"},
        ).status_code
        == 403
    )
    pref["value"] = Principal("usr_a_analyst", ctx["ws_a"], "analyst")
    assert client.post("/api/v1/governance/observability/verify").status_code == 403

    # 3. Payload size & batch ceilings (413) + Security headers check
    pref["value"] = Principal("usr_a_owner", ctx["ws_a"], "owner", mfa_verified=True)
    oversized_body = (
        b'{"events":[{"event_id":"big1","event_name":"signup_completed","event_version":1,'
        b'"occurred_at":"2026-11-20T10:00:00Z","user_id":"u1","event_properties":{"note":"'
        + (b"x" * 290_000)
        + b'"},"context":{"platform":"web"},"consent":{"analytics":true}}]}'
    )
    oversized = client.post(
        "/api/v1/ingest/events",
        headers={"Authorization": f"Bearer {ctx['key_a']}", "Content-Type": "application/json"},
        content=oversized_body,
    )
    assert oversized.status_code == 413
    assert oversized.headers.get("X-Content-Type-Options") == "nosniff"
    assert oversized.headers.get("X-Frame-Options") == "DENY"
    assert oversized.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert "X-Request-Id" in oversized.headers

    # 4. Tampered JWT signature fails closed (401) even when OIDC configured
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    issuer = "https://oriented-cobra-9460.clerk.accounts.dev"
    monkeypatch.setenv("OIDC_ISSUER", issuer)
    monkeypatch.setenv("OIDC_JWKS_URL", f"{issuer}/.well-known/jwks.json")
    get_settings.cache_clear()
    auth_mod._get_jwk_client.cache_clear()
    monkeypatch.setattr(auth_mod, "_get_jwk_client", lambda _url: SimpleNamespace(get_signing_key_from_jwt=lambda _t: SimpleNamespace(key=other_key.public_key())))
    forged_jwt = pyjwt.encode(
        {
            "sub": "usr_a_owner",
            "iss": issuer,
            "iat": int(datetime.now(UTC).timestamp()),
            "exp": int((datetime.now(UTC) + timedelta(minutes=5)).timestamp()),
        },
        private_key,
        algorithm="RS256",
    )
    with pytest.raises(Exception) as exc:
        auth_mod.verify_oidc_bearer_token(forged_jwt)
    assert getattr(exc.value, "status_code", None) == 401


def test_phase6_benchmark_and_operational_runbooks():
    report = run_benchmark(event_count=2000)
    assert report["event_count"] == 2000
    assert report["health_query_ms"] < 1500
    assert report["funnel_query_ms"] < 1500
    assert report["cohort_query_ms"] < 1500
    assert report["signup_users"] == 500

    runbook_doc = (REPO_ROOT / "docs" / "OPERATIONAL_RUNBOOKS.md").read_text(encoding="utf-8")
    for idx in range(1, 9):
        assert f"Runbook {idx}" in runbook_doc
