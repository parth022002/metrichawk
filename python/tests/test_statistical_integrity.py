import random

from metrichawk.experiments.assignment import assign_variant_hmac, detect_exposure_anomalies
from metrichawk.experiments.statistics import (
    DailyStratumInput,
    analyze_binary_itt_cace,
    analyze_continuous_welch,
    plan_sample_size_with_dilution,
    run_hawkguard_srm_plus,
)


def test_hmac_assignment_is_deterministic_and_balanced():
    alloc = {"control": 50, "treatment": 50}
    salt = "unit_test_secret_salt_123"
    v1 = assign_variant_hmac(experiment_id="exp_1", subject_key="usr_42", allocation=alloc, salt=salt)
    v2 = assign_variant_hmac(experiment_id="exp_1", subject_key="usr_42", allocation=alloc, salt=salt)
    assert v1 == v2

    counts = {"control": 0, "treatment": 0}
    for i in range(2000):
        arm = assign_variant_hmac(experiment_id="exp_1", subject_key=f"usr_{i}", allocation=alloc, salt=salt)
        counts[arm] += 1
    assert 900 <= counts["control"] <= 1100


def test_exposure_anomaly_detection_flags_dual_and_unassigned_exposure():
    assignments = [("u1", "control"), ("u2", "treatment"), ("u3", "control")]
    exposures = [("u1", "control"), ("u2", "treatment"), ("u2", "control"), ("u4", "treatment")]
    res = detect_exposure_anomalies(assignments, exposures)
    assert res["dual_exposed_count"] == 1
    assert res["unassigned_exposed_count"] == 1
    assert "u2" in res["quarantined_subjects"]


def test_canceling_daily_srm_caught_by_hawkguard_srm_plus():
    # Overall 1000 vs 1000 looks 50/50, but Day 1 & Day 2 had severe opposite bugs!
    strata = [
        DailyStratumInput("2026-12-01", control_assigned=650, treatment_assigned=350),
        DailyStratumInput("2026-12-02", control_assigned=350, treatment_assigned=650),
    ]
    res = run_hawkguard_srm_plus(
        control_assigned=1000,
        treatment_assigned=1000,
        strata=strata,
        covariates=[{"trait": "platform", "smd": 0.02}],
    )
    assert res["aggregate_passed"] is True
    assert res["temporal_drift_detected"] is True
    assert res["status"] == "BLOCKED"


def test_power_planner_inflates_by_dilution_vif():
    naive = plan_sample_size_with_dilution(baseline_rate=0.30, absolute_mde=0.03, expected_exposure_rate=1.0)
    diluted = plan_sample_size_with_dilution(baseline_rate=0.30, absolute_mde=0.03, expected_exposure_rate=0.5)
    assert diluted["variance_inflation_factor"] == 4.0
    assert diluted["dilution_adjusted_per_arm"] >= naive["naive_per_arm"] * 4 - 4


def test_binary_itt_cace_recovers_known_effect_and_blocks_contamination():
    # Known true treatment lift among 80% compliers is +10 pp -> +8 pp ITT lift
    res = analyze_binary_itt_cace(
        control_assigned=4000,
        control_exposed=3200,
        control_outcomes=1200,  # 30%
        treatment_assigned=4000,
        treatment_exposed=3200,  # r_t = 0.80
        treatment_outcomes=1520,  # 38% (+8.0 pp ITT -> ~+10.0 pp CACE)
        dual_exposed_count=2,
    )
    assert res["contamination_blocked"] is False
    assert abs(res["itt_absolute_lift_pp"] - 8.0) < 0.01
    assert abs(res["cace_lift_pp"] - 10.0) < 0.01
    assert res["itt_p_value"] < 0.0001

    contaminated = analyze_binary_itt_cace(
        control_assigned=1000,
        control_exposed=900,
        control_outcomes=300,
        treatment_assigned=1000,
        treatment_exposed=900,
        treatment_outcomes=350,
        dual_exposed_count=40,  # 2% > 0.5% threshold
    )
    assert contaminated["contamination_blocked"] is True
    assert contaminated["cace_lift_pp"] is None


def test_aa_null_simulation_false_positive_calibration():
    rng = random.Random(2026)
    false_positives = 0
    runs = 200
    for _ in range(runs):
        c_out = sum(1 for _ in range(500) if rng.random() < 0.30)
        t_out = sum(1 for _ in range(500) if rng.random() < 0.30)
        res = analyze_binary_itt_cace(
            control_assigned=500,
            control_exposed=500,
            control_outcomes=c_out,
            treatment_assigned=500,
            treatment_exposed=500,
            treatment_outcomes=t_out,
        )
        if res["itt_p_value"] < 0.05:
            false_positives += 1
    assert false_positives <= 20  # <= 10% tolerance on 200 Monte Carlo A/A runs at alpha=0.05


def test_welch_continuous_analysis():
    c = [10.0, 11.0, 9.5, 10.5, 10.2] * 20
    t = [12.0, 13.0, 11.5, 12.5, 12.2] * 20
    res = analyze_continuous_welch(c, t)
    assert abs(res["difference"] - 2.0) < 1e-4
    assert res["p_value"] < 0.0001
