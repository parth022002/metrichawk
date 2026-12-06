import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from metrichawk.db.models import AnalysisRun, AuditLog, ExperimentPlan, MetricContract, Product
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.metrics.contracts import MetricContractDraft

router = APIRouter(prefix="/api/v1/metrics", tags=["metrics"])


def _product_or_404(db: Session, workspace_id: str, product_id: str) -> Product:
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.workspace_id == workspace_id)
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in this workspace")
    return product


@router.get("/contracts")
def list_contracts(
    product_id: str | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    query = select(MetricContract).where(MetricContract.workspace_id == principal.workspace_id)
    if product_id:
        query = query.where(MetricContract.product_id == product_id)
    rows = db.scalars(query.order_by(MetricContract.created_at.desc())).all()
    return {"items": [
        {"id": x.id, "name": x.name, "slug": x.slug, "owner": x.owner, "version": x.version,
         "status": x.status, "unit": x.unit, "formula_description": x.formula_description}
        for x in rows
    ]}


@router.post("/contracts", status_code=201)
def create_contract(
    payload: MetricContractDraft,
    product_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    _product_or_404(db, principal.workspace_id, product_id)
    existing = db.scalar(
        select(MetricContract.id).where(
            MetricContract.workspace_id == principal.workspace_id,
            MetricContract.slug == payload.slug,
            MetricContract.version == 1,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="Metric slug/version already exists")
    contract = MetricContract(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, product_id=product_id,
        version=1, status="draft", **payload.model_dump(),
    )
    db.add(contract)
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="metric_contract.created", target_type="metric_contract", target_id=contract.id,
        safe_metadata={"version": 1, "status": "draft"},
    ))
    db.commit()
    return {"id": contract.id, "name": contract.name, "slug": contract.slug,
            "version": contract.version, "status": contract.status}


@router.post("/contracts/{contract_id}/approve")
def approve_contract(
    contract_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may approve a metric contract")
    contract = db.scalar(select(MetricContract).where(
        MetricContract.id == contract_id,
        MetricContract.workspace_id == principal.workspace_id,
    ))
    if not contract:
        raise HTTPException(status_code=404, detail="Metric contract not found")
    if contract.status == "approved":
        return {"id": contract.id, "status": contract.status, "version": contract.version}
    if contract.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft contracts may be approved")
    # The model requires every contract field; an approval audit record is still mandatory.
    contract.status = "approved"
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="metric_contract.approved", target_type="metric_contract", target_id=contract.id,
        safe_metadata={"version": contract.version},
    ))
    db.commit()
    return {"id": contract.id, "status": contract.status, "version": contract.version}


@router.post("/contracts/{contract_id}/new-version", status_code=201)
def create_contract_version(
    contract_id: str,
    payload: MetricContractDraft,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Create a new immutable draft version without altering prior metric contract versions."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    base = db.scalar(
        select(MetricContract).where(
            MetricContract.id == contract_id,
            MetricContract.workspace_id == principal.workspace_id,
        )
    )
    if not base:
        raise HTTPException(status_code=404, detail="Metric contract not found")
    if payload.slug != base.slug:
        raise HTTPException(status_code=400, detail="Version bump must preserve the metric contract slug")

    max_ver = int(
        db.scalar(
            select(func.max(MetricContract.version)).where(
                MetricContract.workspace_id == principal.workspace_id,
                MetricContract.slug == base.slug,
            )
        )
        or base.version
    )
    next_ver = max_ver + 1
    new_contract = MetricContract(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=base.product_id,
        version=next_ver,
        status="draft",
        **payload.model_dump(),
    )
    db.add(new_contract)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="metric_contract.version_created",
            target_type="metric_contract",
            target_id=new_contract.id,
            safe_metadata={"slug": new_contract.slug, "previous_version": base.version, "version": next_ver},
        )
    )
    db.commit()
    return {
        "id": new_contract.id,
        "slug": new_contract.slug,
        "version": new_contract.version,
        "status": new_contract.status,
    }


@router.get("/contracts/{contract_id}/provenance")
def get_contract_provenance(
    contract_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Return canonical calculation provenance and downstream consumer dependencies."""
    contract = db.scalar(
        select(MetricContract).where(
            MetricContract.id == contract_id,
            MetricContract.workspace_id == principal.workspace_id,
        )
    )
    if not contract:
        raise HTTPException(status_code=404, detail="Metric contract not found")

    experiments = db.scalars(
        select(ExperimentPlan).where(
            ExperimentPlan.workspace_id == principal.workspace_id,
            ExperimentPlan.product_id == contract.product_id,
        )
    ).all()
    dependent_experiments = [
        {"id": ex.id, "name": ex.name, "status": ex.status, "plan_version": ex.plan_version}
        for ex in experiments
        if ex.primary_metric_contract_id == contract.id
        or contract.id in (ex.guardrail_metric_ids or [])
    ]

    runs = db.scalars(
        select(AnalysisRun).where(
            AnalysisRun.workspace_id == principal.workspace_id,
            AnalysisRun.metric_contract_id == contract.id,
        )
    ).all()
    saved_segments = [
        {
            "id": r.id,
            "name": (r.result_json or {}).get("name", r.id),
            "version": (r.result_json or {}).get("version", 1),
        }
        for r in runs
        if r.method_version == "saved_segment_v1"
    ]

    return {
        "id": contract.id,
        "slug": contract.slug,
        "name": contract.name,
        "version": contract.version,
        "status": contract.status,
        "how_it_is_calculated": {
            "purpose": contract.purpose,
            "formula_description": contract.formula_description,
            "numerator": contract.numerator,
            "denominator": contract.denominator,
            "eligible_population": contract.eligible_population,
            "time_window": contract.time_window,
            "timezone": contract.timezone,
            "maturity_policy": contract.maturity_policy,
            "known_limitations": contract.known_limitations,
            "owner": contract.owner,
        },
        "canonical_sql_template": (
            f"-- MetricHawk Canonical Contract: {contract.slug} v{contract.version}\n"
            f"SELECT COUNT(DISTINCT CASE WHEN numerator_match THEN unit_key END)::float\n"
            f"     / NULLIF(COUNT(DISTINCT CASE WHEN eligible_match THEN unit_key END), 0) AS metric_value\n"
            f"FROM raw_events\n"
            f"WHERE workspace_id = :workspace_id AND product_id = :product_id AND environment_id = :environment_id;\n"
            f"-- Timezone: {contract.timezone} | Window: {contract.time_window}"
        ),
        "consumer_dependencies": {
            "experiments": dependent_experiments,
            "saved_segments": saved_segments,
            "analysis_run_count": len([r for r in runs if r.method_version != "saved_segment_v1"]),
        },
    }
