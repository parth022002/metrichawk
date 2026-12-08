import uuid

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from metrichawk.api.main import app
from metrichawk.db.base import Base
from metrichawk.db.models import (
    AnalysisRun,
    AuditLog,
    Environment,
    EventQualityIssue,
    EventSchema,
    ExperimentPlan,
    MetricContract,
    Product,
    Workspace,
)
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal


def _setup_test_app():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    ws_id = "ws_uni_01"
    prod_id = "prod_uni_01"
    env_id = "env_uni_dev"
    db.add(Workspace(id=ws_id, name="Unified Lab WS", slug="uni-lab"))
    db.add(Product(id=prod_id, workspace_id=ws_id, name="MetricHawk Core", slug="metrichawk-core"))
    db.add(Environment(id=env_id, workspace_id=ws_id, product_id=prod_id, name="Development", kind="development"))
    db.add(
        EventSchema(
            id="sch_uni_1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_name="first_analysis_completed",
            version=2,
            status="approved",
            owner="growth-eng",
            schema_json={"type": "object", "additionalProperties": False, "properties": {"model_tier": {"type": "string"}}},
        )
    )
    met_id = "met_uni_act"
    db.add(
        MetricContract(
            id=met_id,
            workspace_id=ws_id,
            product_id=prod_id,
            name="7-day Activation",
            slug="activation_7d",
            version=1,
            status="approved",
            owner="growth-eng",
            purpose="Do new signups complete first analysis within 7d?",
            numerator="COUNT_DISTINCT(first_analysis_completed.user_id)",
            denominator="COUNT_DISTINCT(signup_completed.user_id)",
            eligible_population="Adult signups",
            formula_description="first_analysis_completed / signup_completed",
            time_window="168h",
            timezone="UTC",
            maturity_policy="24h grace",
            unit="%",
            known_limitations="None",
        )
    )
    db.add(
        ExperimentPlan(
            id="exp_uni_1",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            name="Guided Checklist Onboarding",
            status="active",
            hypothesis="Checklist increases 7d activation",
            eligibility="New signups",
            exclusions="Internal",
            randomization_unit="user",
            variants={"control": "Baseline", "treatment": "Checklist"},
            primary_metric_contract_id=met_id,
            guardrail_metric_ids=[],
            allocation={"control": 50, "treatment": 50},
            stop_rule="Fixed 14 days",
            outcome_window="7 days",
        )
    )
    db.commit()
    db.close()

    def _get_test_db():
        s = SessionLocal()
        try:
            yield s
        finally:
            s.close()

    return SessionLocal, _get_test_db, ws_id, prod_id, env_id


def test_unified_orchestrator_runs_all_5_stages_and_reconciles_ai():
    SessionLocal, _get_test_db, ws_id, prod_id, env_id = _setup_test_app()
    prev_db = app.dependency_overrides.get(get_db)
    prev_pr = app.dependency_overrides.get(get_principal)
    app.dependency_overrides[get_db] = _get_test_db
    app.dependency_overrides[get_principal] = lambda: Principal(
        user_id="usr_analyst", workspace_id=ws_id, role="analyst", mfa_verified=True
    )

    try:
        client = TestClient(app)
        resp = client.post(
            "/api/v1/intelligence/run",
            json={
                "product_id": prod_id,
                "environment_id": env_id,
                "audit_url": "https://example.com",
                "audit_html_snapshot": "<html><head><title>Test</title></head><body><a href='/app'>Open App</a></body></html>",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["overall_preflight"] == "PASS"
        assert body["stage1_quality"]["web_audit"]["engine"] == "HawkAudit-Web"
        assert body["stage2_cohorts_ml"]["sbg_forecast"]["model_forecast_only"] is True
        assert body["stage2_cohorts_ml"]["propensity_model"]["roc_auc"] > 0.7
        assert body["stage3_experimentation"]["cupac_kfold"]["cupac_applied"] is True
        assert body["stage3_experimentation"]["sequential_msprt"]["checkpoints"]
        assert body["stage3_experimentation"]["bandit_mab"]["arms"]
        assert abs(sum(c["hybrid_share_pct"] for c in body["stage4_attribution"]["channels"]) - 100.0) < 0.25

        ai = body["stage5_ai_synthesis"]
        assert ai["verification"]["overall_verified"] is True
        assert body["analysis_run_id"] in ai["summary"]

        # Persisted in DB & readable via /runs + cross-tenant blocked
        runs_resp = client.get("/api/v1/intelligence/runs")
        assert runs_resp.status_code == 200
        assert runs_resp.json()["items"][0]["analysis_run_id"] == body["analysis_run_id"]

        db = SessionLocal()
        assert db.get(AnalysisRun, body["analysis_run_id"]) is not None
        assert db.query(AuditLog).filter_by(target_id=body["analysis_run_id"]).count() == 1

        # Cross-tenant isolation check
        app.dependency_overrides[get_principal] = lambda: Principal(
            user_id="usr_other", workspace_id="ws_other", role="owner", mfa_verified=True
        )
        assert client.post("/api/v1/intelligence/run", json={"product_id": prod_id}).status_code == 404
        db.close()
    finally:
        if prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_db
        if prev_pr is None:
            app.dependency_overrides.pop(get_principal, None)
        else:
            app.dependency_overrides[get_principal] = prev_pr


def test_unified_orchestrator_cross_engine_failure_propagation():
    SessionLocal, _get_test_db, ws_id, prod_id, env_id = _setup_test_app()
    db = SessionLocal()
    db.add(
        EventQualityIssue(
            id=f"iss_{uuid.uuid4().hex[:8]}",
            workspace_id=ws_id,
            product_id=prod_id,
            environment_id=env_id,
            event_id=f"ev_{uuid.uuid4().hex[:8]}",
            event_name="first_analysis_completed",
            code="MISSING_PROPERTY",
            severity="critical",
            safe_details={"missing": "model_tier"},
        )
    )
    db.commit()
    db.close()

    prev_db = app.dependency_overrides.get(get_db)
    prev_pr = app.dependency_overrides.get(get_principal)
    app.dependency_overrides[get_db] = _get_test_db
    app.dependency_overrides[get_principal] = lambda: Principal(
        user_id="usr_analyst", workspace_id=ws_id, role="analyst", mfa_verified=True
    )

    try:
        client = TestClient(app)
        resp = client.post("/api/v1/intelligence/run", json={"product_id": prod_id, "environment_id": env_id})
        assert resp.status_code == 200
        body = resp.json()

        # Upstream critical schema defect must propagate to every stage deterministically!
        assert body["stage1_quality"]["status"] == "BLOCKED"
        assert body["overall_preflight"] == "BLOCKED"
        assert body["stage2_cohorts_ml"]["integrity_state"] == "PROVISIONAL"
        assert body["stage3_experimentation"]["cupac_kfold"]["cupac_applied"] is False
        assert body["stage3_experimentation"]["cupac_kfold"]["status"] == "SUPPRESSED_UPSTREAM_INTEGRITY"
        assert body["stage1_quality"]["channel_reliability_weights"]["LinkedIn Paid"] < 0.9
        assert body["stage5_ai_synthesis"]["verification"]["overall_verified"] is True
        assert "blocked" in body["stage5_ai_synthesis"]["summary"].lower()
    finally:
        if prev_db is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev_db
        if prev_pr is None:
            app.dependency_overrides.pop(get_principal, None)
        else:
            app.dependency_overrides[get_principal] = prev_pr
