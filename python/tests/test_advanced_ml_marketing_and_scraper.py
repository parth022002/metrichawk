import numpy as np
import pytest
from fastapi.testclient import TestClient

from metrichawk.analytics.ml_marketing import (
    compute_bandit_allocation,
    compute_markov_shapley_attribution,
    fit_logistic_propensity,
    fit_sbg_cohort_forecast,
)
from metrichawk.api.main import app
from metrichawk.experiments.statistics import (
    analyze_binary_itt_cace,
    run_hawkguard_srm_plus,
    run_hawkpeek_sequential,
    run_hawkvariance_cupac,
)
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.quality.webaudit import audit_html_instrumentation, validate_public_http_url


def test_enhanced_srm_gtest_bf_and_itt_fieller_equations():
    srm = run_hawkguard_srm_plus(control_assigned=620, treatment_assigned=380)
    assert srm["status"] == "BLOCKED"
    assert srm["aggregate_g_stat"] > 50.0
    assert srm["aggregate_g_p_value"] < 0.001
    assert srm["srm_bayes_factor_10"] > 100.0

    itt = analyze_binary_itt_cace(
        control_assigned=1000,
        control_exposed=0,
        control_outcomes=200,
        treatment_assigned=1000,
        treatment_exposed=720,
        treatment_outcomes=250,
    )
    assert itt["cace_lift_pp"] is not None
    assert itt["cace_fieller_low_pp"] is not None
    assert itt["cace_fieller_high_pp"] is not None
    assert itt["cace_fieller_low_pp"] < itt["cace_lift_pp"] < itt["cace_fieller_high_pp"]


def test_cupac_kfold_and_hawkpeek_msprt_sequential():
    rng = np.random.default_rng(123)
    c_cov = rng.normal(0.0, 1.0, size=(350, 3))
    t_cov = rng.normal(0.0, 1.0, size=(350, 3))
    weights = np.array([2.5, -1.8, 1.2])
    c_post = (c_cov @ weights + rng.normal(10.0, 0.8, size=350)).tolist()
    t_post = (t_cov @ weights + rng.normal(12.2, 0.8, size=350)).tolist()

    cupac = run_hawkvariance_cupac(
        control_post=c_post,
        treatment_post=t_post,
        control_covariates=c_cov.tolist(),
        treatment_covariates=t_cov.tolist(),
    )
    assert cupac["status"] == "APPLIED"
    assert cupac["cupac_applied"] is True
    assert cupac["variance_reduction_pct"] > 80.0
    assert cupac["effective_sample_multiplier"] > 4.0

    seq = run_hawkpeek_sequential(
        planned_total_per_arm=2000,
        checkpoints=[
            {"label": "D1", "control_n": 300, "treatment_n": 300, "control_conversions": 60, "treatment_conversions": 69},
            {"label": "D3", "control_n": 1000, "treatment_n": 1000, "control_conversions": 200, "treatment_conversions": 265},
            {"label": "D5", "control_n": 1800, "treatment_n": 1800, "control_conversions": 360, "treatment_conversions": 486},
        ],
    )
    assert seq["latest_always_valid_p"] < 0.05
    assert seq["early_stop_recommended"] is True
    assert len(seq["checkpoints"]) == 3


