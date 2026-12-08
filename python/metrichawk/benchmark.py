"""Deterministic performance & scalability benchmark for MetricHawk analytics and ingestion gates."""

from __future__ import annotations

import time
from datetime import UTC, datetime, timedelta
from typing import Any

from metrichawk.analytics.engine import (
    FunnelStepSpec,
    compute_cohort_retention,
    compute_funnel,
    compute_product_health,
)
from metrichawk.quality.hawktrace import scan_payload_pii_values


def generate_synthetic_events(count: int) -> list[dict[str, Any]]:
    base = datetime(2026, 11, 1, 9, 0, tzinfo=UTC)
    events: list[dict[str, Any]] = []
    event_cycle = ("signup_started", "signup_completed", "first_analysis_completed", "analysis_results_viewed")
    for idx in range(count):
        user_idx = idx // 4
        step = idx % 4
        events.append(
            {
                "event_name": event_cycle[step],
                "occurred_at": base + timedelta(days=user_idx % 14, minutes=step * 2),
                "user_id": f"bench_u_{user_idx}",
                "anonymous_id": None,
                "event_properties": {"method": "email", "surface": "overview"},
            }
        )
    return events


def run_benchmark(event_count: int = 10_000) -> dict[str, Any]:
    """Measure analytics query execution and PII scanner throughput."""
    events = generate_synthetic_events(event_count)

    t0 = time.perf_counter()
    for sample in events[:1000]:
        scan_payload_pii_values(sample["event_properties"])
    pii_ms = (time.perf_counter() - t0) * 1000.0

    t1 = time.perf_counter()
    health = compute_product_health(events, as_of=datetime(2026, 11, 30, 0, 0, tzinfo=UTC))
    health_ms = (time.perf_counter() - t1) * 1000.0

    t2 = time.perf_counter()
    funnel = compute_funnel(
        events,
        [
            FunnelStepSpec("signup_started", "Started"),
            FunnelStepSpec("signup_completed", "Signed Up"),
            FunnelStepSpec("first_analysis_completed", "First Analysis"),
        ],
    )
    funnel_ms = (time.perf_counter() - t2) * 1000.0

    t3 = time.perf_counter()
    cohort = compute_cohort_retention(events, as_of=datetime(2026, 11, 30, 0, 0, tzinfo=UTC))
    cohort_ms = (time.perf_counter() - t3) * 1000.0

    return {
        "event_count": event_count,
        "pii_scan_1k_ms": round(pii_ms, 2),
        "health_query_ms": round(health_ms, 2),
        "funnel_query_ms": round(funnel_ms, 2),
        "cohort_query_ms": round(cohort_ms, 2),
        "signup_users": health["signup_started_users"],
        "funnel_steps": len(funnel["steps"]),
        "cohort_days": len(cohort["cohorts"]),
    }


if __name__ == "__main__":
    print(run_benchmark(100_000))
