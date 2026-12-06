import uuid
from collections import defaultdict
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.core.config import get_settings
from metrichawk.db.models import (
    AnalysisRun,
    AuditLog,
    Environment,
    EventQualityIssue,
    ExperimentAssignment,
    ExperimentExposure,
    ExperimentPlan,
    ExperimentResult,
    MetricContract,
    Product,
)
from metrichawk.db.session import get_db
from metrichawk.experiments.assignment import assign_variant_hmac, detect_exposure_anomalies
from metrichawk.experiments.preflight import Check, aggregate_preflight
from metrichawk.experiments.statistics import (
    DailyStratumInput,
    analyze_binary_itt_cace,
    plan_sample_size_with_dilution,
    run_hawkguard_srm_plus,
)
from metrichawk.governance.auth import Principal, get_principal

router = APIRouter(prefix="/api/v1/experiments", tags=["experimentation"])


class ExperimentDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=3, max_length=160)
    hypothesis: str = Field(min_length=10)
    eligibility: str = Field(min_length=5)
    exclusions: str = ""
    randomization_unit: str = Field(min_length=2, max_length=80)
    variants: dict
    primary_metric_contract_id: str | None = None
    guardrail_metric_ids: list[str] = Field(default_factory=list)
    mde: float | None = Field(default=None, gt=0)
    target_power: float | None = Field(default=None, gt=0, lt=1)
    alpha: float | None = Field(default=None, gt=0, lt=1)
    allocation: dict
    stop_rule: str = Field(min_length=5)
    outcome_window: str = Field(min_length=2, max_length=120)


class PowerPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    baseline_rate: float = Field(gt=0.0, lt=1.0)
    absolute_mde: float = Field(gt=-1.0, lt=1.0)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)
    power: float = Field(default=0.80, gt=0.0, lt=1.0)
    expected_exposure_rate: float = Field(default=1.0, ge=0.05, le=1.0)


class SubjectEventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subject_key: str = Field(min_length=1, max_length=160)
    variant: str | None = Field(default=None, min_length=1, max_length=80)


class AnalyzeExperimentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    control_outcomes: int = Field(ge=0)
    treatment_outcomes: int = Field(ge=0)
    control_variant_name: str = "control"
    treatment_variant_name: str = "treatment"


@router.get("")
def list_experiments(
    product_id: str | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    query = select(ExperimentPlan).where(ExperimentPlan.workspace_id == principal.workspace_id)
    if product_id:
        query = query.where(ExperimentPlan.product_id == product_id)
    rows = db.scalars(query.order_by(ExperimentPlan.created_at.desc())).all()
    return {
        "items": [
            {
                "id": x.id,
                "name": x.name,
                "status": x.status,
                "plan_version": x.plan_version,
                "randomization_unit": x.randomization_unit,
                "created_at": x.created_at.isoformat(),
            }
            for x in rows
        ]
    }


@router.post("", status_code=201)
def create_experiment(
    payload: ExperimentDraft,
    product_id: str,
    environment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.workspace_id == principal.workspace_id)
    )
    environment = db.scalar(
        select(Environment).where(
            Environment.id == environment_id,
            Environment.product_id == product_id,
            Environment.workspace_id == principal.workspace_id,
        )
    )
    if not product or not environment:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")
    if payload.primary_metric_contract_id:
        contract = db.scalar(
            select(MetricContract).where(
                MetricContract.id == payload.primary_metric_contract_id,
                MetricContract.workspace_id == principal.workspace_id,
                MetricContract.product_id == product_id,
                MetricContract.status == "approved",
            )
        )
        if not contract:
            raise HTTPException(status_code=400, detail="Primary metric must be an approved contract")
    experiment = ExperimentPlan(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=product_id,
        environment_id=environment_id,
        status="draft",
        plan_version=1,
        **payload.model_dump(),
    )
    db.add(experiment)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="experiment.created",
            target_type="experiment_plan",
            target_id=experiment.id,
            safe_metadata={"plan_version": 1, "status": "draft"},
        )
    )
    db.commit()
    return {"id": experiment.id, "name": experiment.name, "status": experiment.status}


