"""HawkGuard-SRM++ and HawkGate-ITT statistical engine backed by SciPy & Statsmodels.

Supports:
- Aggregate SRM chi-square goodness-of-fit (p < 0.001)
- Stratified temporal SRM decomposition with Bonferroni-Holm step-down correction
- Pre-assignment covariate balance Standardized Mean Difference (SMD)
- Sample size & dilution VIF planning via statsmodels NormalIndPower
- Binary (Newcombe-Wilson / two-proportion Z) and continuous (Welch t) ITT analysis
- Complier Average Causal Effect (CACE / Bloom estimator) + Delta-method SE
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
from scipy import stats
from statsmodels.stats.multitest import multipletests
from statsmodels.stats.power import NormalIndPower
from statsmodels.stats.proportion import confint_proportions_2indep, proportions_ztest


@dataclass(frozen=True)
class DailyStratumInput:
    date: str
    control_assigned: int
    treatment_assigned: int


def plan_sample_size_with_dilution(
    *,
    baseline_rate: float,
    absolute_mde: float,
    alpha: float = 0.05,
    power: float = 0.80,
    ratio: float = 1.0,
    expected_exposure_rate: float = 1.0,
) -> dict[str, Any]:
    """Compute naive and dilution-adjusted (VIF = 1/r^2) sample size per arm using statsmodels."""
    if not (0.0 < baseline_rate < 1.0):
        raise ValueError("baseline_rate must be between 0 and 1")
    if absolute_mde == 0 or not (0.0 < baseline_rate + absolute_mde < 1.0):
        raise ValueError("baseline_rate + absolute_mde must lie in (0, 1)")
    if not (0.0 < alpha < 1.0) or not (0.0 < power < 1.0):
        raise ValueError("alpha and power must lie in (0, 1)")
    if not (0.05 <= expected_exposure_rate <= 1.0):
        raise ValueError("expected_exposure_rate must lie in [0.05, 1.0]")

    p1 = baseline_rate
    p2 = baseline_rate + absolute_mde
    # Cohen's h effect size for two independent proportions
    effect_size = 2.0 * (math.asin(math.sqrt(p2)) - math.asin(math.sqrt(p1)))
    power_calc = NormalIndPower()
    naive_n = math.ceil(
        power_calc.solve_power(effect_size=abs(effect_size), power=power, alpha=alpha, ratio=ratio, alternative="two-sided")
    )
    vif = 1.0 / (expected_exposure_rate ** 2)
    adjusted_n = math.ceil(naive_n * vif)
    return {
        "naive_per_arm": naive_n,
        "expected_exposure_rate": expected_exposure_rate,
        "variance_inflation_factor": round(vif, 3),
        "dilution_adjusted_per_arm": adjusted_n,
        "method": "statsmodels.NormalIndPower + HawkGate-VIF",
    }


def run_hawkguard_srm_plus(
    *,
    control_assigned: int,
    treatment_assigned: int,
    expected_control_pct: float = 50.0,
    expected_treatment_pct: float = 50.0,
    strata: list[DailyStratumInput] | None = None,
    covariates: list[dict[str, float | str]] | None = None,
    srm_alpha: float = 0.001,
    stratum_holm_alpha: float = 0.01,
) -> dict[str, Any]:
    """Run aggregate SRM, stratified temporal Bonferroni-Holm SRM, and covariate SMD check."""
    if abs((expected_control_pct + expected_treatment_pct) - 100.0) > 1e-6:
        raise ValueError("Expected allocations must sum to 100%")

    total = control_assigned + treatment_assigned
    if total <= 0:
        return {
            "status": "NOT_RUN",
            "aggregate_chi2": None,
            "aggregate_p_value": None,
            "aggregate_passed": False,
            "temporal_drift_detected": False,
            "strata": [],
            "max_covariate_smd": 0.0,
            "covariate_balanced": True,
        }

    exp_c = total * (expected_control_pct / 100.0)
    exp_t = total * (expected_treatment_pct / 100.0)
    chi2_res = stats.chisquare(f_obs=[control_assigned, treatment_assigned], f_exp=[exp_c, exp_t])
    agg_chi2 = float(chi2_res.statistic)
    agg_p = float(chi2_res.pvalue)
    agg_passed = agg_p >= srm_alpha

    stratum_rows = []
    raw_p_values = []
    valid_indices = []

    for idx, s in enumerate(strata or []):
        n_s = s.control_assigned + s.treatment_assigned
        if n_s <= 0:
            stratum_rows.append(
                {
                    "date": s.date,
                    "control_assigned": 0,
                    "treatment_assigned": 0,
                    "observed_treatment_pct": 0.0,
                    "chi2": 0.0,
                    "raw_p_value": 1.0,
                    "holm_adjusted_p_value": 1.0,
                    "flagged": False,
                }
            )
            continue
        se_c = n_s * (expected_control_pct / 100.0)
        se_t = n_s * (expected_treatment_pct / 100.0)
        s_res = stats.chisquare(f_obs=[s.control_assigned, s.treatment_assigned], f_exp=[se_c, se_t])
        raw_p = float(s_res.pvalue)
        raw_p_values.append(raw_p)
        valid_indices.append(len(stratum_rows))
        stratum_rows.append(
            {
                "date": s.date,
                "control_assigned": s.control_assigned,
                "treatment_assigned": s.treatment_assigned,
                "observed_treatment_pct": round((s.treatment_assigned / n_s) * 100.0, 2),
                "chi2": round(float(s_res.statistic), 4),
                "raw_p_value": round(raw_p, 6),
                "holm_adjusted_p_value": 1.0,
                "flagged": False,
            }
        )

    if raw_p_values:
        _, adj_p, _, _ = multipletests(raw_p_values, alpha=stratum_holm_alpha, method="holm")
        for pos, row_idx in enumerate(valid_indices):
            adj_val = float(adj_p[pos])
            stratum_rows[row_idx]["holm_adjusted_p_value"] = round(adj_val, 6)
            stratum_rows[row_idx]["flagged"] = adj_val < stratum_holm_alpha

    temporal_drift = any(r["flagged"] for r in stratum_rows)

    max_smd = 0.0
    for cov in covariates or []:
        max_smd = max(max_smd, abs(float(cov.get("smd", 0.0))))
    covariate_balanced = max_smd <= 0.10

    if not agg_passed or temporal_drift:
        status = "BLOCKED"
    elif not covariate_balanced:
        status = "WARNING"
    else:
        status = "PASS"

    return {
        "status": status,
        "aggregate_chi2": round(agg_chi2, 4),
        "aggregate_p_value": round(agg_p, 6),
        "aggregate_passed": agg_passed,
        "temporal_drift_detected": temporal_drift,
        "strata": stratum_rows,
        "max_covariate_smd": round(max_smd, 4),
        "covariate_balanced": covariate_balanced,
    }


def analyze_binary_itt_cace(
    *,
    control_assigned: int,
    control_exposed: int,
    control_outcomes: int,
    treatment_assigned: int,
    treatment_exposed: int,
    treatment_outcomes: int,
    dual_exposed_count: int = 0,
    alpha: float = 0.05,
    max_contamination_rate: float = 0.005,
) -> dict[str, Any]:
    """HawkGate-ITT binary fixed-horizon analysis using Newcombe-Wilson CI & CACE Bloom estimator."""
    if control_assigned <= 0 or treatment_assigned <= 0:
        raise ValueError("Both control and treatment must have positive assigned counts")
    if control_outcomes > control_assigned or treatment_outcomes > treatment_assigned:
        raise ValueError("Outcomes cannot exceed assigned counts")

    total_assigned = control_assigned + treatment_assigned
    contamination_rate = dual_exposed_count / total_assigned
    contamination_blocked = contamination_rate > max_contamination_rate

    # Exposure compliance & asymmetry test
    r_c = control_exposed / control_assigned
    r_t = treatment_exposed / treatment_assigned
    _, exp_asym_p = proportions_ztest([treatment_exposed, control_exposed], [treatment_assigned, control_assigned])

    # Primary Intention-to-Treat (ITT) difference in proportions + Newcombe 95% CI
    p_c = control_outcomes / control_assigned
    p_t = treatment_outcomes / treatment_assigned
    itt_diff = p_t - p_c
    _, itt_p = proportions_ztest([treatment_outcomes, control_outcomes], [treatment_assigned, control_assigned])
    ci_low, ci_high = confint_proportions_2indep(
        count1=treatment_outcomes,
        nobs1=treatment_assigned,
        count2=control_outcomes,
        nobs2=control_assigned,
        method="newcomb",
        alpha=alpha,
    )

    # CACE / Bloom Wald estimator when contamination is bounded and treatment exposure rate > 0.1
    cace_lift_pp = None
    cace_se_pp = None
    if not contamination_blocked and r_t > 0.10:
        cace_diff = itt_diff / r_t
        se_itt = math.sqrt((p_c * (1.0 - p_c)) / control_assigned + (p_t * (1.0 - p_t)) / treatment_assigned)
        # First-order Delta-method approximation treating r_t with high precision
        cace_lift_pp = round(cace_diff * 100.0, 3)
        cace_se_pp = round((se_itt / r_t) * 100.0, 3)

    mean_compliance = max(0.05, (r_c + r_t) / 2.0)
    vif = 1.0 / (mean_compliance ** 2)

    return {
        "method": "two_proportion_itt_newcombe_wilson + cace_bloom",
        "alpha": alpha,
        "control_rate_pct": round(p_c * 100.0, 3),
        "treatment_rate_pct": round(p_t * 100.0, 3),
        "itt_absolute_lift_pp": round(itt_diff * 100.0, 3),
        "itt_ci_low_pp": round(float(ci_low) * 100.0, 3),
        "itt_ci_high_pp": round(float(ci_high) * 100.0, 3),
        "itt_p_value": round(float(itt_p), 6),
        "control_dilution_pct": round((1.0 - r_c) * 100.0, 2),
        "treatment_dilution_pct": round((1.0 - r_t) * 100.0, 2),
        "contamination_rate_pct": round(contamination_rate * 100.0, 4),
        "contamination_blocked": contamination_blocked,
        "exposure_asymmetry_p_value": round(float(exp_asym_p), 6),
        "cace_lift_pp": cace_lift_pp,
        "cace_se_pp": cace_se_pp,
        "variance_inflation_factor": round(vif, 3),
    }


def analyze_continuous_welch(
    control_values: list[float],
    treatment_values: list[float],
    *,
    alpha: float = 0.05,
) -> dict[str, Any]:
    """Fixed-horizon continuous outcome analysis via Welch's unequal-variance t-test."""
    if len(control_values) < 2 or len(treatment_values) < 2:
        raise ValueError("At least 2 observations per arm required for Welch t-test")

    c_arr = np.asarray(control_values, dtype=float)
    t_arr = np.asarray(treatment_values, dtype=float)
    t_stat, p_val = stats.ttest_ind(t_arr, c_arr, equal_var=False)

    mean_c = float(np.mean(c_arr))
    mean_t = float(np.mean(t_arr))
    var_c = float(np.var(c_arr, ddof=1))
    var_t = float(np.var(t_arr, ddof=1))
    n_c = len(c_arr)
    n_t = len(t_arr)

    se = math.sqrt(var_c / n_c + var_t / n_t)
    # Welch-Satterthwaite degrees of freedom
    num_df = (var_c / n_c + var_t / n_t) ** 2
    den_df = ((var_c / n_c) ** 2) / (n_c - 1) + ((var_t / n_t) ** 2) / (n_t - 1)
    df = num_df / max(1e-12, den_df)
    t_crit = float(stats.t.ppf(1.0 - alpha / 2.0, df))
    diff = mean_t - mean_c

    return {
        "method": "welch_t_test_satterthwaite",
        "alpha": alpha,
        "control_mean": round(mean_c, 4),
        "treatment_mean": round(mean_t, 4),
        "difference": round(diff, 4),
        "ci_low": round(diff - t_crit * se, 4),
        "ci_high": round(diff + t_crit * se, 4),
        "t_stat": round(float(t_stat), 4),
        "df": round(df, 2),
        "p_value": round(float(p_val), 6),
    }