def test_ml_sbg_forecast_logistic_propensity_attribution_and_bandit():
    sbg = fit_sbg_cohort_forecast(observed_cohort_sizes=[1000, 620, 480, 405, 355], forecast_periods=10)
    assert sbg["model_forecast_only"] is True
    assert sbg["alpha_hat"] > 0 and sbg["beta_hat"] > 0
    assert len(sbg["curve"]) == 11
    assert sbg["curve"][-1]["state"] == "Model Forecast (sBG)"

    rng = np.random.default_rng(9)
    x = rng.normal(0.0, 1.0, size=(120, 3))
    logits = 1.4 * x[:, 0] - 0.9 * x[:, 1] + 0.3 * x[:, 2]
    probs = 1.0 / (1.0 + np.exp(-logits))
    y = (probs > 0.5).astype(int).tolist()
    clf = fit_logistic_propensity(
        feature_names=["session_count_7d", "error_count_7d", "docs_views"],
        features=x.tolist(),
        labels=y,
    )
    assert clf["roc_auc"] > 0.85
    assert clf["brier_score"] < 0.15

    with pytest.raises(ValueError, match="privacy"):
        fit_logistic_propensity(
            feature_names=["email", "docs_views"],
            features=[[1.0, 2.0]] * 20,
            labels=[0, 1] * 10,
        )

    attr = compute_markov_shapley_attribution(
        journeys=[
            {"path": ["Organic", "Docs"], "conversions": 65, "non_conversions": 120},
            {"path": ["Paid", "Docs"], "conversions": 35, "non_conversions": 140},
            {"path": ["Organic"], "conversions": 20, "non_conversions": 90},
        ],
        channel_reliability_weights={"Organic": 1.0, "Docs": 1.0, "Paid": 0.65},
    )
    total_share = sum(c["hybrid_share_pct"] for c in attr["channels"])
    assert abs(total_share - 100.0) < 0.25

    mab = compute_bandit_allocation(
        arms=[
            {"name": "Control", "trials": 800, "conversions": 160},
            {"name": "Treatment A", "trials": 800, "conversions": 232},
        ],
        min_guardrail_floor=0.10,
    )
    assert abs(sum(a["recommended_allocation_pct"] for a in mab["arms"]) - 100.0) < 0.2
    assert all(a["recommended_allocation_pct"] >= 10.0 for a in mab["arms"])
    assert mab["arms"][1]["recommended_allocation_pct"] > mab["arms"][0]["recommended_allocation_pct"]


def test_webaudit_ssrf_guard_and_all_new_fastapi_endpoints():
    with pytest.raises(ValueError, match="SSRF"):
        validate_public_http_url("http://127.0.0.1:8000/secret", resolve_dns=False)
    with pytest.raises(ValueError, match="SSRF"):
        validate_public_http_url("http://169.254.169.254/latest/meta-data", resolve_dns=False)
    with pytest.raises(ValueError, match="SSRF"):
        validate_public_http_url("http://internal-service.local/api", resolve_dns=False)

    sample_html = """
    <html><head><title>Acme Cloud Product</title>
    <meta name="description" content="Enterprise telemetry"/>
    <script src="https://cdn.segment.com/analytics.js"></script>
    <script>posthog.init('phc_123', { autocapture: true })</script>
    </head><body>
    <a href="/signup">Start Free Trial</a>
    <button>Open Workspace</button>
    </body></html>
    """
    audit = audit_html_instrumentation(url="https://example.com", html=sample_html)
    assert audit["privacy_hygiene"]["autocapture_risk_detected"] is True
    assert audit["privacy_hygiene"]["third_party_tracker_count"] == 2
    assert any(s["event_name"] == "start_free_trial_clicked" for s in audit["candidate_schemas"])

    prev = app.dependency_overrides.get(get_principal)
    app.dependency_overrides[get_principal] = lambda: Principal(
        user_id="usr_ml", workspace_id="ws_1", role="analyst", mfa_verified=True
    )
    try:
        client = TestClient(app)

        assert client.post(
            "/api/v1/instrumentation/audit-site",
            json={"url": "http://127.0.0.1/admin", "html_snapshot": sample_html},
        ).status_code == 400

        res_audit = client.post(
            "/api/v1/instrumentation/audit-site",
            json={"url": "https://example.com", "html_snapshot": sample_html},
        )
        assert res_audit.status_code == 200
        assert res_audit.json()["engine"] == "HawkAudit-Web"

        res_sbg = client.post(
            "/api/v1/analytics/sbg-forecast",
            json={"observed_cohort_sizes": [500, 320, 250, 210], "forecast_periods": 8},
        )
        assert res_sbg.status_code == 200
        assert res_sbg.json()["model_forecast_only"] is True

        res_attr = client.post(
            "/api/v1/experiments/marketing-attribution",
            json={"journeys": [{"path": ["Organic", "Docs"], "conversions": 40, "non_conversions": 80}]},
        )
        assert res_attr.status_code == 200
        assert len(res_attr.json()["channels"]) == 2
    finally:
        if prev is None:
            app.dependency_overrides.pop(get_principal, None)
        else:
            app.dependency_overrides[get_principal] = prev
