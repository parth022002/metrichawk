import hashlib
import json
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.analytics.engine import (
    FunnelStepSpec,
    compute_cohort_retention,
    compute_feature_adoption,
    compute_funnel,
    compute_product_health,
)
from metrichawk.analytics.ml_marketing import fit_logistic_propensity, fit_sbg_cohort_forecast
from metrichawk.db.models import AnalysisRun, AuditLog, RawEvent
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.governance.exports import build_scoped_csv

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


class FunnelStepRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_name: str = Field(min_length=2, max_length=120)
    label: str = Field(min_length=2, max_length=120)
    property_filter: dict[str, Any] | None = None


class FunnelQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    steps: list[FunnelStepRequest] = Field(min_length=2, max_length=10)
    conversion_window_hours: int = Field(default=168, ge=1, le=720)
    ordered: bool = True


class CohortQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    entry_event: str = Field(default="signup_completed", min_length=2, max_length=120)
    return_events: list[str] = Field(default_factory=lambda: ["first_analysis_completed", "analysis_results_viewed"])
    horizons: list[int] = Field(default_factory=lambda: [0, 1, 3, 7, 14])
    late_grace_hours: int = Field(default=24, ge=0, le=168)
    mode: str = Field(default="exact_day", pattern=r"^(exact_day|rolling)$")
    as_of: datetime | None = None


class AdoptionQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    eligible_event: str = "signup_completed"
    exposed_event: str = "first_analysis_completed"
    active_event: str = "saved_view_created"
    min_cell_size: int = Field(default=30, ge=5, le=500)


class HealthQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    as_of: datetime | None = None
    late_grace_hours: int = Field(default=24, ge=0, le=168)


class SavedSegmentDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=500)
    metric_contract_id: str | None = None
    filters: dict[str, Any] = Field(default_factory=dict)


class AnalyticsExportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    report_kind: str = Field(pattern=r"^(health|funnel|cohort|adoption)$")
    product_id: str
    environment_id: str
    steps: list[FunnelStepRequest] = Field(default_factory=list)
    conversion_window_hours: int = Field(default=168, ge=1, le=720)
    ordered: bool = True
    entry_event: str = "signup_completed"
    horizons: list[int] = Field(default_factory=lambda: [0, 1, 3, 7, 14])
    as_of: datetime | None = None
    min_cell_size: int = Field(default=30, ge=5, le=500)


def _fetch_scoped_events(db: Session, workspace_id: str, product_id: str, environment_id: str) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(RawEvent)
        .where(
            RawEvent.workspace_id == workspace_id,
            RawEvent.product_id == product_id,
            RawEvent.environment_id == environment_id,
        )
        .order_by(RawEvent.occurred_at.asc())
        .limit(50_000)
    ).all()
    return [
        {
            "event_name": r.event_name,
            "occurred_at": r.occurred_at,
            "user_id": r.user_id,
            "anonymous_id": r.anonymous_id,
            "event_properties": r.event_properties,
        }
        for r in rows
    ]


