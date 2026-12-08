"""HawkDrift-PSI: categorical & discrete-bucket property distribution drift sentinel.

Detects silent semantic telemetry shifts (e.g., enum skew or duration bucket shifts)
even when incoming events pass 100% of structural JSON Schema checks. Strictly preserves
MetricHawk's zero-PII policy by disallowing high-cardinality direct identifiers or free text.
"""

from __future__ import annotations

import math
from typing import Any

from metrichawk.events.schemas import FORBIDDEN_PROPERTY_NAMES


def compute_hawkdrift_psi(
    *,
    event_name: str,
    property_name: str,
    baseline_counts: dict[str, int],
    observed_counts: dict[str, int],
    min_baseline_events: int = 50,
    smoothing_epsilon: float = 1e-4,
) -> dict[str, Any]:
    """Compute Laplace-smoothed PSI and symmetric JSD (bits) over safe discrete properties."""
    clean_prop = property_name.strip().lower()
    if clean_prop in FORBIDDEN_PROPERTY_NAMES:
        raise ValueError(f"Property '{property_name}' is forbidden by privacy policy and cannot be profiled")

    baseline_total = sum(max(0, int(v)) for v in baseline_counts.values())
    observed_total = sum(max(0, int(v)) for v in observed_counts.values())
    categories = sorted(set(baseline_counts.keys()) | set(observed_counts.keys()))

    if not categories or baseline_total < min_baseline_events or observed_total == 0:
        return {
            "event_name": event_name,
            "property_name": property_name,
            "status": "INSUFFICIENT_BASELINE",
            "recommended_gate_action": "CLEAR",
            "psi": 0.0,
            "js_divergence_bits": 0.0,
            "baseline_total": baseline_total,
            "observed_total": observed_total,
            "top_driver": None,
            "categories": [],
        }

    # Normalize with symmetric Laplace floor so zero-count categories never divide by zero.
    denom_p = baseline_total + smoothing_epsilon * len(categories)
    denom_q = observed_total + smoothing_epsilon * len(categories)

    psi = 0.0
    jsd = 0.0
    breakdown: list[dict[str, Any]] = []

    for cat in categories:
        raw_p = max(0, int(baseline_counts.get(cat, 0)))
        raw_q = max(0, int(observed_counts.get(cat, 0)))
        p = (raw_p + smoothing_epsilon) / denom_p
        q = (raw_q + smoothing_epsilon) / denom_q
        m = 0.5 * (p + q)

        cat_psi = (q - p) * math.log(q / p)
        psi += cat_psi
        jsd += 0.5 * (p * math.log2(p / m) + q * math.log2(q / m))

        breakdown.append(
            {
                "category": cat,
                "baseline_pct": round((raw_p / baseline_total) * 100.0, 2),
                "observed_pct": round((raw_q / observed_total) * 100.0, 2),
                "delta_pp": round(((raw_q / observed_total) - (raw_p / baseline_total)) * 100.0, 2),
                "psi_contribution": round(cat_psi, 5),
            }
        )

    breakdown.sort(key=lambda row: abs(row["delta_pp"]), reverse=True)
    psi_rounded = round(max(0.0, psi), 4)
    jsd_rounded = round(max(0.0, min(1.0, jsd)), 4)

    if psi_rounded >= 0.25:
        status = "SIGNIFICANT_DRIFT"
        gate_action = "MARK_PROVISIONAL"
    elif psi_rounded >= 0.10:
        status = "MODERATE_SHIFT"
        gate_action = "WARN_ONLY"
    else:
        status = "STABLE"
        gate_action = "CLEAR"

    return {
        "event_name": event_name,
        "property_name": property_name,
        "status": status,
        "recommended_gate_action": gate_action,
        "psi": psi_rounded,
        "js_divergence_bits": jsd_rounded,
        "baseline_total": baseline_total,
        "observed_total": observed_total,
        "top_driver": breakdown[0] if breakdown else None,
        "categories": breakdown,
    }