@router.post("/power-plan")
def compute_power_plan(
    payload: PowerPlanRequest,
    principal: Principal = Depends(get_principal),
):
    """Server-side statsmodels sample-size & HawkGate-VIF dilution planner."""
    try:
        return plan_sample_size_with_dilution(
            baseline_rate=payload.baseline_rate,
            absolute_mde=payload.absolute_mde,
            alpha=payload.alpha,
            power=payload.power,
            expected_exposure_rate=payload.expected_exposure_rate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{experiment_id}/assign")
def assign_subject(
    experiment_id: str,
    payload: SubjectEventRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Deterministic, immutable HMAC-SHA256 demo assignment (separate from exposure)."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == experiment_id,
            ExperimentPlan.workspace_id == principal.workspace_id,
        )
    )
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")

    existing = db.scalar(
        select(ExperimentAssignment).where(
            ExperimentAssignment.experiment_id == experiment.id,
            ExperimentAssignment.subject_key == payload.subject_key,
        )
    )
    if existing:
        return {
            "experiment_id": experiment.id,
            "subject_key": existing.subject_key,
            "variant": existing.variant,
            "immutable_reused": True,
        }

    settings = get_settings()
    variant = assign_variant_hmac(
        experiment_id=experiment.id,
        subject_key=payload.subject_key,
        allocation=experiment.allocation,
        salt=settings.experiment_assignment_salt,
    )
    row = ExperimentAssignment(
        id=str(uuid.uuid4()),
        experiment_id=experiment.id,
        subject_key=payload.subject_key,
        variant=variant,
        assigned_at=datetime.now(UTC),
    )
    db.add(row)
    db.commit()
    return {
        "experiment_id": experiment.id,
        "subject_key": row.subject_key,
        "variant": row.variant,
        "immutable_reused": False,
    }


@router.post("/{experiment_id}/expose")
def record_exposure(
    experiment_id: str,
    payload: SubjectEventRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Record explicit treatment render exposure separately from assignment."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    if not payload.variant:
        raise HTTPException(status_code=400, detail="variant is required when recording exposure")
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == experiment_id,
            ExperimentPlan.workspace_id == principal.workspace_id,
        )
    )
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")

    exposure = ExperimentExposure(
        id=str(uuid.uuid4()),
        experiment_id=experiment.id,
        subject_key=payload.subject_key,
        variant=payload.variant,
        exposed_at=datetime.now(UTC),
    )
    db.add(exposure)
    db.commit()
    return {"id": exposure.id, "experiment_id": experiment.id, "subject_key": exposure.subject_key, "variant": exposure.variant}


def _evaluate_preflight_bundle(db: Session, experiment: ExperimentPlan) -> dict:
    approved_metric = None
    if experiment.primary_metric_contract_id:
        approved_metric = db.scalar(
            select(MetricContract).where(
                MetricContract.id == experiment.primary_metric_contract_id,
                MetricContract.workspace_id == experiment.workspace_id,
                MetricContract.product_id == experiment.product_id,
                MetricContract.status == "approved",
            )
        )

    assignments = db.scalars(
        select(ExperimentAssignment).where(ExperimentAssignment.experiment_id == experiment.id)
    ).all()
    exposures = db.scalars(
        select(ExperimentExposure).where(ExperimentExposure.experiment_id == experiment.id)
    ).all()

    variant_names = list((experiment.allocation or {}).keys())
    ctrl_name = variant_names[0] if len(variant_names) >= 1 else "control"
    trt_name = variant_names[1] if len(variant_names) >= 2 else "treatment"

    ctrl_assigned = sum(1 for a in assignments if a.variant == ctrl_name)
    trt_assigned = sum(1 for a in assignments if a.variant == trt_name)

    daily_map: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for a in assignments:
        day_key = a.assigned_at.date().isoformat()
        if a.variant == ctrl_name:
            daily_map[day_key][0] += 1
        elif a.variant == trt_name:
            daily_map[day_key][1] += 1

    strata = [
        DailyStratumInput(date=d, control_assigned=counts[0], treatment_assigned=counts[1])
        for d, counts in sorted(daily_map.items())
    ]

    srm_report = run_hawkguard_srm_plus(
        control_assigned=ctrl_assigned,
        treatment_assigned=trt_assigned,
        expected_control_pct=float((experiment.allocation or {}).get(ctrl_name, 50)),
        expected_treatment_pct=float((experiment.allocation or {}).get(trt_name, 50)),
        strata=strata,
    )

    exp_anomalies = detect_exposure_anomalies(
        [(a.subject_key, a.variant) for a in assignments],
        [(e.subject_key, e.variant) for e in exposures],
    )

    blocking_issues = db.scalars(
        select(EventQualityIssue).where(
            EventQualityIssue.workspace_id == experiment.workspace_id,
            EventQualityIssue.environment_id == experiment.environment_id,
            EventQualityIssue.severity.in_(["critical", "high", "error"]),
        )
    ).all()

    exposure_status = (
        "NOT_RUN"
        if not assignments
        else "BLOCKED"
        if exp_anomalies["contamination_rate_pct"] > 0.5 or exp_anomalies["unassigned_exposed_count"] > 0
        else "PASS"
    )
    quality_status = "BLOCKED" if blocking_issues else "PASS"

    checks = [
        Check(
            "approved_primary_metric",
            "PASS" if approved_metric else "BLOCKED",
            "Approved primary metric contract is linked."
            if approved_metric
            else "Select/restore an approved primary metric contract.",
        ),
        Check(
            "assignment_integrity",
            "PASS" if len(assignments) > 0 else "NOT_RUN",
            f"{len(assignments)} immutable assignment(s) recorded." if assignments else "No assignments recorded yet.",
        ),
        Check(
            "exposure_integrity",
            exposure_status,
            f"Valid exposed={exp_anomalies['valid_exposed_subjects']}, contamination={exp_anomalies['contamination_rate_pct']}%.",
        ),
        Check(
            "hawkguard_srm_plus",
            srm_report["status"],
            f"Aggregate p={srm_report['aggregate_p_value']}, temporal_drift={srm_report['temporal_drift_detected']}.",
        ),
        Check(
            "data_quality",
            quality_status,
            f"{len(blocking_issues)} high/critical quality issue(s) in environment."
            if blocking_issues
            else "No blocking instrumentation defects in environment.",
        ),
    ]
    aggregated = aggregate_preflight(checks)
    aggregated["srm_detail"] = srm_report
    aggregated["exposure_detail"] = exp_anomalies
    return aggregated