@router.post("/funnels")
def run_funnel_analysis(
    payload: FunnelQueryRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    events = _fetch_scoped_events(db, principal.workspace_id, payload.product_id, payload.environment_id)
    specs = [FunnelStepSpec(s.event_name, s.label, s.property_filter) for s in payload.steps]
    return compute_funnel(
        events,
        specs,
        conversion_window_hours=payload.conversion_window_hours,
        ordered=payload.ordered,
    )


@router.post("/cohorts")
def run_cohort_analysis(
    payload: CohortQueryRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if any(h < 0 or h > 365 for h in payload.horizons):
        raise HTTPException(status_code=400, detail="Horizons must be between 0 and 365 days")
    events = _fetch_scoped_events(db, principal.workspace_id, payload.product_id, payload.environment_id)
    return compute_cohort_retention(
        events,
        entry_event=payload.entry_event,
        return_events=set(payload.return_events),
        horizons=tuple(payload.horizons),
        late_grace_hours=payload.late_grace_hours,
        mode=payload.mode,
        as_of=payload.as_of,
    )


@router.post("/adoption")
def run_feature_adoption(
    payload: AdoptionQueryRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    events = _fetch_scoped_events(db, principal.workspace_id, payload.product_id, payload.environment_id)
    eligible = {u for e in events if e["event_name"] == payload.eligible_event and (u := (e["user_id"] or e["anonymous_id"]))}
    exposed = {u for e in events if e["event_name"] == payload.exposed_event and (u := (e["user_id"] or e["anonymous_id"]))}
    active = {u for e in events if e["event_name"] == payload.active_event and (u := (e["user_id"] or e["anonymous_id"]))}
    return compute_feature_adoption(
        eligible_units=eligible,
        exposed_units=exposed,
        meaningfully_active_units=active,
        min_cell_size=payload.min_cell_size,
    )


@router.post("/health")
def run_product_health(
    payload: HealthQueryRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    events = _fetch_scoped_events(db, principal.workspace_id, payload.product_id, payload.environment_id)
    return compute_product_health(
        events,
        as_of=payload.as_of,
        late_grace_hours=payload.late_grace_hours,
    )


@router.get("/health")
def get_product_health(
    product_id: str,
    environment_id: str,
    late_grace_hours: int = 24,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    events = _fetch_scoped_events(db, principal.workspace_id, product_id, environment_id)
    return compute_product_health(events, late_grace_hours=late_grace_hours)


@router.get("/segments")
def list_saved_segments(
    product_id: str | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    q = select(AnalysisRun).where(
        AnalysisRun.workspace_id == principal.workspace_id,
        AnalysisRun.method_version == "saved_segment_v1",
    )
    if product_id:
        q = q.where(AnalysisRun.product_id == product_id)
    rows = db.scalars(q.order_by(AnalysisRun.created_at.desc())).all()
    return {
        "items": [
            {
                "id": r.id,
                "product_id": r.product_id,
                "metric_contract_id": r.metric_contract_id,
                "name": (r.result_json or {}).get("name"),
                "description": (r.result_json or {}).get("description", ""),
                "filters": (r.result_json or {}).get("filters", {}),
                "version": (r.result_json or {}).get("version", 1),
                "filters_hash": r.filters_hash,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/segments", status_code=201)
def create_saved_segment(
    payload: SavedSegmentDraft,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    filters_hash = hashlib.sha256(json.dumps(payload.filters, sort_keys=True).encode("utf-8")).hexdigest()[:16]
    seg = AnalysisRun(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=payload.product_id,
        metric_contract_id=payload.metric_contract_id,
        metric_version=1,
        filters_hash=filters_hash,
        method_version="saved_segment_v1",
        status="active",
        result_json={
            "name": payload.name,
            "description": payload.description,
            "filters": payload.filters,
            "version": 1,
        },
    )
    db.add(seg)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="analytics.saved_segment_created",
            target_type="saved_segment",
            target_id=seg.id,
            safe_metadata={"name": payload.name, "filters_hash": filters_hash},
        )
    )
    db.commit()
    return {
        "id": seg.id,
        "name": payload.name,
        "filters_hash": filters_hash,
        "metric_contract_id": payload.metric_contract_id,
        "version": 1,
    }


@router.post("/export.csv")
def export_analytics_csv(
    payload: AnalyticsExportRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Export deterministic analytics results using SEC-010 CSV formula sanitization."""
    events = _fetch_scoped_events(db, principal.workspace_id, payload.product_id, payload.environment_id)
    metadata = {
        "workspace_id": principal.workspace_id,
        "product_id": payload.product_id,
        "environment_id": payload.environment_id,
        "report_kind": payload.report_kind,
    }
    if payload.report_kind == "health":
        result = compute_product_health(events, as_of=payload.as_of)
        headers = [
            "maturity",
            "dau",
            "wau",
            "mau",
            "signup_started_users",
            "signup_completed_users",
            "signup_conversion_pct",
            "activated_users",
            "activation_7d_pct",
            "median_time_to_first_value_seconds",
        ]
        rows = [[result.get(h) for h in headers]]
    elif payload.report_kind == "funnel":
        if len(payload.steps) < 2:
            raise HTTPException(status_code=400, detail="Funnel CSV export requires at least 2 steps")
        specs = [FunnelStepSpec(s.event_name, s.label, s.property_filter) for s in payload.steps]
        result = compute_funnel(
            events,
            specs,
            conversion_window_hours=payload.conversion_window_hours,
            ordered=payload.ordered,
        )
        headers = [
            "step_index",
            "event_name",
            "label",
            "unique_users",
            "step_conversion_pct",
            "overall_conversion_pct",
            "drop_off_users",
            "median_seconds_from_prev",
        ]
        rows = [[step.get(h) for h in headers] for step in result["steps"]]
    elif payload.report_kind == "cohort":
        result = compute_cohort_retention(
            events,
            entry_event=payload.entry_event,
            horizons=tuple(payload.horizons),
            as_of=payload.as_of,
        )
        headers = ["cohort_date", "cohort_size", "day_offset", "retained_users", "rate_pct", "maturity"]
        rows = [
            [c["cohort_date"], c["cohort_size"], cell["day_offset"], cell["retained_users"], cell["rate_pct"], cell["maturity"]]
            for c in result["cohorts"]
            for cell in c["cells"]
        ]
    else:
        eligible = {u for e in events if e["event_name"] == "signup_completed" and (u := (e["user_id"] or e["anonymous_id"]))}
        exposed = {u for e in events if e["event_name"] == "first_analysis_completed" and (u := (e["user_id"] or e["anonymous_id"]))}
        active = {u for e in events if e["event_name"] == "saved_view_created" and (u := (e["user_id"] or e["anonymous_id"]))}
        result = compute_feature_adoption(
            eligible_units=eligible,
            exposed_units=exposed,
            meaningfully_active_units=active,
            min_cell_size=payload.min_cell_size,
        )
        headers = [
            "eligible_count",
            "exposed_count",
            "meaningfully_active_count",
            "small_cell_suppressed",
            "adoption_among_exposed_pct",
            "adoption_among_eligible_pct",
        ]
        rows = [[result.get(h) for h in headers]]

    csv_body = build_scoped_csv(headers=headers, rows=rows, metadata=metadata)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="analytics.exported_csv",
            target_type="analytics_export",
            target_id=payload.product_id,
            safe_metadata={"report_kind": payload.report_kind, "row_count": len(rows)},
        )
    )
    db.commit()
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="metrichawk-{payload.report_kind}.csv"'},
    )


class SbgForecastRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    observed_cohort_sizes: list[int] = Field(min_length=3, max_length=60)
    forecast_periods: int = Field(default=12, ge=3, le=60)


class PropensityScoreRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    feature_names: list[str] = Field(min_length=1, max_length=25)
    features: list[list[float]] = Field(min_length=20, max_length=20000)
    labels: list[int] = Field(min_length=20, max_length=20000)
    l2_lambda: float = Field(default=1.0, ge=0.01, le=500.0)


@router.post("/sbg-forecast")
def run_sbg_forecast(
    payload: SbgForecastRequest,
    principal: Principal = Depends(get_principal),
):
    """Fit Shifted-Beta-Geometric cohort survival forecast clearly separated from observed cells."""
    try:
        return fit_sbg_cohort_forecast(
            observed_cohort_sizes=payload.observed_cohort_sizes,
            forecast_periods=payload.forecast_periods,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/propensity-score")
def run_propensity_score(
    payload: PropensityScoreRequest,
    principal: Principal = Depends(get_principal),
):
    """Fit L2-regularized logistic activation/churn propensity model over non-PII features."""
    try:
        return fit_logistic_propensity(
            feature_names=payload.feature_names,
            features=payload.features,
            labels=payload.labels,
            l2_lambda=payload.l2_lambda,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
