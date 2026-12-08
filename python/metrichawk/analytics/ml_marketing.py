"""HawkPredict-ML, HawkAttrib-MarkovShapley & HawkBandit-MAB:
Deterministic ML prediction, cohort survival forecasting, and marketing science algorithms.

All models execute over safe numerical/enum telemetry features and aggregate path data,
never consuming direct PII, free text, or host private documents.
"""

from __future__ import annotations

import math
from collections import defaultdict
from itertools import combinations
from typing import Any

import numpy as np
from scipy import optimize

from metrichawk.events.schemas import FORBIDDEN_PROPERTY_NAMES


def _sbg_survival_curve(alpha: float, beta: float, periods: int) -> tuple[list[float], list[float]]:
    """Compute exact Shifted-Beta-Geometric (Fader-Hardie) churn p(t) & survival S(t)."""
    probs: list[float] = []
    surv: list[float] = []
    p1 = alpha / (alpha + beta)
    probs.append(p1)
    s_curr = 1.0 - p1
    surv.append(s_curr)
    for t in range(2, periods + 1):
        p_t = probs[-1] * ((beta + t - 2.0) / (alpha + beta + t - 1.0))
        probs.append(p_t)
        s_curr = max(0.0, s_curr - p_t)
        surv.append(s_curr)
    return probs, surv


def fit_sbg_cohort_forecast(
    *,
    observed_cohort_sizes: list[int],
    forecast_periods: int = 12,
) -> dict[str, Any]:
    """Fit Fader-Hardie Shifted-Beta-Geometric (sBG) retention model via MLE.

    `observed_cohort_sizes` is [N_0, N_1, ..., N_k] where N_0 is initial cohort size
    and N_t (t >= 1) is observed surviving active users at period t.
    Returns explicit model forecast curves marked `model_forecast_only=True`.
    """
    if len(observed_cohort_sizes) < 3 or observed_cohort_sizes[0] <= 0:
        raise ValueError("Provide [N_0, N_1, N_2, ...] with at least 3 periods and positive N_0")

    n0 = int(observed_cohort_sizes[0])
    # Enforce monotonic survival counts for valid sBG likelihood
    cleaned = [n0]
    for raw in observed_cohort_sizes[1:]:
        cleaned.append(max(0, min(cleaned[-1], int(raw))))

    churned = [cleaned[t - 1] - cleaned[t] for t in range(1, len(cleaned))]
    active_end = cleaned[-1]
    k_obs = len(churned)

    def neg_log_lik(params: np.ndarray) -> float:
        alpha, beta = float(params[0]), float(params[1])
        probs, surv = _sbg_survival_curve(alpha, beta, k_obs)
        ll = 0.0
        for t_idx, d_t in enumerate(churned):
            if d_t > 0:
                ll += d_t * math.log(max(1e-12, probs[t_idx]))
        if active_end > 0:
            ll += active_end * math.log(max(1e-12, surv[-1]))
        return -ll

    opt = optimize.minimize(
        neg_log_lik,
        x0=np.array([1.2, 2.8]),
        bounds=[(0.05, 50.0), (0.05, 50.0)],
        method="L-BFGS-B",
    )
    alpha_hat, beta_hat = float(opt.x[0]), float(opt.x[1])
    total_periods = max(k_obs, forecast_periods)
    _, full_surv = _sbg_survival_curve(alpha_hat, beta_hat, total_periods)

    # Analytical expected remaining lifetime up to 36 periods & implied ARPU-free LTV index
    _, surv_36 = _sbg_survival_curve(alpha_hat, beta_hat, 36)
    expected_horizon_periods = 1.0 + sum(surv_36)

    curve = [
        {
            "period": 0,
            "observed_retention_pct": 100.0,
            "forecast_retention_pct": 100.0,
            "state": "Observed",
        }
    ]
    for idx in range(total_periods):
        t = idx + 1
        obs_pct = round((cleaned[t] / n0) * 100.0, 2) if t < len(cleaned) else None
        curve.append(
            {
                "period": t,
                "observed_retention_pct": obs_pct,
                "forecast_retention_pct": round(full_surv[idx] * 100.0, 2),
                "state": "Observed" if obs_pct is not None else "Model Forecast (sBG)",
            }
        )

    return {
        "model": "HawkPredict-sBG (Fader-Hardie MLE)",
        "model_forecast_only": True,
        "alpha_hat": round(alpha_hat, 4),
        "beta_hat": round(beta_hat, 4),
        "expected_retained_periods_36": round(expected_horizon_periods, 2),
        "curve": curve,
    }


