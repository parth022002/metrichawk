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

    # Exact Log-Likelihood Ratio G-test & Beta-Binomial Bayes Factor BF_10 (M1: p ~ Uniform(0,1) vs M0: p = p_expected)
    p_exp_t = expected_treatment_pct / 100.0
    p_exp_c = 1.0 - p_exp_t
    obs_c = max(0, control_assigned)
    obs_t = max(0, treatment_assigned)
    g_stat = 0.0
    if obs_c > 0 and exp_c > 0:
        g_stat += 2.0 * obs_c * math.log(obs_c / exp_c)
    if obs_t > 0 and exp_t > 0:
        g_stat += 2.0 * obs_t * math.log(obs_t / exp_t)
    g_p_val = float(stats.chi2.sf(g_stat, df=1))

    # log BF_10 = log Beta(obs_t+1, obs_c+1) - [obs_t*log(p_exp_t) + obs_c*log(p_exp_c)]
    from scipy.special import betaln
    log_m1 = float(betaln(obs_t + 1.0, obs_c + 1.0))
    log_m0 = obs_t * math.log(max(1e-12, p_exp_t)) + obs_c * math.log(max(1e-12, p_exp_c))
    bayes_factor_10 = math.exp(min(50.0, max(-50.0, log_m1 - log_m0)))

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
        "aggregate_g_stat": round(g_stat, 4),
        "aggregate_g_p_value": round(g_p_val, 6),
        "srm_bayes_factor_10": round(bayes_factor_10, 4),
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

    # CACE / Bloom Wald estimator + Fieller-Adjusted 95% CI when contamination is bounded and exposure > 0.10
    cace_lift_pp = None
    cace_se_pp = None
    cace_fieller_low_pp = None
    cace_fieller_high_pp = None
    if not contamination_blocked and r_t > 0.10:
        cace_diff = itt_diff / r_t
        se_itt = math.sqrt((p_c * (1.0 - p_c)) / control_assigned + (p_t * (1.0 - p_t)) / treatment_assigned)
        se_comp = math.sqrt((r_t * (1.0 - r_t)) / treatment_assigned)
        z_crit = float(stats.norm.ppf(1.0 - alpha / 2.0))
        cace_lift_pp = round(cace_diff * 100.0, 3)
        cace_se_pp = round((se_itt / r_t) * 100.0, 3)

        # Fieller theorem confidence bounds accounting for finite treatment exposure compliance variance
        g_denom = (z_crit ** 2) * (se_comp ** 2) / (r_t ** 2)
        if g_denom < 0.99:
            half_root = math.sqrt(max(0.0, (se_itt ** 2) + (cace_diff ** 2) * (se_comp ** 2) - g_denom * (se_itt ** 2)))
            denom_adj = 1.0 - g_denom
            cace_fieller_low_pp = round(((cace_diff - z_crit * (half_root / r_t)) / denom_adj) * 100.0, 3)
            cace_fieller_high_pp = round(((cace_diff + z_crit * (half_root / r_t)) / denom_adj) * 100.0, 3)

    mean_compliance = max(0.05, (r_c + r_t) / 2.0)
    vif = 1.0 / (mean_compliance ** 2)

    return {
        "method": "two_proportion_itt_newcombe_wilson + cace_bloom_fieller",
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
        "cace_fieller_low_pp": cace_fieller_low_pp,
        "cace_fieller_high_pp": cace_fieller_high_pp,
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


def run_hawkvariance_cupac(
    *,
    control_post: list[float],
    treatment_post: list[float],
    control_covariates: list[list[float]],
    treatment_covariates: list[list[float]],
    ridge_alpha: float = 1.0,
    n_folds: int = 5,
    alpha: float = 0.05,
    max_covariate_smd: float = 0.10,
) -> dict[str, Any]:
    """HawkVariance-CUPAC: K-fold cross-fitted Ridge-regularized multi-covariate adjustment.

    Eliminates in-sample regression overfitting while supporting multiple pre-assignment
    covariates simultaneously. Fails closed if any covariate violates |SMD| <= 0.10.
    """
    n_c = len(control_post)
    n_t = len(treatment_post)
    if n_c < 15 or n_t < 15:
        raise ValueError("At least 15 observations per arm are required for K-fold CUPAC")
    if len(control_covariates) != n_c or len(treatment_covariates) != n_t:
        raise ValueError("Covariate matrix row counts must match outcome lengths")

    x_c = np.asarray(control_covariates, dtype=float)
    x_t = np.asarray(treatment_covariates, dtype=float)
    if x_c.ndim != 2 or x_t.ndim != 2 or x_c.shape[1] != x_t.shape[1] or x_c.shape[1] < 1:
        raise ValueError("Covariates must be non-empty 2D matrices with matching feature counts")

    unadjusted = analyze_continuous_welch(control_post, treatment_post, alpha=alpha)
    n_features = x_c.shape[1]
    feature_smds: list[float] = []
    for j in range(n_features):
        var_cj = float(np.var(x_c[:, j], ddof=1))
        var_tj = float(np.var(x_t[:, j], ddof=1))
        sd_j = math.sqrt((var_cj + var_tj) / 2.0)
        smd_j = 0.0 if sd_j == 0.0 else abs(float(np.mean(x_t[:, j])) - float(np.mean(x_c[:, j]))) / sd_j
        feature_smds.append(round(smd_j, 4))

    max_smd = max(feature_smds)
    if max_smd > max_covariate_smd:
        return {
            "method": "HawkVariance-CUPAC-KFold",
            "status": "SUPPRESSED_COVARIATE_IMBALANCE",
            "cupac_applied": False,
            "feature_smds": feature_smds,
            "max_covariate_smd": max_smd,
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    x_all = np.vstack([x_c, x_t])
    y_all = np.concatenate([np.asarray(control_post, dtype=float), np.asarray(treatment_post, dtype=float)])
    n_total = len(y_all)
    var_y = float(np.var(y_all, ddof=1))
    if var_y <= 1e-12:
        return {
            "method": "HawkVariance-CUPAC-KFold",
            "status": "DEGENERATE_OUTCOME",
            "cupac_applied": False,
            "feature_smds": feature_smds,
            "max_covariate_smd": max_smd,
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    # Standardize covariates using full pre-assignment matrix (never peeks at outcomes)
    col_means = np.mean(x_all, axis=0)
    col_stds = np.where(np.std(x_all, axis=0) < 1e-9, 1.0, np.std(x_all, axis=0))
    x_std = (x_all - col_means) / col_stds

    k = max(2, min(n_folds, n_total // 4))
    fold_ids = np.arange(n_total) % k
    oof_preds = np.zeros(n_total, dtype=float)
    eye = np.eye(n_features + 1, dtype=float)
    eye[0, 0] = 0.0  # Do not penalize intercept

    for fold in range(k):
        train_mask = fold_ids != fold
        val_mask = fold_ids == fold
        x_tr = np.column_stack([np.ones(np.sum(train_mask)), x_std[train_mask]])
        x_val = np.column_stack([np.ones(np.sum(val_mask)), x_std[val_mask]])
        y_tr = y_all[train_mask]
        beta = np.linalg.solve(x_tr.T @ x_tr + ridge_alpha * eye, x_tr.T @ y_tr)
        oof_preds[val_mask] = x_val @ beta

    oof_centered = oof_preds - float(np.mean(oof_preds))
    y_adj = y_all - oof_centered
    c_adj = y_adj[:n_c].tolist()
    t_adj = y_adj[n_c:].tolist()
    adjusted = analyze_continuous_welch(c_adj, t_adj, alpha=alpha)

    var_adj = float(np.var(y_adj, ddof=1))
    vr_ratio = max(0.0, min(0.95, 1.0 - (var_adj / var_y)))
    if vr_ratio < 0.01:
        return {
            "method": "HawkVariance-CUPAC-KFold",
            "status": "NO_VARIANCE_SIGNAL",
            "cupac_applied": False,
            "feature_smds": feature_smds,
            "max_covariate_smd": max_smd,
            "variance_reduction_pct": 0.0,
            "effective_sample_multiplier": 1.0,
            "unadjusted": unadjusted,
            "adjusted": unadjusted,
        }

    return {
        "method": "HawkVariance-CUPAC-KFold",
        "status": "APPLIED",
        "cupac_applied": True,
        "folds": k,
        "feature_count": n_features,
        "feature_smds": feature_smds,
        "max_covariate_smd": max_smd,
        "variance_reduction_pct": round(vr_ratio * 100.0, 2),
        "effective_sample_multiplier": round(1.0 / max(0.05, 1.0 - vr_ratio), 2),
        "unadjusted": unadjusted,
        "adjusted": adjusted,
    }


def run_hawkpeek_sequential(
    *,
    checkpoints: list[dict[str, Any]],
    planned_total_per_arm: int,
    alpha: float = 0.05,
    prior_tau_sq: float = 0.0025,
) -> dict[str, Any]:
    """HawkPeek-Alpha: Always-Valid mSPRT supermartingale & Lan-DeMets O'Brien-Fleming monitor.

    Eliminates Type-I peeking inflation across continuous telemetry checkpoints while preserving
    fixed-horizon rigor via an information-fraction O'Brien-Fleming alpha-spending boundary.
    """
    if not checkpoints:
        raise ValueError("At least one cumulative sequential checkpoint is required")
    if planned_total_per_arm < 20:
        raise ValueError("planned_total_per_arm must be >= 20")

    z_alpha = float(stats.norm.ppf(1.0 - alpha / 2.0))
    running_min_p = 1.0
    prev_spent = 0.0
    results: list[dict[str, Any]] = []

    for idx, cp in enumerate(checkpoints):
        n_c = max(1, int(cp["control_n"]))
        n_t = max(1, int(cp["treatment_n"]))
        k_c = max(0, min(n_c, int(cp["control_conversions"])))
        k_t = max(0, min(n_t, int(cp["treatment_conversions"])))
        label = str(cp.get("label", f"Day {idx + 1}"))

        p_c = k_c / n_c
        p_t = k_t / n_t
        diff = p_t - p_c
        sigma_sq = max(1e-8, (p_c * (1.0 - p_c)) / n_c + (p_t * (1.0 - p_t)) / n_t)

        # Johari et al. Gaussian-mixture sequential probability ratio test statistic
        ratio_var = sigma_sq / (sigma_sq + prior_tau_sq)
        exponent = min(80.0, (prior_tau_sq * (diff ** 2)) / (2.0 * sigma_sq * (sigma_sq + prior_tau_sq)))
        lambda_mix = math.sqrt(ratio_var) * math.exp(exponent)
        instant_p = min(1.0, 1.0 / max(1e-12, lambda_mix))
        running_min_p = min(running_min_p, instant_p)

        # Always-Valid confidence sequence half-width at threshold 1/alpha
        av_radius = math.sqrt(
            ((sigma_sq + prior_tau_sq) / prior_tau_sq)
            * sigma_sq
            * max(0.0, math.log((sigma_sq + prior_tau_sq) / (sigma_sq * (alpha ** 2))))
        )

        info_frac = max(0.01, min(1.0, ((n_c + n_t) / 2.0) / planned_total_per_arm))
        obf_cum_alpha = float(2.0 * (1.0 - stats.norm.cdf(z_alpha / math.sqrt(info_frac))))
        incremental_alpha = max(0.0, obf_cum_alpha - prev_spent)
        prev_spent = max(prev_spent, obf_cum_alpha)
        obf_z_boundary = float(stats.norm.ppf(1.0 - obf_cum_alpha / 2.0)) if obf_cum_alpha > 1e-12 else 8.0
        obs_z = abs(diff) / math.sqrt(sigma_sq)

        results.append(
            {
                "label": label,
                "control_n": n_c,
                "treatment_n": n_t,
                "lift_pp": round(diff * 100.0, 3),
                "always_valid_p_value": round(running_min_p, 6),
                "msprt_lambda": round(lambda_mix, 3),
                "always_valid_ci_low_pp": round((diff - av_radius) * 100.0, 3),
                "always_valid_ci_high_pp": round((diff + av_radius) * 100.0, 3),
                "information_fraction": round(info_frac, 3),
                "obf_z_boundary": round(obf_z_boundary, 3),
                "observed_z": round(obs_z, 3),
                "obf_incremental_alpha": round(incremental_alpha, 6),
                "early_signal_crossed": running_min_p < alpha and obs_z >= obf_z_boundary,
            }
        )

    final_row = results[-1]
    return {
        "method": "HawkPeek-Alpha (mSPRT + Lan-DeMets OBF)",
        "alpha": alpha,
        "latest_always_valid_p": final_row["always_valid_p_value"],
        "early_stop_recommended": any(r["early_signal_crossed"] for r in results),
        "checkpoints": results,
    }
