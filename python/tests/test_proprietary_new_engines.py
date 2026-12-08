import numpy as np
import pytest
from fastapi.testclient import TestClient

from metrichawk.api.main import app
from metrichawk.experiments.statistics import run_hawkvariance_cuped
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.quality.hawkdrift import compute_hawkdrift_psi


def test_hawkvariance_cuped_reduces_variance_on_balanced_correlated_series():
    rng = np.random.default_rng(42)
    c_pre = rng.normal(loc=50.0, scale=12.0, size=120)
    t_pre = rng.normal(loc=50.1, scale=12.0, size=120)
    c_post = 0.85 * c_pre + rng.normal(loc=5.0, scale=3.0, size=120)
    t_post = 0.85 * t_pre + rng.normal(loc=7.4, scale=3.0, size=120)

    res = run_hawkvariance_cuped(
        control_post=c_post.tolist(),
        treatment_post=t_post.tolist(),
        control_pre=c_pre.tolist(),
        treatment_pre=t_pre.tolist(),
    )

    assert res["status"] == "APPLIED"
    assert res["cuped_applied"] is True
    assert res["variance_reduction_pct"] > 70.0
    assert res["effective_sample_multiplier"] > 3.0
    unadj_width = res["unadjusted"]["ci_high"] - res["unadjusted"]["ci_low"]
    adj_width = res["adjusted"]["ci_high"] - res["adjusted"]["ci_low"]
    assert adj_width < unadj_width * 0.6


def test_hawkvariance_cuped_suppresses_adjustment_when_covariate_imbalanced():
    rng = np.random.default_rng(7)
    c_pre = rng.normal(loc=40.0, scale=8.0, size=60)
    # Deliberate pre-assignment shift (SMD > 0.10)
    t_pre = rng.normal(loc=55.0, scale=8.0, size=60)
    c_post = 0.7 * c_pre + rng.normal(loc=4.0, scale=2.0, size=60)
    t_post = 0.7 * t_pre + rng.normal(loc=4.0, scale=2.0, size=60)

    res = run_hawkvariance_cuped(
        control_post=c_post.tolist(),
        treatment_post=t_post.tolist(),
        control_pre=c_pre.tolist(),
        treatment_pre=t_pre.tolist(),
    )

    assert res["status"] == "SUPPRESSED_COVARIATE_IMBALANCE"
    assert res["cuped_applied"] is False
    assert res["covariate_smd"] > 0.10
    assert res["adjusted"] == res["unadjusted"]


def test_hawkdrift_psi_detects_semantic_enum_drift_and_blocks_pii_properties():
    stable = compute_hawkdrift_psi(
        event_name="signup_completed",
        property_name="platform",
        baseline_counts={"web": 620, "mobile_web": 310, "api": 70},
        observed_counts={"web": 610, "mobile_web": 318, "api": 72},
    )
    assert stable["status"] == "STABLE"
    assert stable["psi"] < 0.10
    assert stable["recommended_gate_action"] == "CLEAR"

    drifted = compute_hawkdrift_psi(
        event_name="first_analysis_completed",
        property_name="model_tier",
        baseline_counts={"standard": 720, "pro": 230, "enterprise": 50},
        observed_counts={"standard": 180, "pro": 780, "enterprise": 40},
    )
    assert drifted["status"] == "SIGNIFICANT_DRIFT"
    assert drifted["psi"] >= 0.25
    assert drifted["recommended_gate_action"] == "MARK_PROVISIONAL"
    assert drifted["top_driver"]["category"] in {"standard", "pro"}

    with pytest.raises(ValueError, match="forbidden"):
        compute_hawkdrift_psi(
            event_name="signup_completed",
            property_name="email",
            baseline_counts={"a": 100},
            observed_counts={"a": 100},
        )


def test_cuped_and_property_drift_fastapi_endpoints():
    def _analyst_override():
        return Principal(user_id="usr_analyst", workspace_id="ws_1", role="analyst", mfa_verified=True)

    prev_override = app.dependency_overrides.get(get_principal)
    app.dependency_overrides[get_principal] = _analyst_override
    try:
        client = TestClient(app)

        drift_resp = client.post(
            "/api/v1/instrumentation/property-drift",
            json={
                "event_name": "first_analysis_completed",
                "property_name": "model_tier",
                "baseline_counts": {"standard": 700, "pro": 300},
                "observed_counts": {"standard": 250, "pro": 750},
            },
        )
        assert drift_resp.status_code == 200
        assert drift_resp.json()["status"] == "SIGNIFICANT_DRIFT"

        cuped_resp = client.post(
            "/api/v1/experiments/cuped",
            json={
                "control_pre": [10, 12, 14, 16, 18, 20, 22, 24, 26, 28],
                "treatment_pre": [10.2, 12.1, 13.9, 16.1, 18.0, 19.8, 22.1, 24.0, 25.9, 28.1],
                "control_post": [12, 14, 16, 18, 20, 22, 24, 26, 28, 30],
                "treatment_post": [15, 17, 19, 21, 23, 25, 27, 29, 31, 33],
            },
        )
        assert cuped_resp.status_code == 200
        assert cuped_resp.json()["cuped_applied"] is True
        assert cuped_resp.json()["variance_reduction_pct"] > 90.0

        # Read-only cannot call analytical POST mutation/evaluation checks
        app.dependency_overrides[get_principal] = lambda: Principal(
            user_id="usr_ro", workspace_id="ws_1", role="read_only"
        )
        ro_resp = client.post(
            "/api/v1/instrumentation/property-drift",
            json={
                "event_name": "signup_completed",
                "property_name": "platform",
                "baseline_counts": {"web": 80, "api": 20},
                "observed_counts": {"web": 80, "api": 20},
            },
        )
        assert ro_resp.status_code == 403
    finally:
        if prev_override is None:
            app.dependency_overrides.pop(get_principal, None)
        else:
            app.dependency_overrides[get_principal] = prev_override