def fit_logistic_propensity(
    *,
    feature_names: list[str],
    features: list[list[float]],
    labels: list[int],
    l2_lambda: float = 1.0,
) -> dict[str, Any]:
    """Fit L2-regularized logistic propensity/churn model with calibrated AUC & Brier metrics."""
    for name in feature_names:
        if name.strip().lower() in FORBIDDEN_PROPERTY_NAMES:
            raise ValueError(f"Feature '{name}' violates privacy minimisation policy")
    if len(features) < 20 or len(features) != len(labels):
        raise ValueError("At least 20 paired feature rows and binary labels are required")

    x_raw = np.asarray(features, dtype=float)
    y = np.asarray(labels, dtype=float)
    if x_raw.ndim != 2 or x_raw.shape[1] != len(feature_names):
        raise ValueError("Feature matrix width must match feature_names")
    if len(np.unique(y)) < 2:
        raise ValueError("Both positive (1) and negative (0) outcome labels are required")

    means = np.mean(x_raw, axis=0)
    stds = np.where(np.std(x_raw, axis=0) < 1e-9, 1.0, np.std(x_raw, axis=0))
    x_std = (x_raw - means) / stds
    n, d = x_std.shape

    def loss_and_grad(w: np.ndarray) -> tuple[float, np.ndarray]:
        bias = w[0]
        coef = w[1:]
        logits = np.clip(bias + x_std @ coef, -30.0, 30.0)
        probs = 1.0 / (1.0 + np.exp(-logits))
        eps = 1e-12
        bce = -np.mean(y * np.log(probs + eps) + (1.0 - y) * np.log(1.0 - probs + eps))
        reg = 0.5 * (l2_lambda / n) * float(np.sum(coef ** 2))
        err = (probs - y) / n
        grad_b = float(np.sum(err))
        grad_c = (x_std.T @ err) + (l2_lambda / n) * coef
        return float(bce + reg), np.concatenate([[grad_b], grad_c])

    res = optimize.minimize(
        loss_and_grad,
        x0=np.zeros(d + 1, dtype=float),
        jac=True,
        method="L-BFGS-B",
    )
    w_hat = res.x
    logits = np.clip(w_hat[0] + x_std @ w_hat[1:], -30.0, 30.0)
    probs = 1.0 / (1.0 + np.exp(-logits))

    brier = float(np.mean((probs - y) ** 2))
    eps = 1e-12
    log_loss = float(-np.mean(y * np.log(probs + eps) + (1.0 - y) * np.log(1.0 - probs + eps)))

    # Mann-Whitney U statistic for exact ROC-AUC
    pos_scores = probs[y == 1.0]
    neg_scores = probs[y == 0.0]
    auc_num = float(np.sum((pos_scores[:, None] > neg_scores[None, :]).astype(float) + 0.5 * (pos_scores[:, None] == neg_scores[None, :]).astype(float)))
    roc_auc = auc_num / max(1.0, len(pos_scores) * len(neg_scores))

    attributions = [
        {
            "feature": feature_names[idx],
            "standardized_log_odds": round(float(w_hat[idx + 1]), 4),
            "odds_ratio": round(math.exp(max(-10.0, min(10.0, float(w_hat[idx + 1])))), 3),
        }
        for idx in range(d)
    ]
    attributions.sort(key=lambda item: abs(item["standardized_log_odds"]), reverse=True)

    return {
        "model": "HawkPredict-L2Logistic",
        "sample_count": int(n),
        "positive_rate": round(float(np.mean(y)), 4),
        "roc_auc": round(roc_auc, 4),
        "brier_score": round(brier, 4),
        "log_loss": round(log_loss, 4),
        "intercept": round(float(w_hat[0]), 4),
        "feature_attributions": attributions,
    }


