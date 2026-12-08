import uuid
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.analytics.ml_marketing import (
    compute_bandit_allocation,
    compute_markov_shapley_attribution,
)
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
    Job,
    MetricContract,
    Product,
    RawEvent,
)
from metrichawk.db.session import get_db
from metrichawk.experiments.assignment import assign_variant_hmac, detect_exposure_anomalies
from metrichawk.experiments.preflight import Check, aggregate_preflight
from metrichawk.experiments.statistics import (
    DailyStratumInput,
    analyze_binary_itt_cace,
    compute_covariate_balance,
    plan_sample_size_with_dilution,
    run_hawkguard_srm_plus,
    run_hawkpeek_sequential,
    run_hawkvariance_cupac,
    run_hawkvariance_cuped,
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


class CovariateSeries(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=80)
    control_values: list[float] = Field(default_factory=list)
    treatment_values: list[float] = Field(default_factory=list)


class CovariateCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    covariates: list[CovariateSeries] = Field(min_length=1, max_length=20)


class AnalyzeExperimentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    control_outcomes: int = Field(ge=0)
    treatment_outcomes: int = Field(ge=0)
    control_variant_name: str = "control"
    treatment_variant_name: str = "treatment"


class ScheduleEvaluationRequest(AnalyzeExperimentRequest):
    horizon_hours: int = Field(default=0, ge=0, le=2160)


class CupedAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    control_post: list[float] = Field(min_length=10, max_length=25000)
    treatment_post: list[float] = Field(min_length=10, max_length=25000)
    control_pre: list[float] = Field(min_length=10, max_length=25000)
    treatment_pre: list[float] = Field(min_length=10, max_length=25000)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)


class CupacAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    control_post: list[float] = Field(min_length=15, max_length=25000)
    treatment_post: list[float] = Field(min_length=15, max_length=25000)
    control_covariates: list[list[float]] = Field(min_length=15, max_length=25000)
    treatment_covariates: list[list[float]] = Field(min_length=15, max_length=25000)
    ridge_alpha: float = Field(default=1.0, ge=0.01, le=1000.0)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)


class SequentialCheckpoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: str = Field(min_length=1, max_length=64)
    control_n: int = Field(ge=1)
    treatment_n: int = Field(ge=1)
    control_conversions: int = Field(ge=0)
    treatment_conversions: int = Field(ge=0)


class SequentialAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    checkpoints: list[SequentialCheckpoint] = Field(min_length=1, max_length=90)
    planned_total_per_arm: int = Field(ge=20)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)
    prior_tau_sq: float = Field(default=0.0025, gt=1e-6, le=0.5)


class BanditArmInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=80)
    trials: int = Field(ge=1)
    conversions: int = Field(ge=0)


class BanditAllocationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    arms: list[BanditArmInput] = Field(min_length=2, max_length=10)
    min_guardrail_floor: float = Field(default=0.10, ge=0.05, le=0.35)


class JourneyPathInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    path: list[str] = Field(min_length=1, max_length=12)
    conversions: float = Field(ge=0.0)
    non_conversions: float = Field(ge=0.0)


class MarketingAttributionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    journeys: list[JourneyPathInput] = Field(min_length=1, max_length=5000)
    markov_blend_lambda: float = Field(default=0.55, ge=0.0, le=1.0)
    channel_reliability_weights: dict[str, float] = Field(default_factory=dict)


def _experiment_or_404(db: Session, workspace_id: str, experiment_id: str) -> ExperimentPlan:
    experiment = db.scalar(
        select(ExperimentPlan).where(
            ExperimentPlan.id == experiment_id,
            ExperimentPlan.workspace_id == workspace_id,
        )
    )
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return experiment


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


@router.post("/{experiment_id}/submit-review")
def submit_experiment_for_review(
    experiment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    if experiment.status == "in_review":
        return {"id": experiment.id, "status": experiment.status}
    if experiment.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft experiments may be submitted for review")
    experiment.status = "in_review"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="experiment.submitted_for_review",
            target_type="experiment_plan",
            target_id=experiment.id,
            safe_metadata={"plan_version": experiment.plan_version},
        )
    )
    db.commit()
    return {"id": experiment.id, "status": experiment.status}


