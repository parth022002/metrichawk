from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.ai.explainer import EvidenceExplainer, reconcile_explanation_claims
from metrichawk.db.models import AnalysisRun
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


class ExplainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis_run_id: str
    question: str = Field(min_length=5, max_length=1000)


class VerifyBriefRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis_run_id: str
    draft_text: str = Field(min_length=10, max_length=4000)
    preflight_status: str = Field(default="PASS", pattern=r"^(PASS|WARNING|BLOCKED)$")
    conclusion: str = Field(default="Valid", pattern=r"^(Valid|Inconclusive|Underpowered|Blocked)$")


def _build_result_object(run: AnalysisRun) -> dict:
    return {
        "result_id": run.id,
        "analysis_run_id": run.id,
        "metric_contract_id": run.metric_contract_id,
        "metric_version": run.metric_version,
        "workspace_id": run.workspace_id,
        "product_id": run.product_id,
        "filters_hash": run.filters_hash,
        "method_version": run.method_version,
        "result": run.result_json,
    }


@router.post("/explain")
def explain(
    payload: ExplainRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    run = db.scalar(
        select(AnalysisRun).where(
            AnalysisRun.id == payload.analysis_run_id,
            AnalysisRun.workspace_id == principal.workspace_id,
            AnalysisRun.status == "completed",
        )
    )
    if not run:
        raise HTTPException(status_code=404, detail={"code": "RESULT_NOT_FOUND"})
    try:
        return EvidenceExplainer().explain(result_object=_build_result_object(run), question=payload.question)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "INVALID_EVIDENCE", "message": str(exc)}) from exc


@router.post("/verify-brief")
def verify_brief(
    payload: VerifyBriefRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """HawkVerify-AI deterministic numeric & causal claim compiler."""
    run = db.scalar(
        select(AnalysisRun).where(
            AnalysisRun.id == payload.analysis_run_id,
            AnalysisRun.workspace_id == principal.workspace_id,
            AnalysisRun.status == "completed",
        )
    )
    if not run:
        raise HTTPException(status_code=404, detail={"code": "RESULT_NOT_FOUND"})
    return reconcile_explanation_claims(
        draft_text=payload.draft_text,
        result_object=_build_result_object(run),
        preflight_status=payload.preflight_status,
        conclusion=payload.conclusion,
    )
