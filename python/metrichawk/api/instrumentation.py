import uuid

from fastapi import APIRouter, Depends, HTTPException
from jsonschema import Draft202012Validator
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.db.models import (
    AuditLog,
    Environment,
    EventQualityIssue,
    EventSchema,
    ExperimentPlan,
    MetricContract,
    Product,
)
from metrichawk.db.session import get_db
from metrichawk.events.schemas import FORBIDDEN_PROPERTY_NAMES
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.quality.hawkdrift import compute_hawkdrift_psi
from metrichawk.quality.hawktrace import compute_schema_diff, evaluate_blast_radius
from metrichawk.quality.webaudit import audit_html_instrumentation, fetch_and_audit_public_url

router = APIRouter(prefix="/api/v1/instrumentation", tags=["instrumentation"])


class EventSchemaDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_name: str = Field(pattern=r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$", max_length=120)
    version: int = Field(ge=1)
    event_properties_schema: dict
    owner: str = Field(min_length=2, max_length=255)


def _validate_schema_privacy(schema: dict) -> None:
    """Reject schemas that try to allow direct identifiers or arbitrary untyped properties."""
    def walk(node):
        if isinstance(node, dict):
            properties = node.get("properties")
            if isinstance(properties, dict):
                for key, child in properties.items():
                    if key.strip().lower() in FORBIDDEN_PROPERTY_NAMES:
                        raise ValueError(f"Sensitive property '{key}' is not allowed in event contracts")
                    walk(child)
            for key in ("items", "additionalProperties", "not", "oneOf", "anyOf", "allOf"):
                child = node.get(key)
                if isinstance(child, dict):
                    walk(child)
                elif isinstance(child, list):
                    for item in child:
                        walk(item)

    if schema.get("type") != "object" or schema.get("additionalProperties") is not False:
        raise ValueError("Event property schemas must be an object with additionalProperties=false")
    walk(schema)


@router.get("/schemas")
def list_schemas(
    product_id: str | None = None,
    environment_id: str | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    query = select(EventSchema).where(EventSchema.workspace_id == principal.workspace_id)
    if product_id:
        query = query.where(EventSchema.product_id == product_id)
    if environment_id:
        query = query.where(EventSchema.environment_id == environment_id)
    rows = db.scalars(query.order_by(EventSchema.event_name, EventSchema.version.desc())).all()
    return {
        "items": [
            {
                "id": row.id,
                "event_name": row.event_name,
                "version": row.version,
                "status": row.status,
                "owner": row.owner,
                "schema": row.schema_json,
            }
            for row in rows
        ]
    }


@router.post("/schemas", status_code=201)
def create_schema(
    payload: EventSchemaDraft,
    product_id: str,
    environment_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    product = db.scalar(select(Product).where(Product.id == product_id, Product.workspace_id == principal.workspace_id))
    environment = db.scalar(
        select(Environment).where(
            Environment.id == environment_id,
            Environment.product_id == product_id,
            Environment.workspace_id == principal.workspace_id,
        )
    )
    if not product or not environment:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")
    try:
        Draft202012Validator.check_schema(payload.event_properties_schema)
        _validate_schema_privacy(payload.event_properties_schema)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid or unsafe event property schema") from exc
    existing = db.scalar(
        select(EventSchema.id).where(
            EventSchema.environment_id == environment_id,
            EventSchema.event_name == payload.event_name,
            EventSchema.version == payload.version,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Event schema version already exists")
    row = EventSchema(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=product_id,
        environment_id=environment_id,
        event_name=payload.event_name,
        version=payload.version,
        status="draft",
        schema_json=payload.event_properties_schema,
        owner=payload.owner,
    )
    db.add(row)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="event_schema.created",
            target_type="event_schema",
            target_id=row.id,
            safe_metadata={"event_name": row.event_name, "version": row.version, "status": "draft"},
        )
    )
    db.commit()
    return {"id": row.id, "event_name": row.event_name, "version": row.version, "status": row.status}


def _dependent_active_metrics(db: Session, workspace_id: str, product_id: str, event_name: str) -> list[dict[str, str]]:
    contracts = db.scalars(
        select(MetricContract).where(
            MetricContract.workspace_id == workspace_id,
            MetricContract.product_id == product_id,
            MetricContract.status == "approved",
        )
    ).all()
    impacted = []
    for c in contracts:
        haystack = f"{c.numerator} {c.denominator} {c.formula_description}"
        if event_name in haystack:
            impacted.append({"id": c.id, "slug": c.slug, "name": c.name, "version": str(c.version)})
    return impacted


@router.post("/schemas/{schema_id}/submit-review")
def submit_schema_for_review(
    schema_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    row = db.scalar(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.workspace_id == principal.workspace_id))
    if not row:
        raise HTTPException(status_code=404, detail="Event schema not found")
    if row.status == "in_review":
        return {"id": row.id, "status": row.status, "version": row.version}
    if row.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft event schemas may be submitted for review")
    Draft202012Validator.check_schema(row.schema_json)
    _validate_schema_privacy(row.schema_json)
    row.status = "in_review"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="event_schema.submitted_for_review",
            target_type="event_schema",
            target_id=row.id,
            safe_metadata={"event_name": row.event_name, "version": row.version},
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status, "version": row.version}


@router.post("/schemas/{schema_id}/approve")
def approve_schema(schema_id: str, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may approve event schemas")
    row = db.scalar(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.workspace_id == principal.workspace_id))
    if not row:
        raise HTTPException(status_code=404, detail="Event schema not found")
    if row.status == "approved":
        return {"id": row.id, "status": row.status, "version": row.version}
    if row.status not in {"draft", "in_review"}:
        raise HTTPException(status_code=409, detail="Only draft or in_review event schemas may be approved")
    Draft202012Validator.check_schema(row.schema_json)
    row.status = "approved"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="event_schema.approved",
            target_type="event_schema",
            target_id=row.id,
            safe_metadata={"event_name": row.event_name, "version": row.version},
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status, "version": row.version}


@router.post("/schemas/{schema_id}/deprecate")
def deprecate_schema(schema_id: str, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may deprecate event schemas")
    row = db.scalar(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.workspace_id == principal.workspace_id))
    if not row:
        raise HTTPException(status_code=404, detail="Event schema not found")
    if row.status not in {"approved", "deprecated"}:
        raise HTTPException(status_code=409, detail="Only approved schemas may be deprecated")
    impacted = _dependent_active_metrics(db, principal.workspace_id, row.product_id, row.event_name)
    row.status = "deprecated"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="event_schema.deprecated",
            target_type="event_schema",
            target_id=row.id,
            safe_metadata={
                "event_name": row.event_name,
                "version": row.version,
                "impacted_metric_count": len(impacted),
            },
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status, "version": row.version, "impacted_metrics": impacted}