@router.post("/{experiment_id}/approve")
def approve_experiment_plan(
    experiment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Enforce separate-reviewer approval gate before activating an experiment plan (P4.1)."""
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may approve experiment plans")
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    if experiment.status == "active":
        return {"id": experiment.id, "status": experiment.status}
    if experiment.status != "in_review":
        raise HTTPException(status_code=409, detail="Experiment plan must be in_review before approval")

    prior_actors = set(
        db.scalars(
            select(AuditLog.actor_user_id).where(
                AuditLog.workspace_id == principal.workspace_id,
                AuditLog.target_id == experiment.id,
                AuditLog.action.in_(["experiment.created", "experiment.submitted_for_review"]),
            )
        ).all()
    )
    if principal.user_id in prior_actors:
        raise HTTPException(
            status_code=409,
            detail={"code": "SELF_REVIEW_FORBIDDEN", "message": "A separate Owner/Admin reviewer must approve this experiment."},
        )

    experiment.status = "active"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="experiment.approved",
            target_type="experiment_plan",
            target_id=experiment.id,
            safe_metadata={"plan_version": experiment.plan_version, "status": "active"},
        )
    )
    db.commit()
    return {"id": experiment.id, "status": experiment.status}


@router.post("/{experiment_id}/stop")
def stop_experiment(
    experiment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may stop experiments")
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    experiment.status = "stopped"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="experiment.stopped",
            target_type="experiment_plan",
            target_id=experiment.id,
            safe_metadata={"plan_version": experiment.plan_version},
        )
    )
    db.commit()
    return {"id": experiment.id, "status": experiment.status}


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
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)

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
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)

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


def _compute_preassignment_covariates(
    db: Session,
    experiment: ExperimentPlan,
    assignments: list[ExperimentAssignment],
    ctrl_name: str,
    trt_name: str,
) -> list[dict]:
    if len(assignments) < 4:
        return []
    assignment_map = {a.subject_key: (a.variant, a.assigned_at) for a in assignments}
    raw_rows = db.scalars(
        select(RawEvent).where(
            RawEvent.workspace_id == experiment.workspace_id,
            RawEvent.product_id == experiment.product_id,
            RawEvent.environment_id == experiment.environment_id,
        )
    ).all()
    if not raw_rows:
        return []

    buckets: dict[str, dict[str, list[float]]] = defaultdict(lambda: {"control_values": [], "treatment_values": []})
    for ev in raw_rows:
        subject = ev.user_id or ev.anonymous_id
        if not subject or subject not in assignment_map:
            continue
        variant, assigned_at = assignment_map[subject]
        if ev.occurred_at.replace(tzinfo=UTC) > assigned_at.replace(tzinfo=UTC):
            continue
        for key, val in (ev.event_properties or {}).items():
            if isinstance(val, (int, float)) and not isinstance(val, bool):
                arm_key = "control_values" if variant == ctrl_name else "treatment_values" if variant == trt_name else None
                if arm_key:
                    buckets[key][arm_key].append(float(val))
    if not buckets:
        return []
    return compute_covariate_balance([{"name": name, **vals} for name, vals in sorted(buckets.items())])


def _evaluate_preflight_bundle(
    db: Session,
    experiment: ExperimentPlan,
    explicit_covariates: list[dict] | None = None,
) -> dict:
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

    cov_results = (
        explicit_covariates
        if explicit_covariates is not None
        else _compute_preassignment_covariates(db, experiment, list(assignments), ctrl_name, trt_name)
    )

    srm_report = run_hawkguard_srm_plus(
        control_assigned=ctrl_assigned,
        treatment_assigned=trt_assigned,
        expected_control_pct=float((experiment.allocation or {}).get(ctrl_name, 50)),
        expected_treatment_pct=float((experiment.allocation or {}).get(trt_name, 50)),
        strata=strata,
        covariates=cov_results,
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
    covariate_status = "NOT_RUN" if not assignments else "PASS" if srm_report["covariate_balanced"] else "WARNING"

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
            "covariate_balance",
            covariate_status,
            f"Max baseline SMD={srm_report['max_covariate_smd']} (threshold <= 0.10).",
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
    aggregated["covariates"] = cov_results
    return aggregated


@router.post("/{experiment_id}/covariate-check")
def run_covariate_check(
    experiment_id: str,
    payload: CovariateCheckRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Evaluate pre-experiment baseline covariate SMD balance (P4.3)."""
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    cov_results = compute_covariate_balance([c.model_dump() for c in payload.covariates])
    return _evaluate_preflight_bundle(db, experiment, explicit_covariates=cov_results)


@router.post("/{experiment_id}/preflight")
def run_preflight(
    experiment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    return _evaluate_preflight_bundle(db, experiment)


def execute_experiment_evaluation(
    db: Session,
    experiment: ExperimentPlan,
    *,
    control_outcomes: int,
    treatment_outcomes: int,
    control_variant_name: str = "control",
    treatment_variant_name: str = "treatment",
) -> dict:
    """Shared fail-closed fixed-horizon evaluation used by API & background worker."""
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

    ctrl_assigned = sum(1 for a in assignments if a.variant == control_variant_name)
    trt_assigned = sum(1 for a in assignments if a.variant == treatment_variant_name)
    ctrl_exposed = len({e.subject_key for e in exposures if e.variant == control_variant_name})
    trt_exposed = len({e.subject_key for e in exposures if e.variant == treatment_variant_name})

    stats_result = analyze_binary_itt_cace(
        control_assigned=ctrl_assigned,
        control_exposed=ctrl_exposed,
        control_outcomes=control_outcomes,
        treatment_assigned=trt_assigned,
        treatment_exposed=trt_exposed,
        treatment_outcomes=treatment_outcomes,
        dual_exposed_count=preflight["exposure_detail"]["dual_exposed_count"],
        alpha=experiment.alpha or 0.05,
    )
    conclusion = "Valid" if stats_result["itt_p_value"] < (experiment.alpha or 0.05) else "Inconclusive"
    stats_result["preflight_status"] = preflight["status"]
    stats_result["conclusion"] = conclusion

    run = AnalysisRun(
        id=str(uuid.uuid4()),
        workspace_id=experiment.workspace_id,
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
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    return execute_experiment_evaluation(
        db,
        experiment,
        control_outcomes=payload.control_outcomes,
        treatment_outcomes=payload.treatment_outcomes,
        control_variant_name=payload.control_variant_name,
        treatment_variant_name=payload.treatment_variant_name,
    )


@router.post("/{experiment_id}/schedule-evaluation", status_code=202)
def schedule_fixed_horizon_evaluation(
    experiment_id: str,
    payload: ScheduleEvaluationRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Enqueue a fixed-horizon background evaluation job for the worker (P4.4)."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    experiment = _experiment_or_404(db, principal.workspace_id, experiment_id)
    run_at = datetime.now(UTC) + timedelta(hours=payload.horizon_hours)
    job = Job(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=experiment.product_id,
        environment_id=experiment.environment_id,
        job_type="experiments.evaluate_fixed_horizon",
        payload={
            "experiment_id": experiment.id,
            "control_outcomes": payload.control_outcomes,
            "treatment_outcomes": payload.treatment_outcomes,
            "control_variant_name": payload.control_variant_name,
            "treatment_variant_name": payload.treatment_variant_name,
        },
        status="pending",
        available_at=run_at,
    )
    db.add(job)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="experiment.evaluation_scheduled",
            target_type="job",
            target_id=job.id,
            safe_metadata={"experiment_id": experiment.id, "horizon_hours": payload.horizon_hours},
        )
    )
    db.commit()
    return {"job_id": job.id, "status": job.status, "available_at": run_at.isoformat()}


@router.post("/cuped")
def evaluate_hawkvariance_cuped(
    payload: CupedAnalysisRequest,
    principal: Principal = Depends(get_principal),
):
    """Run safety-gated HawkVariance-CUPED variance reduction on paired pre/post arrays."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return run_hawkvariance_cuped(
            control_post=payload.control_post,
            treatment_post=payload.treatment_post,
            control_pre=payload.control_pre,
            treatment_pre=payload.treatment_pre,
            alpha=payload.alpha,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/cupac")
def evaluate_hawkvariance_cupac(
    payload: CupacAnalysisRequest,
    principal: Principal = Depends(get_principal),
):
    """Run K-fold cross-fitted Ridge-regularized multi-covariate CUPAC variance reduction."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return run_hawkvariance_cupac(
            control_post=payload.control_post,
            treatment_post=payload.treatment_post,
            control_covariates=payload.control_covariates,
            treatment_covariates=payload.treatment_covariates,
            ridge_alpha=payload.ridge_alpha,
            alpha=payload.alpha,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/sequential")
def evaluate_sequential_monitor(
    payload: SequentialAnalysisRequest,
    principal: Principal = Depends(get_principal),
):
    """Run HawkPeek-Alpha always-valid mSPRT & Lan-DeMets O'Brien-Fleming sequential monitor."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return run_hawkpeek_sequential(
            checkpoints=[cp.model_dump() for cp in payload.checkpoints],
            planned_total_per_arm=payload.planned_total_per_arm,
            alpha=payload.alpha,
            prior_tau_sq=payload.prior_tau_sq,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/bandit-allocation")
def evaluate_bandit_allocation(
    payload: BanditAllocationRequest,
    principal: Principal = Depends(get_principal),
):
    """Compute SRM-safe Thompson Sampling + UCB1-Tuned adaptive variant allocation."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return compute_bandit_allocation(
            arms=[a.model_dump() for a in payload.arms],
            min_guardrail_floor=payload.min_guardrail_floor,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/marketing-attribution")
def evaluate_marketing_attribution(
    payload: MarketingAttributionRequest,
    principal: Principal = Depends(get_principal),
):
    """Compute hybrid Markov Removal Effect + Shapley marketing attribution."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return compute_markov_shapley_attribution(
            journeys=[j.model_dump() for j in payload.journeys],
            markov_blend_lambda=payload.markov_blend_lambda,
            channel_reliability_weights=payload.channel_reliability_weights,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