def compute_markov_shapley_attribution(
    *,
    journeys: list[dict[str, Any]],
    markov_blend_lambda: float = 0.55,
    channel_reliability_weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    """HawkAttrib-MarkovShapley: Absorbing Markov Removal Effect + Shapley Hybrid Attribution.

    `journeys` contains items like {"path": ["Organic", "Docs"], "conversions": 42, "non_conversions": 180}.
    Incorporates optional `HawkTrace` reliability weights w_c in (0, 1] per channel.
    """
    if not journeys:
        raise ValueError("At least one aggregated journey path record is required")

    channels_set: set[str] = set()
    transitions: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    coalition_conv: dict[frozenset[str], float] = defaultdict(float)
    coalition_tot: dict[frozenset[str], float] = defaultdict(float)

    total_conversions = 0.0
    for row in journeys:
        path = [str(c).strip() for c in (row.get("path") or []) if str(c).strip()]
        conv = max(0.0, float(row.get("conversions", 0)))
        non_conv = max(0.0, float(row.get("non_conversions", 0)))
        weight = conv + non_conv
        if not path or weight <= 0:
            continue
        total_conversions += conv
        for ch in path:
            channels_set.add(ch)

        seq = ["(start)", *path]
        for a, b in zip(seq[:-1], seq[1:], strict=True):
            transitions[a][b] += weight
        last = path[-1]
        if conv > 0:
            transitions[last]["(conversion)"] += conv
        if non_conv > 0:
            transitions[last]["(null)"] += non_conv

        ch_set = frozenset(path)
        coalition_conv[ch_set] += conv
        coalition_tot[ch_set] += weight

    channels = sorted(channels_set)
    if not channels or total_conversions <= 0:
        raise ValueError("Journeys must contain at least one channel and positive conversions")

    transient = ["(start)", *channels]
    t_idx = {s: i for i, s in enumerate(transient)}
    n_t = len(transient)

    def solve_conversion_prob(blocked_channel: str | None = None) -> float:
        q_mat = np.zeros((n_t, n_t), dtype=float)
        r_conv = np.zeros(n_t, dtype=float)
        for src in transient:
            if blocked_channel and src == blocked_channel:
                continue
            out = transitions.get(src, {})
            row_sum = sum(out.values())
            if row_sum <= 0:
                continue
            i = t_idx[src]
            for dst, cnt in out.items():
                if blocked_channel and dst == blocked_channel:
                    # Dropping blocked channel redirects its incoming flow to absorbing (null)
                    continue
                prob = cnt / row_sum
                if dst == "(conversion)":
                    r_conv[i] += prob
                elif dst in t_idx:
                    q_mat[i, t_idx[dst]] += prob
        ident = np.eye(n_t, dtype=float)
        try:
            fundamental = np.linalg.solve(ident - q_mat, r_conv)
        except np.linalg.LinAlgError:
            fundamental = np.linalg.lstsq(ident - q_mat, r_conv, rcond=None)[0]
        return float(max(0.0, min(1.0, fundamental[0])))

    base_prob = solve_conversion_prob(None)
    removal_effects: dict[str, float] = {}
    for ch in channels:
        p_without = solve_conversion_prob(ch)
        removal_effects[ch] = max(0.0, base_prob - p_without)
    sum_rem = max(1e-12, sum(removal_effects.values()))
    markov_shares = {ch: removal_effects[ch] / sum_rem for ch in channels}

    # Coalition characteristic function v(S) = conversions among paths subset of S (capped <= 8 channels exact)
    active_for_shapley = channels[:8]
    n_sh = len(active_for_shapley)

    def coalition_value(subset: frozenset[str]) -> float:
        if not subset:
            return 0.0
        return sum(val for c_set, val in coalition_conv.items() if c_set.issubset(subset))

    shapley_raw: dict[str, float] = {ch: 0.0 for ch in channels}
    fact_n = math.factorial(n_sh)
    all_sh = set(active_for_shapley)
    for ch in active_for_shapley:
        others = sorted(all_sh - {ch})
        phi = 0.0
        for r_len in range(len(others) + 1):
            coef = (math.factorial(r_len) * math.factorial(n_sh - r_len - 1)) / fact_n
            for comb in combinations(others, r_len):
                s_set = frozenset(comb)
                phi += coef * (coalition_value(s_set | {ch}) - coalition_value(s_set))
        shapley_raw[ch] = max(0.0, phi)

    sum_sh = max(1e-12, sum(shapley_raw.values()))
    shapley_shares = {ch: shapley_raw[ch] / sum_sh for ch in channels}

    lam = max(0.0, min(1.0, markov_blend_lambda))
    rel_weights = channel_reliability_weights or {}
    blended_raw = {
        ch: max(0.05, min(1.0, float(rel_weights.get(ch, 1.0)))) * (lam * markov_shares[ch] + (1.0 - lam) * shapley_shares[ch])
        for ch in channels
    }
    sum_blend = max(1e-12, sum(blended_raw.values()))

    breakdown = []
    for ch in channels:
        hybrid_share = blended_raw[ch] / sum_blend
        breakdown.append(
            {
                "channel": ch,
                "markov_removal_pct": round(markov_shares[ch] * 100.0, 2),
                "shapley_pct": round(shapley_shares[ch] * 100.0, 2),
                "hybrid_share_pct": round(hybrid_share * 100.0, 2),
                "attributed_conversions": round(total_conversions * hybrid_share, 2),
                "hawktrace_reliability_weight": round(max(0.05, min(1.0, float(rel_weights.get(ch, 1.0)))), 2),
            }
        )
    breakdown.sort(key=lambda item: item["hybrid_share_pct"], reverse=True)

    return {
        "model": "HawkAttrib-MarkovShapley",
        "baseline_conversion_prob_pct": round(base_prob * 100.0, 3),
        "total_conversions": round(total_conversions, 2),
        "markov_blend_lambda": lam,
        "channels": breakdown,
    }


def compute_bandit_allocation(
    *,
    arms: list[dict[str, Any]],
    min_guardrail_floor: float = 0.10,
    ucb_exploration_c: float = 1.25,
    thompson_samples: int = 2000,
    seed: int = 42,
) -> dict[str, Any]:
    """HawkBandit-MAB: Beta-Bernoulli Thompson Sampling + UCB1-Tuned with causal floor.

    Balances exploration vs exploitation while enforcing `min_guardrail_floor` (e.g. 10%)
    so causal baseline estimation never collapses to zero.
    """
    if len(arms) < 2:
        raise ValueError("At least 2 arms are required for bandit allocation")
    if min_guardrail_floor * len(arms) >= 0.99:
        raise ValueError("min_guardrail_floor * len(arms) must remain strictly below 1.0")

    rng = np.random.default_rng(seed)
    total_pulls = max(1, sum(max(1, int(a["trials"])) for a in arms))
    draws = []
    arm_rows = []

    for arm in arms:
        trials = max(1, int(arm["trials"]))
        conv = max(0, min(trials, int(arm["conversions"])))
        alpha_post = 1.0 + conv
        beta_post = 1.0 + (trials - conv)
        mean_rate = conv / trials
        var_est = mean_rate * (1.0 - mean_rate)
        v_bound = var_est + math.sqrt((2.0 * math.log(total_pulls + 1.0)) / trials)
        ucb_tuned = mean_rate + ucb_exploration_c * math.sqrt((math.log(total_pulls + 1.0) / trials) * min(0.25, v_bound))
        draws.append(rng.beta(alpha_post, beta_post, size=thompson_samples))
        arm_rows.append(
            {
                "name": str(arm["name"]),
                "trials": trials,
                "conversions": conv,
                "observed_rate_pct": round(mean_rate * 100.0, 2),
                "ucb_tuned_score": round(ucb_tuned, 4),
            }
        )

    draw_matrix = np.vstack(draws)
    winners = np.argmax(draw_matrix, axis=0)
    win_probs = [float(np.mean(winners == i)) for i in range(len(arms))]

    remaining_mass = 1.0 - min_guardrail_floor * len(arms)
    for idx, row in enumerate(arm_rows):
        alloc = min_guardrail_floor + remaining_mass * win_probs[idx]
        row["thompson_win_prob_pct"] = round(win_probs[idx] * 100.0, 2)
        row["recommended_allocation_pct"] = round(alloc * 100.0, 2)

    return {
        "model": "HawkBandit-MAB (Thompson + UCB1-Tuned)",
        "min_guardrail_floor_pct": round(min_guardrail_floor * 100.0, 1),
        "arms": arm_rows,
    }
