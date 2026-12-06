"""HawkMature-Horizon: deterministic product analytics engine for Funnels,
Right-Censored Exact/Rolling Cohorts, and Eligible vs Exposed Feature Adoption.

All functions preserve explicit denominators, exclude right-censored cohorts
instead of zero-filling, and enforce small-cell privacy thresholds.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from statistics import median
from typing import Any


@dataclass(frozen=True)
class FunnelStepSpec:
    event_name: str
    label: str
    property_filter: dict[str, Any] | None = None


def _matches_filter(props: dict[str, Any], filt: dict[str, Any] | None) -> bool:
    if not filt:
        return True
    return all(props.get(k) == v for k, v in filt.items())


def _canonical_unit(event: dict[str, Any]) -> str | None:
    return event.get("user_id") or event.get("anonymous_id")


def compute_funnel(
    events: list[dict[str, Any]],
    steps: list[FunnelStepSpec],
    *,
    conversion_window_hours: int = 168,
    ordered: bool = True,
) -> dict[str, Any]:
    """Evaluate a multi-step user funnel with strict or any-order sequence semantics."""
    if not steps:
        raise ValueError("At least one funnel step is required")

    by_user: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for ev in events:
        unit = _canonical_unit(ev)
        if not unit:
            continue
        ts = ev["occurred_at"]
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        by_user[unit].append({**ev, "_ts": ts.astimezone(UTC)})

    for unit_events in by_user.values():
        unit_events.sort(key=lambda e: e["_ts"])

    window = timedelta(hours=conversion_window_hours)
    step_counts = [0] * len(steps)
    step_latencies: list[list[float]] = [[] for _ in steps]

    for unit_events in by_user.values():
        if ordered:
            # Find earliest first-step anchor that matches step 0
            anchor_ts: datetime | None = None
            prev_ts: datetime | None = None
            matched_all_prior = True

            for idx, step in enumerate(steps):
                if not matched_all_prior:
                    break
                matched_ts: datetime | None = None
                for ev in unit_events:
                    if ev["event_name"] != step.event_name:
                        continue
                    if not _matches_filter(ev.get("event_properties") or {}, step.property_filter):
                        continue
                    ev_ts: datetime = ev["_ts"]
                    if idx == 0:
                        matched_ts = ev_ts
                        break
                    assert anchor_ts is not None and prev_ts is not None
                    if prev_ts <= ev_ts <= anchor_ts + window:
                        matched_ts = ev_ts
                        break
                if matched_ts is None:
                    matched_all_prior = False
                else:
                    step_counts[idx] += 1
                    if idx == 0:
                        anchor_ts = matched_ts
                    elif prev_ts is not None:
                        step_latencies[idx].append((matched_ts - prev_ts).total_seconds())
                    prev_ts = matched_ts
        else:
            # Any-order mode: user enters at earliest occurrence of step 0,
            # and must complete remaining steps within [anchor_ts, anchor_ts + window].
            step0_events = [
                e
                for e in unit_events
                if e["event_name"] == steps[0].event_name
                and _matches_filter(e.get("event_properties") or {}, steps[0].property_filter)
            ]
            if not step0_events:
                continue
            anchor_ts = step0_events[0]["_ts"]
            step_counts[0] += 1
            for idx in range(1, len(steps)):
                step = steps[idx]
                matches = [
                    e
                    for e in unit_events
                    if e["event_name"] == step.event_name
                    and _matches_filter(e.get("event_properties") or {}, step.property_filter)
                    and anchor_ts <= e["_ts"] <= anchor_ts + window
                ]
                if matches:
                    step_counts[idx] += 1
                    step_latencies[idx].append((matches[0]["_ts"] - anchor_ts).total_seconds())
                else:
                    break

    top_count = step_counts[0]
    step_results = []
    for idx, step in enumerate(steps):
        cnt = step_counts[idx]
        prev_cnt = step_counts[idx - 1] if idx > 0 else cnt
        step_conv = 100.0 if idx == 0 else (round((cnt / prev_cnt) * 100, 2) if prev_cnt > 0 else 0.0)
        overall_conv = round((cnt / top_count) * 100, 2) if top_count > 0 else 0.0
        drop_off = 0 if idx == 0 else max(0, prev_cnt - cnt)
        med_sec = round(median(step_latencies[idx]), 1) if step_latencies[idx] else None
        step_results.append(
            {
                "step_index": idx + 1,
                "event_name": step.event_name,
                "label": step.label,
                "unique_users": cnt,
                "step_conversion_pct": step_conv,
                "overall_conversion_pct": overall_conv,
                "drop_off_users": drop_off,
                "median_seconds_from_prev": med_sec,
            }
        )

    return {
        "ordered": ordered,
        "conversion_window_hours": conversion_window_hours,
        "eligible_entered_users": top_count,
        "steps": step_results,
    }


def compute_cohort_retention(
    events: list[dict[str, Any]],
    *,
    entry_event: str = "signup_completed",
    return_events: set[str] | None = None,
    horizons: tuple[int, ...] = (0, 1, 3, 7, 14),
    late_grace_hours: int = 24,
    mode: str = "exact_day",
    as_of: datetime | None = None,
) -> dict[str, Any]:
    """HawkMature-Horizon: Right-censoring exact-day and rolling cohort matrix.

    Never zero-fills incomplete cohorts. Separates MATURE, PROVISIONAL, and INCOMPLETE.
    """
    if mode not in {"exact_day", "rolling"}:
        raise ValueError("mode must be 'exact_day' or 'rolling'")

    now_utc = (as_of or datetime.now(UTC)).astimezone(UTC)
    active_events = return_events or {"first_analysis_completed", "analysis_results_viewed", "meaningful_action_completed"}

    # Determine each user's earliest entry date (UTC) and set of active dates
    entry_dates: dict[str, date] = {}
    activity_dates: dict[str, set[date]] = defaultdict(set)

    for ev in events:
        unit = _canonical_unit(ev)
        if not unit:
            continue
        ts = ev["occurred_at"]
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        ev_date = ts.astimezone(UTC).date()

        if ev["event_name"] == entry_event:
            if unit not in entry_dates or ev_date < entry_dates[unit]:
                entry_dates[unit] = ev_date
        if ev["event_name"] in active_events:
            activity_dates[unit].add(ev_date)

    cohorts_by_day: dict[date, set[str]] = defaultdict(set)
    for unit, c_date in entry_dates.items():
        cohorts_by_day[c_date].add(unit)

    grace = timedelta(hours=late_grace_hours)
    rows = []
    mature_d7_num = 0
    mature_d7_den = 0

    for c_date in sorted(cohorts_by_day.keys()):
        users = cohorts_by_day[c_date]
        cohort_end = datetime(c_date.year, c_date.month, c_date.day, tzinfo=UTC) + timedelta(days=1)
        cells = []
        for h in horizons:
            obs_end = cohort_end + timedelta(days=h)
            mature_end = obs_end + grace
            if now_utc < obs_end:
                cells.append(
                    {
                        "day_offset": h,
                        "retained_users": None,
                        "rate_pct": None,
                        "maturity": "INCOMPLETE",
                    }
                )
                continue

            maturity = "MATURE" if now_utc >= mature_end else "PROVISIONAL"
            retained = 0
            for u in users:
                u_dates = activity_dates.get(u, set())
                if h == 0:
                    retained += 1
                elif mode == "exact_day":
                    if (c_date + timedelta(days=h)) in u_dates:
                        retained += 1
                else:
                    # rolling: active on any day in [1..h]
                    if any((c_date + timedelta(days=d)) in u_dates for d in range(1, h + 1)):
                        retained += 1

            rate_pct = round((retained / len(users)) * 100, 2) if users else 0.0
            cells.append(
                {
                    "day_offset": h,
                    "retained_users": retained,
                    "rate_pct": rate_pct,
                    "maturity": maturity,
                }
            )
            if h == 7 and maturity == "MATURE":
                mature_d7_num += retained
                mature_d7_den += len(users)

        rows.append(
            {
                "cohort_date": c_date.isoformat(),
                "cohort_size": len(users),
                "entry_event": entry_event,
                "cells": cells,
            }
        )

    return {
        "mode": mode,
        "entry_event": entry_event,
        "late_grace_hours": late_grace_hours,
        "as_of_utc": now_utc.isoformat(),
        "mature_d7_denominator": mature_d7_den,
        "mature_d7_retention_pct": round((mature_d7_num / mature_d7_den) * 100, 2) if mature_d7_den > 0 else None,
        "cohorts": rows,
    }


def compute_feature_adoption(
    *,
    eligible_units: set[str],
    exposed_units: set[str],
    meaningfully_active_units: set[str],
    min_cell_size: int = 30,
) -> dict[str, Any]:
    """Compute feature adoption strictly separating Eligible vs Exposed denominators."""
    valid_exposed = exposed_units & eligible_units
    valid_active_exposed = meaningfully_active_units & valid_exposed
    valid_active_eligible = meaningfully_active_units & eligible_units

    suppressed = len(eligible_units) < min_cell_size
    return {
        "eligible_count": len(eligible_units),
        "exposed_count": len(valid_exposed),
        "meaningfully_active_count": len(valid_active_exposed),
        "small_cell_suppressed": suppressed,
        "adoption_among_exposed_pct": (
            None
            if suppressed or not valid_exposed
            else round((len(valid_active_exposed) / len(valid_exposed)) * 100, 2)
        ),
        "adoption_among_eligible_pct": (
            None
            if suppressed or not eligible_units
            else round((len(valid_active_eligible) / len(eligible_units)) * 100, 2)
        ),
    }


def compute_product_health(
    events: list[dict[str, Any]],
    *,
    as_of: datetime | None = None,
    late_grace_hours: int = 24,
) -> dict[str, Any]:
    """Compute canonical Product Health KPIs with explicit denominators and maturity state."""
    now_utc = (as_of or datetime.now(UTC)).astimezone(UTC)
    today = now_utc.date()

    parsed: list[tuple[str, str, datetime]] = []
    for ev in events:
        unit = _canonical_unit(ev)
        if not unit:
            continue
        ts = ev["occurred_at"]
        if isinstance(ts, str):
            ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        parsed.append((unit, str(ev["event_name"]), ts.astimezone(UTC)))

    dau_units: set[str] = set()
    wau_units: set[str] = set()
    mau_units: set[str] = set()
    signup_started: set[str] = set()
    signup_at: dict[str, datetime] = {}
    first_analysis_at: dict[str, datetime] = {}
    results_viewed_at: dict[str, datetime] = {}

    for unit, name, ts in parsed:
        day_diff = (today - ts.date()).days
        if 0 <= day_diff <= 0:
            dau_units.add(unit)
        if 0 <= day_diff <= 6:
            wau_units.add(unit)
        if 0 <= day_diff <= 29:
            mau_units.add(unit)

        if name == "signup_started":
            signup_started.add(unit)
        elif name == "signup_completed":
            if unit not in signup_at or ts < signup_at[unit]:
                signup_at[unit] = ts
        elif name == "first_analysis_completed":
            if unit not in first_analysis_at or ts < first_analysis_at[unit]:
                first_analysis_at[unit] = ts
        elif name == "analysis_results_viewed":
            if unit not in results_viewed_at or ts < results_viewed_at[unit]:
                results_viewed_at[unit] = ts

    activated_units = 0
    ttfv_seconds: list[float] = []
    activation_window = timedelta(days=7)
    for unit, s_ts in signup_at.items():
        fa_ts = first_analysis_at.get(unit)
        rv_ts = results_viewed_at.get(unit)
        if fa_ts is not None and s_ts <= fa_ts <= s_ts + activation_window:
            ttfv_seconds.append((fa_ts - s_ts).total_seconds())
            if rv_ts is not None and s_ts <= rv_ts <= s_ts + activation_window:
                activated_units += 1

    signup_completed_count = len(signup_at)
    signup_started_count = len(signup_started)
    signup_conv = (
        round((signup_completed_count / signup_started_count) * 100, 2)
        if signup_started_count > 0
        else None
    )
    activation_7d = (
        round((activated_units / signup_completed_count) * 100, 2)
        if signup_completed_count > 0
        else None
    )

    if not parsed:
        maturity = "INCOMPLETE"
    else:
        latest_ts = max(ts for _, _, ts in parsed)
        maturity = "MATURE" if (now_utc - latest_ts) >= timedelta(hours=late_grace_hours) else "PROVISIONAL"

    return {
        "as_of_utc": now_utc.isoformat(),
        "maturity": maturity,
        "late_grace_hours": late_grace_hours,
        "dau": len(dau_units),
        "wau": len(wau_units),
        "mau": len(mau_units),
        "signup_started_users": signup_started_count,
        "signup_completed_users": signup_completed_count,
        "signup_conversion_pct": signup_conv,
        "activated_users": activated_units,
        "activation_7d_pct": activation_7d,
        "median_time_to_first_value_seconds": round(median(ttfv_seconds), 1) if ttfv_seconds else None,
    }
