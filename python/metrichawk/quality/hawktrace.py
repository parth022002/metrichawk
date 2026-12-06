"""HawkTrace: structural schema-drift analyzer, value-level PII scanner, late-arrival detector,
and downstream Metric/Experiment blast-radius propagation engine.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

# Value-level PII & secret detection patterns (never stored raw in diagnostics)
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?){2}\d{4}")
_JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")
_CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")


@dataclass(frozen=True)
class SchemaDiffItem:
    property_name: str
    change_type: str  # ADDED_REQUIRED | ADDED_OPTIONAL | REMOVED | TYPE_CHANGED | ENUM_NARROWED | UNCHANGED
    breaking: bool
    detail: str


@dataclass(frozen=True)
class BlastRadiusReport:
    event_name: str
    recommended_gate_action: str  # BLOCK_DOWNSTREAM | MARK_PROVISIONAL | WARN_ONLY | CLEAR
    impacted_metric_ids: list[str]
    impacted_experiment_ids: list[str]
    highest_severity: str
    summary: str


@dataclass(frozen=True)
class PiiScanFinding:
    property_path: str
    rule: str
    redacted_preview: str = "[REDACTED_POLICY_VIOLATION]"


def scan_payload_pii_values(payload: dict[str, Any], prefix: str = "") -> list[PiiScanFinding]:
    """Scan property values for accidental direct identifiers, JWTs, or card-like strings.

    Never echoes the sensitive value itself into the returned finding.
    """
    findings: list[PiiScanFinding] = []

    def _walk(node: Any, path: str) -> None:
        if isinstance(node, dict):
            for k, v in node.items():
                child_path = f"{path}.{k}" if path else str(k)
                _walk(v, child_path)
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                _walk(item, f"{path}[{idx}]")
        elif isinstance(node, str):
            text = node.strip()
            if not text:
                return
            if _JWT_RE.search(text):
                findings.append(PiiScanFinding(property_path=path, rule="JWT_TOKEN_DETECTED"))
            elif _EMAIL_RE.search(text):
                findings.append(PiiScanFinding(property_path=path, rule="EMAIL_VALUE_DETECTED"))
            elif _CARD_RE.search(text) and sum(ch.isdigit() for ch in text) >= 13:
                findings.append(PiiScanFinding(property_path=path, rule="CARD_NUMBER_PATTERN"))
            elif _PHONE_RE.search(text) and sum(ch.isdigit() for ch in text) >= 10:
                findings.append(PiiScanFinding(property_path=path, rule="PHONE_VALUE_DETECTED"))
            elif len(text) > 512:
                findings.append(PiiScanFinding(property_path=path, rule="EXCESSIVE_FREE_TEXT_LENGTH"))

    _walk(payload, prefix)
    return findings


def classify_event_timeliness(
    occurred_at: datetime,
    received_at: datetime,
    *,
    late_grace_hours: int = 24,
    max_future_skew_minutes: int = 10,
) -> dict[str, Any]:
    """Classify ingestion latency, future clock skew, and late arrival outside grace window."""
    occ = occurred_at.astimezone(UTC) if occurred_at.tzinfo else occurred_at.replace(tzinfo=UTC)
    rec = received_at.astimezone(UTC) if received_at.tzinfo else received_at.replace(tzinfo=UTC)
    lag = rec - occ
    lag_seconds = lag.total_seconds()

    if lag_seconds < -abs(max_future_skew_minutes * 60):
        return {
            "status": "CLOCK_SKEW_FUTURE",
            "is_late": False,
            "is_future_skewed": True,
            "lag_seconds": round(lag_seconds, 2),
        }

    is_late = lag > timedelta(hours=late_grace_hours)
    return {
        "status": "LATE_ARRIVAL" if is_late else "ON_TIME",
        "is_late": is_late,
        "is_future_skewed": False,
        "lag_seconds": round(max(0.0, lag_seconds), 2),
    }


def compute_schema_diff(prev_schema: dict[str, Any], curr_schema: dict[str, Any]) -> list[SchemaDiffItem]:
    """Compare two JSON Schema Draft 2020-12 event property schemas structurally."""
    prev_props: dict[str, dict[str, Any]] = prev_schema.get("properties") or {}
    curr_props: dict[str, dict[str, Any]] = curr_schema.get("properties") or {}
    prev_req = set(prev_schema.get("required") or [])
    curr_req = set(curr_schema.get("required") or [])

    diffs: list[SchemaDiffItem] = []

    for prop_name, curr_spec in curr_props.items():
        if prop_name not in prev_props:
            is_req = prop_name in curr_req
            diffs.append(
                SchemaDiffItem(
                    property_name=prop_name,
                    change_type="ADDED_REQUIRED" if is_req else "ADDED_OPTIONAL",
                    breaking=is_req,
                    detail=(
                        "New required property added; older SDK releases without this field will fail validation."
                        if is_req
                        else "New optional property added (backwards compatible)."
                    ),
                )
            )
            continue

        prev_spec = prev_props[prop_name]
        prev_type = prev_spec.get("type")
        curr_type = curr_spec.get("type")
        was_req = prop_name in prev_req
        is_req = prop_name in curr_req

        if prev_type != curr_type or (not was_req and is_req):
            diffs.append(
                SchemaDiffItem(
                    property_name=prop_name,
                    change_type="TYPE_CHANGED",
                    breaking=True,
                    detail=f"{prev_type}{'(req)' if was_req else '(opt)'} -> {curr_type}{'(req)' if is_req else '(opt)'}",
                )
            )
            continue

        prev_enum = prev_spec.get("enum")
        curr_enum = curr_spec.get("enum")
        if prev_enum is not None and curr_enum is not None and not set(prev_enum).issubset(set(curr_enum)):
            removed_vals = sorted(set(prev_enum) - set(curr_enum))
            diffs.append(
                SchemaDiffItem(
                    property_name=prop_name,
                    change_type="ENUM_NARROWED",
                    breaking=True,
                    detail=f"Enum values removed: {', '.join(map(str, removed_vals))}",
                )
            )
            continue

        diffs.append(
            SchemaDiffItem(
                property_name=prop_name,
                change_type="UNCHANGED",
                breaking=False,
                detail=f"{curr_type} ({'required' if is_req else 'optional'})",
            )
        )

    for prop_name in prev_props:
        if prop_name not in curr_props:
            diffs.append(
                SchemaDiffItem(
                    property_name=prop_name,
                    change_type="REMOVED",
                    breaking=True,
                    detail="Property removed; downstream metric filters referencing it will break.",
                )
            )

    return diffs


def evaluate_blast_radius(
    *,
    event_name: str,
    issues: list[dict[str, Any]],
    metric_dependencies: dict[str, list[str]],
    experiment_dependencies: dict[str, dict[str, Any]],
) -> BlastRadiusReport:
    """Propagate upstream quality defects along Event -> Metric -> Experiment DAG.

    `metric_dependencies`: {metric_id: [required_event_name, ...]}
    `experiment_dependencies`: {exp_id: {"primary_metric_id": str, "guardrail_metric_ids": list[str], "exposure_event": str}}
    """
    relevant_issues = [i for i in issues if i.get("event_name") == event_name and not i.get("resolved", False)]
    impacted_metrics = sorted(
        metric_id for metric_id, req_events in metric_dependencies.items() if event_name in req_events
    )
    impacted_metric_set = set(impacted_metrics)

    impacted_experiments: list[str] = []
    for exp_id, deps in sorted(experiment_dependencies.items()):
        if (
            deps.get("primary_metric_id") in impacted_metric_set
            or any(gid in impacted_metric_set for gid in (deps.get("guardrail_metric_ids") or []))
            or deps.get("exposure_event") == event_name
        ):
            impacted_experiments.append(exp_id)

    codes = {str(i.get("code", "")).upper() for i in relevant_issues}
    severities = {str(i.get("severity", "")).lower() for i in relevant_issues}

    blocking_codes = {
        "MISSING_REQUIRED_PROPERTY",
        "SCHEMA_VALIDATION_FAILED",
        "PRIVACY_POLICY_QUARANTINED",
        "UNKNOWN_OR_UNAPPROVED_SCHEMA",
    }

    if (codes & blocking_codes) or (severities & {"critical", "error", "high"}):
        action = "BLOCK_DOWNSTREAM"
        highest = "critical" if "critical" in severities else "high"
        summary = (
            f"Blocking defect on '{event_name}' propagates to {len(impacted_metrics)} metric contract(s) "
            f"and blocks {len(impacted_experiments)} experiment(s)."
        )
    elif "LATE_ARRIVAL" in codes or "LATE" in codes:
        action = "MARK_PROVISIONAL"
        highest = "medium"
        summary = (
            f"Late-arrival breach on '{event_name}' marks {len(impacted_metrics)} downstream metric(s) "
            f"as Provisional until grace window closes."
        )
    elif relevant_issues:
        action = "WARN_ONLY"
        highest = "low"
        summary = f"Non-blocking diagnostic recorded on '{event_name}'."
    else:
        action = "CLEAR"
        highest = "none"
        summary = f"No unresolved upstream defects on '{event_name}'."

    return BlastRadiusReport(
        event_name=event_name,
        recommended_gate_action=action,
        impacted_metric_ids=impacted_metrics,
        impacted_experiment_ids=impacted_experiments,
        highest_severity=highest,
        summary=summary,
    )
