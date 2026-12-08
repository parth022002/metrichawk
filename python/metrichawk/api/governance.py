import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.core.observability import emit_observability_check, get_observability_status
from metrichawk.db.models import AuditLog, Environment, Job, Product
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal, require_privileged_mfa
from metrichawk.governance.exports import build_scoped_csv

router = APIRouter(prefix="/api/v1/governance", tags=["governance"])


class ErasureRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    subject_key: str = Field(min_length=2, max_length=160)
    reason_code: str = Field(pattern=r"^(DPDP_ERASURE_REQUEST|CONSENT_WITHDRAWN|INTERNAL_QA_PURGE)$")


class ReErasureReplayRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    restore_label: str = Field(min_length=2, max_length=120)


class ScopedExportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    report_name: str = Field(min_length=2, max_length=120)
    environment: str = Field(pattern=r"^(development|staging|production)$")
    headers: list[str] = Field(min_length=1)
    rows: list[list[Any]] = Field(default_factory=list)
    metric_versions: list[str] = Field(default_factory=list)


@router.get("/audit")
def list_audit_events(
    limit: int = 100,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if limit < 1 or limit > 500:
        raise HTTPException(status_code=400, detail="limit must be between 1 and 500")
    rows = db.scalars(
        select(AuditLog)
        .where(AuditLog.workspace_id == principal.workspace_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": r.id,
                "actor_user_id": r.actor_user_id,
                "action": r.action,
                "target_type": r.target_type,
                "target_id": r.target_id,
                "safe_metadata": r.safe_metadata,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/erasure", status_code=202)
def request_subject_erasure(
    payload: ErasureRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Queue a durable background erasure job across raw events and quality diagnostics."""
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only Owner/Admin may submit erasure jobs")
    require_privileged_mfa(principal)
    product = db.scalar(
        select(Product).where(Product.id == payload.product_id, Product.workspace_id == principal.workspace_id)
    )
    environment = db.scalar(
        select(Environment).where(
            Environment.id == payload.environment_id,
            Environment.product_id == payload.product_id,
            Environment.workspace_id == principal.workspace_id,
        )
    )
    if not product or not environment:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")

    job = Job(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=payload.product_id,
        environment_id=payload.environment_id,
        job_type="governance.execute_erasure",
        payload={"subject_key": payload.subject_key, "reason_code": payload.reason_code},
        status="pending",
    )
    db.add(job)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="privacy.erasure_queued",
            target_type="job",
            target_id=job.id,
            safe_metadata={"reason_code": payload.reason_code, "environment_id": payload.environment_id},
        )
    )
    db.commit()
    return {"job_id": job.id, "status": job.status}


@router.post("/export")
def create_safe_csv_export(
    payload: ScopedExportRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Generate a formula-injection-neutralized CSV export with embedded scope metadata."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role for export")

    csv_text = build_scoped_csv(
        headers=payload.headers,
        rows=payload.rows,
        metadata={
            "workspace_id": principal.workspace_id,
            "environment": payload.environment,
            "metric_versions": ";".join(payload.metric_versions) or "unspecified",
            "exported_by": principal.user_id,
        },
    )
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="export.csv_generated",
            target_type="export",
            target_id=payload.report_name,
            safe_metadata={"row_count": len(payload.rows), "environment": payload.environment},
        )
    )
    db.commit()
    return Response(content=csv_text, media_type="text/csv")


@router.post("/observability/verify")
def verify_observability(
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Owner/Admin diagnostic endpoint emitting a PII-free verification event to Sentry."""
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only Owner/Admin may trigger observability checks")
    require_privileged_mfa(principal)
    event_id = emit_observability_check(actor_role=principal.role)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="observability.verified",
            target_type="sentry",
            target_id=event_id or "disabled",
            safe_metadata={"sentry_enabled": bool(event_id)},
        )
    )
    db.commit()
    return {**get_observability_status(), "verification_event_id": event_id}


@router.post("/re-erasure-replay", status_code=202)
def queue_re_erasure_replay(
    payload: ReErasureReplayRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Queue post-restore re-erasure replay so erased subjects never reappear after DB recovery (P5.1)."""
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only Owner/Admin may trigger re-erasure replay")
    require_privileged_mfa(principal)
    product = db.scalar(
        select(Product).where(Product.id == payload.product_id, Product.workspace_id == principal.workspace_id)
    )
    environment = db.scalar(
        select(Environment).where(
            Environment.id == payload.environment_id,
            Environment.product_id == payload.product_id,
            Environment.workspace_id == principal.workspace_id,
        )
    )
    if not product or not environment:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")

    job = Job(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=payload.product_id,
        environment_id=payload.environment_id,
        job_type="governance.replay_erasures",
        payload={"restore_label": payload.restore_label},
        status="pending",
    )
    db.add(job)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="privacy.re_erasure_replay_queued",
            target_type="job",
            target_id=job.id,
            safe_metadata={"restore_label": payload.restore_label, "environment_id": payload.environment_id},
        )
    )
    db.commit()
    return {"job_id": job.id, "status": job.status, "restore_label": payload.restore_label}
