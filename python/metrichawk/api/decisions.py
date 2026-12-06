import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.db.models import (
    AnalysisRun,
    AuditLog,
    DecisionRecord,
    ExperimentPlan,
    ExperimentResult,
    WorkspaceMembership,
)
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal

router = APIRouter(prefix="/api/v1/decisions", tags=["decisions"])


class DecisionDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    experiment_id: str
    decision: str = Field(pattern=r"^(ship|iterate|stop|continue|inconclusive)$")
    rationale: str = Field(min_length=10)
    caveats: list[str] = Field(default_factory=list)
    owner_user_id: str = Field(min_length=1)
    follow_up_at: datetime | None = None
    analysis_run_id: str | None = None


@router.get("")
def list_decisions(db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    rows = db.scalars(select(DecisionRecord).where(
        DecisionRecord.workspace_id == principal.workspace_id
    ).order_by(DecisionRecord.created_at.desc()).limit(100)).all()
    return {"items": [
        {"id": x.id, "experiment_id": x.experiment_id, "decision": x.decision,
         "rationale": x.rationale, "approver_user_id": x.approver_user_id,
         "owner_user_id": x.owner_user_id, "follow_up_at": x.follow_up_at.isoformat() if x.follow_up_at else None,
         "created_at": x.created_at.isoformat()}
        for x in rows
    ]}


@router.post("", status_code=201)
def create_decision(payload: DecisionDraft, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    experiment = db.scalar(select(ExperimentPlan).where(
        ExperimentPlan.id == payload.experiment_id,
        ExperimentPlan.workspace_id == principal.workspace_id,
    ))
    if not experiment:
        raise HTTPException(status_code=404, detail="Experiment not found")
    owner_membership = db.scalar(select(WorkspaceMembership).where(
        WorkspaceMembership.workspace_id == principal.workspace_id,
        WorkspaceMembership.user_id == payload.owner_user_id,
        WorkspaceMembership.status == "active",
    ))
    if not owner_membership:
        raise HTTPException(status_code=400, detail="Decision owner must be an active member of this workspace")
    if payload.analysis_run_id:
        analysis_run = db.scalar(select(AnalysisRun).where(
            AnalysisRun.id == payload.analysis_run_id,
            AnalysisRun.workspace_id == principal.workspace_id,
            AnalysisRun.product_id == experiment.product_id,
            AnalysisRun.status == "completed",
        ))
        experiment_result = db.scalar(select(ExperimentResult).where(
            ExperimentResult.experiment_id == experiment.id,
            ExperimentResult.analysis_run_id == payload.analysis_run_id,
        ))
        if not analysis_run or not experiment_result:
            raise HTTPException(status_code=400, detail="Analysis run must be completed and linked to this experiment")
    else:
        raise HTTPException(status_code=400, detail="An evidence-linked analysis_run_id is required")
    record = DecisionRecord(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, product_id=experiment.product_id,
        experiment_id=experiment.id, analysis_run_id=payload.analysis_run_id, decision=payload.decision,
        rationale=payload.rationale, caveats=payload.caveats, approver_user_id=principal.user_id,
        owner_user_id=payload.owner_user_id, follow_up_at=payload.follow_up_at,
    )
    db.add(record)
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="decision.created", target_type="decision_record", target_id=record.id,
        safe_metadata={"decision": payload.decision, "experiment_id": experiment.id},
    ))
    db.commit()
    return {"id": record.id, "decision": record.decision, "status": "saved"}