def compute_covariate_balance(covariates: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Compute Standardized Mean Difference (SMD) across arms for pre-assignment covariates."""
    results: list[dict[str, Any]] = []
    for cov in covariates:
        name = str(cov.get("name", "covariate"))
        c_vals = [float(v) for v in (cov.get("control_values") or [])]
        t_vals = [float(v) for v in (cov.get("treatment_values") or [])]
        if len(c_vals) < 2 or len(t_vals) < 2:
            results.append({"name": name, "smd": 0.0, "balanced": True, "sample_count": len(c_vals) + len(t_vals)})
            continue
        mean_c = float(np.mean(c_vals))
        mean_t = float(np.mean(t_vals))
        var_c = float(np.var(c_vals, ddof=1))
        var_t = float(np.var(t_vals, ddof=1))
        pooled_sd = math.sqrt((var_c + var_t) / 2.0)
        smd = 0.0 if pooled_sd == 0.0 else (mean_t - mean_c) / pooled_sd
        results.append(
            {
                "name": name,
                "smd": round(abs(smd), 4),
                "signed_smd": round(smd, 4),
                "balanced": abs(smd) <= 0.10,
                "sample_count": len(c_vals) + len(t_vals),
            }
        )
    return results


def run_hawkvariance_cuped(
    *,
    control_post: list[float],
    treatment_post: list[float],
    control_pre: list[float],
    treatment_pre: list[float],
    alpha: float = 0.05,
    max_covariate_smd: float = 0.10,
    min_correlation: float = 0.05,
) -> dict[str, Any]:
    """HawkVariance-CUPED: safety-gated pre-exposure covariate variance reduction.

    Computes optimal pooled theta = Cov(Y, X) / Var(X), adjusts post-assignment outcomes
    only when pre-assignment covariate SMD <= max_covariate_smd and |rho| >= min_correlation,
    and falls back fail-closed to unadjusted Welch ITT otherwise.
    """
    if len(control_post) != len(control_pre) or len(treatment_post) != len(treatment_pre):
        raise ValueError("Pre-exposure covariate arrays must match post-assignment outcome array lengths")
    if len(control_post) < 10 or len(treatment_post) < 10:
        raise ValueError("At least 10 observations per arm are required for HawkVariance-CUPED")
    if not (0.0 < alpha < 1.0):
        raise ValueError("alpha must lie in (0, 1)")

    unadjusted = analyze_continuous_welch(control_post, treatment_post, alpha=alpha)

    c_pre = np.asarray(control_pre, dtype=float)
    t_pre = np.asarray(treatment_pre, dtype=float)
    c_post = np.asarray(control_post, dtype=float)
    t_post = np.asarray(treatment_post, dtype=float)

    pre_var_c = float(np.var(c_pre, ddof=1))
    pre_var_t = float(np.var(t_pre, ddof=1))
    pooled_pre_sd = math.sqrt((pre_var_c + pre_var_t) / 2.0)
    covariate_smd = 0.0 if pooled_pre_sd == 0.0 else abs(float(np.mean(t_pre)) - float(np.mean(c_pre))) / pooled_pre_sd

    pooled_pre = np.concatenate([c_pre, t_pre])
    pooled_post = np.concatenate([c_post, t_post])
    var_x = float(np.var(pooled_pre, ddof=1))
    var_y = float(np.var(pooled_post, ddof=1))

    if var_x <= 1e-12 or var_y <= 1e-12:
        return {
            "method": "HawkVariance-CUPED",
            "status": "SUPPRESSED_DEGENERATE_COVARIATE",
            "cuped_applied": False,
            "covariate_smd": round(covariate_smd, 4),
            "theta": 0.0,
            "pearson_r": 0.0,
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    cov_xy = float(np.cov(pooled_post, pooled_pre, ddof=1)[0, 1])
    theta = cov_xy / var_x
    pearson_r = cov_xy / math.sqrt(var_x * var_y)

    if covariate_smd > max_covariate_smd:
        return {
            "method": "HawkVariance-CUPED",
            "status": "SUPPRESSED_COVARIATE_IMBALANCE",
            "cuped_applied": False,
            "covariate_smd": round(covariate_smd, 4),
            "theta": round(theta, 6),
            "pearson_r": round(pearson_r, 4),
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    if abs(pearson_r) < min_correlation:
        return {
            "method": "HawkVariance-CUPED",
            "status": "NO_VARIANCE_SIGNAL",
            "cuped_applied": False,
            "covariate_smd": round(covariate_smd, 4),
            "theta": round(theta, 6),
            "pearson_r": round(pearson_r, 4),
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    mean_pre = float(np.mean(pooled_pre))
    c_adj = (c_post - theta * (c_pre - mean_pre)).tolist()
    t_adj = (t_post - theta * (t_pre - mean_pre)).tolist()
    adjusted = analyze_continuous_welch(c_adj, t_adj, alpha=alpha)

    pooled_adj = np.asarray(c_adj + t_adj, dtype=float)
    var_adj = float(np.var(pooled_adj, ddof=1))
    vr_ratio = max(0.0, min(0.95, 1.0 - (var_adj / var_y)))
    multiplier = 1.0 / max(0.05, 1.0 - vr_ratio)

    return {
        "method": "HawkVariance-CUPED",
        "status": "APPLIED",
        "cuped_applied": True,
        "covariate_smd": round(covariate_smd, 4),
        "theta": round(theta, 6),
        "pearson_r": round(pearson_r, 4),
        "variance_reduction_pct": round(vr_ratio * 100.0, 2),
        "effective_sample_multiplier": round(multiplier, 2),
        "unadjusted": unadjusted,
        "adjusted": adjusted,
    }
