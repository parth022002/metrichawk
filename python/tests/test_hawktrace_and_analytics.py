from datetime import UTC, datetime, timedelta

from metrichawk.analytics.engine import (
    FunnelStepSpec,
    compute_cohort_retention,
    compute_feature_adoption,
    compute_funnel,
)
from metrichawk.quality.hawktrace import (
    classify_event_timeliness,
    compute_schema_diff,
    evaluate_blast_radius,
    scan_payload_pii_values,
)


def test_pii_value_scanner_catches_email_jwt_and_never_echoes_secret():
    secret_email = "private.candidate@example.com"
    secret_jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"
    findings = scan_payload_pii_values({"note": secret_email, "nested": {"auth": secret_jwt}})
    rules = {f.rule for f in findings}
    assert "EMAIL_VALUE_DETECTED" in rules
    assert "JWT_TOKEN_DETECTED" in rules
    for f in findings:
        assert secret_email not in f.redacted_preview
        assert secret_jwt not in f.redacted_preview


def test_timeliness_detects_late_and_future_skew():
    occ = datetime(2026, 12, 1, 10, 0, tzinfo=UTC)
    assert classify_event_timeliness(occ, occ + timedelta(minutes=2))["status"] == "ON_TIME"
    assert classify_event_timeliness(occ, occ + timedelta(hours=30), late_grace_hours=24)["is_late"] is True
    assert classify_event_timeliness(occ, occ - timedelta(minutes=30))["is_future_skewed"] is True


def test_schema_structural_diff_detects_breaking_changes():
    prev = {
        "type": "object",
        "required": ["status"],
        "properties": {
            "status": {"type": "string", "enum": ["completed", "failed"]},
            "duration": {"type": "number"},
        },
    }
    curr = {
        "type": "object",
        "required": ["status", "model_tier"],
        "properties": {
            "status": {"type": "string", "enum": ["completed"]},
            "duration": {"type": "string"},
            "model_tier": {"type": "string"},
        },
    }
    diffs = {d.property_name: d for d in compute_schema_diff(prev, curr)}
    assert diffs["model_tier"].change_type == "ADDED_REQUIRED"
    assert diffs["model_tier"].breaking is True
    assert diffs["duration"].change_type == "TYPE_CHANGED"
    assert diffs["duration"].breaking is True
    assert diffs["status"].change_type == "ENUM_NARROWED"
    assert diffs["status"].breaking is True


def test_blast_radius_propagates_to_metrics_and_experiments():
    report = evaluate_blast_radius(
        event_name="first_analysis_completed",
        issues=[{"event_name": "first_analysis_completed", "code": "MISSING_REQUIRED_PROPERTY", "severity": "high"}],
        metric_dependencies={"met_activation_7d": ["signup_completed", "first_analysis_completed"]},
        experiment_dependencies={
            "exp_onboarding": {"primary_metric_id": "met_activation_7d", "guardrail_metric_ids": []}
        },
    )
    assert report.recommended_gate_action == "BLOCK_DOWNSTREAM"
    assert report.impacted_metric_ids == ["met_activation_7d"]
    assert report.impacted_experiment_ids == ["exp_onboarding"]


def test_funnel_ordered_vs_any_order():
    base = datetime(2026, 12, 1, 10, 0, tzinfo=UTC)
    events = [
        {"user_id": "u1", "event_name": "signup_completed", "occurred_at": base, "event_properties": {}},
        {"user_id": "u1", "event_name": "first_analysis_completed", "occurred_at": base + timedelta(minutes=10), "event_properties": {"status": "completed"}},
        {"user_id": "u1", "event_name": "analysis_results_viewed", "occurred_at": base + timedelta(minutes=12), "event_properties": {}},
        # u2 viewed before analysis (fails strict order, passes any-order)
        {"user_id": "u2", "event_name": "signup_completed", "occurred_at": base, "event_properties": {}},
        {"user_id": "u2", "event_name": "analysis_results_viewed", "occurred_at": base + timedelta(minutes=5), "event_properties": {}},
        {"user_id": "u2", "event_name": "first_analysis_completed", "occurred_at": base + timedelta(minutes=9), "event_properties": {"status": "completed"}},
    ]
    steps = [
        FunnelStepSpec("signup_completed", "Signup"),
        FunnelStepSpec("first_analysis_completed", "Analysis", {"status": "completed"}),
        FunnelStepSpec("analysis_results_viewed", "Viewed"),
    ]
    strict_res = compute_funnel(events, steps, ordered=True)
    any_res = compute_funnel(events, steps, ordered=False)
    assert strict_res["steps"][2]["unique_users"] == 1
    assert any_res["steps"][2]["unique_users"] == 2


def test_cohort_right_censoring_never_zero_fills_incomplete():
    d1 = datetime(2026, 11, 20, 12, 0, tzinfo=UTC)
    d2 = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    as_of = datetime(2026, 12, 5, 12, 0, tzinfo=UTC)
    events = [
        {"user_id": "u_old", "event_name": "signup_completed", "occurred_at": d1},
        {"user_id": "u_old", "event_name": "analysis_results_viewed", "occurred_at": d1 + timedelta(days=7)},
        {"user_id": "u_new", "event_name": "signup_completed", "occurred_at": d2},
    ]
    res = compute_cohort_retention(events, horizons=(0, 1, 7), late_grace_hours=24, mode="exact_day", as_of=as_of)
    old_row, new_row = res["cohorts"]
    assert old_row["cells"][2]["maturity"] == "MATURE"
    assert old_row["cells"][2]["rate_pct"] == 100.0
    assert new_row["cells"][2]["maturity"] == "INCOMPLETE"
    assert new_row["cells"][2]["rate_pct"] is None
    assert res["mature_d7_denominator"] == 1
    assert res["mature_d7_retention_pct"] == 100.0


def test_feature_adoption_small_cell_suppression_and_denominator_separation():
    eligible = {f"u_{i}" for i in range(40)}
    exposed = {f"u_{i}" for i in range(20)}
    active = {f"u_{i}" for i in range(10)}
    res = compute_feature_adoption(
        eligible_units=eligible,
        exposed_units=exposed,
        meaningfully_active_units=active,
        min_cell_size=30,
    )
    assert res["small_cell_suppressed"] is False
    assert res["adoption_among_exposed_pct"] == 50.0
    assert res["adoption_among_eligible_pct"] == 25.0

    small = compute_feature_adoption(
        eligible_units={"u1", "u2"},
        exposed_units={"u1"},
        meaningfully_active_units={"u1"},
        min_cell_size=30,
    )
    assert small["small_cell_suppressed"] is True
    assert small["adoption_among_exposed_pct"] is None