@router.post("/schemas/{schema_id}/retire")
def retire_schema(
    schema_id: str,
    force: bool = False,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may retire event schemas")
    row = db.scalar(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.workspace_id == principal.workspace_id))
    if not row:
        raise HTTPException(status_code=404, detail="Event schema not found")
    if row.status == "retired":
        return {"id": row.id, "status": row.status, "version": row.version}
    if row.status not in {"approved", "deprecated"}:
        raise HTTPException(status_code=409, detail="Only approved or deprecated schemas may be retired")

    impacted = _dependent_active_metrics(db, principal.workspace_id, row.product_id, row.event_name)
    if impacted and not (force and principal.role == "owner"):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "ACTIVE_METRIC_DEPENDENCIES",
                "message": "Schema is referenced by active approved metric contracts; retire or update metrics first.",
                "blocking_metrics": impacted,
            },
        )

    row.status = "retired"
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="event_schema.retired",
            target_type="event_schema",
            target_id=row.id,
            safe_metadata={"event_name": row.event_name, "version": row.version, "forced": bool(force)},
        )
    )
    db.commit()
    return {"id": row.id, "status": row.status, "version": row.version}


@router.get("/schemas/{schema_id}/diff")
def diff_schema_with_previous(
    schema_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """HawkTrace structural diff comparing an event schema against its immediate prior version."""
    curr = db.scalar(select(EventSchema).where(EventSchema.id == schema_id, EventSchema.workspace_id == principal.workspace_id))
    if not curr:
        raise HTTPException(status_code=404, detail="Event schema not found")
    prev = db.scalar(
        select(EventSchema)
        .where(
            EventSchema.environment_id == curr.environment_id,
            EventSchema.event_name == curr.event_name,
            EventSchema.version < curr.version,
        )
        .order_by(EventSchema.version.desc())
        .limit(1)
    )
    if not prev:
        return {"event_name": curr.event_name, "current_version": curr.version, "previous_version": None, "diffs": []}
    diffs = compute_schema_diff(prev.schema_json, curr.schema_json)
    return {
        "event_name": curr.event_name,
        "current_version": curr.version,
        "previous_version": prev.version,
        "has_breaking_changes": any(d.breaking for d in diffs),
        "diffs": [d.__dict__ for d in diffs],
    }


@router.get("/blast-radius/{event_name}")
def get_event_blast_radius(
    event_name: str,
    product_id: str | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """HawkTrace DAG traversal tracing event defects to Metric Contracts and Experiments."""
    issues_q = select(EventQualityIssue).where(
        EventQualityIssue.workspace_id == principal.workspace_id,
        EventQualityIssue.event_name == event_name,
    )
    if product_id:
        issues_q = issues_q.where(EventQualityIssue.product_id == product_id)
    issue_rows = db.scalars(issues_q).all()

    metrics_q = select(MetricContract).where(MetricContract.workspace_id == principal.workspace_id)
    if product_id:
        metrics_q = metrics_q.where(MetricContract.product_id == product_id)
    metrics = db.scalars(metrics_q).all()

    metric_deps: dict[str, list[str]] = {}
    for m in metrics:
        haystack = f"{m.numerator} {m.denominator} {m.formula_description}"
        if event_name in haystack:
            metric_deps[m.id] = [event_name]
        else:
            metric_deps[m.id] = []

    exp_q = select(ExperimentPlan).where(ExperimentPlan.workspace_id == principal.workspace_id)
    if product_id:
        exp_q = exp_q.where(ExperimentPlan.product_id == product_id)
    experiments = db.scalars(exp_q).all()

    exp_deps = {
        ex.id: {
            "primary_metric_id": ex.primary_metric_contract_id,
            "guardrail_metric_ids": ex.guardrail_metric_ids or [],
            "exposure_event": "",
        }
        for ex in experiments
    }

    report = evaluate_blast_radius(
        event_name=event_name,
        issues=[{"event_name": r.event_name, "code": r.code, "severity": r.severity} for r in issue_rows],
        metric_dependencies=metric_deps,
        experiment_dependencies=exp_deps,
    )
    return report.__dict__


class PropertyDriftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_name: str = Field(pattern=r"^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$", max_length=120)
    property_name: str = Field(min_length=1, max_length=80)
    baseline_counts: dict[str, int]
    observed_counts: dict[str, int]
    min_baseline_events: int = Field(default=50, ge=1, le=100000)


@router.post("/property-drift")
def analyze_property_drift(
    payload: PropertyDriftRequest,
    principal: Principal = Depends(get_principal),
):
    """Run HawkDrift-PSI semantic distribution shift analysis over non-PII enum/bucket properties."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        return compute_hawkdrift_psi(
            event_name=payload.event_name,
            property_name=payload.property_name,
            baseline_counts=payload.baseline_counts,
            observed_counts=payload.observed_counts,
            min_baseline_events=payload.min_baseline_events,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class AuditSiteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    url: str = Field(min_length=8, max_length=512)
    html_snapshot: str | None = Field(default=None, max_length=1_500_000)


@router.post("/audit-site")
def audit_public_site_instrumentation(
    payload: AuditSiteRequest,
    principal: Principal = Depends(get_principal),
):
    """HawkAudit-Web: SSRF-safe public site scraper & instrumentation schema synthesizer."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    try:
        if payload.html_snapshot is not None:
            from metrichawk.quality.webaudit import validate_public_http_url
            safe_url = validate_public_http_url(payload.url, resolve_dns=False)
            return audit_html_instrumentation(url=safe_url, html=payload.html_snapshot)
        return fetch_and_audit_public_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Public site audit failed: {exc}") from exc