@router.post("/{experiment_id}/preflight")
def run_preflight(
    experiment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == experiment_id,
            ExperimentPlan.workspace_id == principal.workspace_id,
        )
    )
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return _evaluate_preflight_bundle(db, experiment)


@router.post("/{experiment_id}/analyze")
def analyze_experiment(
    experiment_id: str,
    payload: AnalyzeExperimentRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Run fail-closed HawkGuard-SRM++ preflight + HawkGate-ITT statistical evaluation."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == experiment_id,
            ExperimentPlan.workspace_id == principal.workspace_id,
        )
    )
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")

    preflight = _evaluate_preflight_bundle(db, experiment)
    if preflight["status"] == "BLOCKED":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PREFLIGHT_BLOCKED",
                "message": "Interpretation blocked: resolve failed preflight checks first.",
                "preflight": preflight,
            },
        )

    assignments = db.scalars(
        select(ExperimentAssignment).where(ExperimentAssignment.experiment_id == experiment.id)
    ).all()
    exposures = db.scalars(
        select(ExperimentExposure).where(ExperimentExposure.experiment_id == experiment.id)
    ).all()

    ctrl_assigned = sum(1 for a in assignments if a.variant == payload.control_variant_name)
    trt_assigned = sum(1 for a in assignments if a.variant == payload.treatment_variant_name)
    ctrl_exposed = len({e.subject_key for e in exposures if e.variant == payload.control_variant_name})
    trt_exposed = len({e.subject_key for e in exposures if e.variant == payload.treatment_variant_name})

    stats_result = analyze_binary_itt_cace(
        control_assigned=ctrl_assigned,
        control_exposed=ctrl_exposed,
        control_outcomes=payload.control_outcomes,
        treatment_assigned=trt_assigned,
        treatment_exposed=trt_exposed,
        treatment_outcomes=payload.treatment_outcomes,
        dual_exposed_count=preflight["exposure_detail"]["dual_exposed_count"],
        alpha=experiment.alpha or 0.05,
    )
    conclusion = "Valid" if stats_result["itt_p_value"] < (experiment.alpha or 0.05) else "Inconclusive"
    stats_result["preflight_status"] = preflight["status"]
    stats_result["conclusion"] = conclusion

    run = AnalysisRun(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=experiment.product_id,
        metric_contract_id=experiment.primary_metric_contract_id,
        metric_version=1,
        filters_hash=f"exp_{experiment.id[:8]}",
        result_json=stats_result,
        method_version="hawkgate_itt_v1",
        status="completed",
    )
    exp_res = ExperimentResult(
        id=str(uuid.uuid4()),
        experiment_id=experiment.id,
        analysis_run_id=run.id,
        result_json=stats_result,
        status="mature" if preflight["status"] == "PASS" else "provisional",
    )
    db.add(run)
    db.add(exp_res)
    db.commit()
    return {
        "analysis_run_id": run.id,
        "experiment_result_id": exp_res.id,
        "preflight": preflight,
        "result": stats_result,
    }
