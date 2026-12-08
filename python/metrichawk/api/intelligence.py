from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.db.models import AnalysisRun, Environment, Product
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.orchestrator import run_unified_intelligence_pipeline

router = APIRouter(prefix="/api/v1/intelligence", tags=["intelligence"])


class UnifiedPipelineRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str | None = None
    environment_id: str | None = None
    experiment_id: str | None = None
    question: str = Field(
        default="Summarize instrumentation health, cohort ML forecast, experiment causality, and attribution.",
        min_length=5,
        max_length=400,
    )
    markov_blend_lambda: float = Field(default=0.55, ge=0.0, le=1.0)
    audit_url: str | None = Field(default=None, max_length=512)
    audit_html_snapshot: str | None = Field(default=None, max_length=1_500_000)
    journeys: list[dict[str, Any]] | None = None
    bandit_arms: list[dict[str, Any]] | None = None


@router.post("/run")
def execute_unified_pipeline(
    payload: UnifiedPipelineRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Run the 5-stage synchronized quality -> ML -> stats -> attribution -> AI pipeline."""
    product_id = payload.product_id
    if not product_id:
        prod = db.scalar(select(Product).where(Product.workspace_id == principal.workspace_id).limit(1))
        if not prod:
            raise HTTPException(status_code=404, detail="No product configured in workspace")
        product_id = prod.id
    else:
        prod = db.scalar(
            select(Product).where(Product.id == product_id, Product.workspace_id == principal.workspace_id)
        )
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found in workspace")

    env_id = payload.environment_id
    if not env_id:
        env = db.scalar(
            select(Environment).where(
                Environment.product_id == product_id,
                Environment.workspace_id == principal.workspace_id,
            ).limit(1)
        )
        if not env:
            raise HTTPException(status_code=404, detail="No environment configured for product")
        env_id = env.id
    else:
        env = db.scalar(
            select(Environment).where(
                Environment.id == env_id,
                Environment.product_id == product_id,
                Environment.workspace_id == principal.workspace_id,
            )
        )
        if not env:
            raise HTTPException(status_code=404, detail="Environment not found in workspace")

    try:
        return run_unified_intelligence_pipeline(
            db,
            workspace_id=principal.workspace_id,
            product_id=product_id,
            environment_id=env_id,
            actor_user_id=principal.user_id,
            question=payload.question,
            experiment_id=payload.experiment_id,
            markov_blend_lambda=payload.markov_blend_lambda,
            audit_url=payload.audit_url,
            audit_html_snapshot=payload.audit_html_snapshot,
            journeys=payload.journeys,
            bandit_arms=payload.bandit_arms,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/runs")
def list_unified_runs(
    limit: int = 10,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """List persisted unified intelligence runs with reconciliation status for this workspace."""
    rows = db.scalars(
        select(AnalysisRun)
        .where(
            AnalysisRun.workspace_id == principal.workspace_id,
            AnalysisRun.method_version == "unified_intelligence_v1",
        )
        .order_by(AnalysisRun.created_at.desc())
        .limit(min(50, max(1, limit)))
    ).all()
    return {
        "items": [
            {
                "analysis_run_id": r.id,
                "product_id": r.product_id,
                "status": r.status,
                "filters_hash": r.filters_hash,
                "summary": r.result_json,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
