import hashlib
import re
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.core.config import get_settings
from metrichawk.db.models import AuditLog, Workspace, WorkspaceMembership
from metrichawk.db.session import get_db
from metrichawk.governance.auth import _extract_claim_workspace_id, verify_oidc_bearer_token

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class BootstrapWorkspaceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workspace_name: str | None = Field(default=None, max_length=160)
    workspace_slug: str | None = Field(default=None, max_length=100)


def _personal_workspace_id(user_id: str) -> str:
    digest = hashlib.sha256(user_id.encode("utf-8")).hexdigest()[:32]
    return f"ws_{digest}"


def _extract_claim_org_role(claims: dict) -> str | None:
    raw = claims.get("org_role")
    if isinstance(raw, str) and raw.strip():
        return raw.strip().lower()
    org_obj = claims.get("o")
    if isinstance(org_obj, dict):
        nested_role = org_obj.get("rol")
        if isinstance(nested_role, str) and nested_role.strip():
            return nested_role.strip().lower()
    return None


def _map_clerk_role(raw_role: str | None) -> str:
    if raw_role in {"owner", "org:admin", "admin"}:
        return "owner"
    if raw_role in {"org:member", "member", "analyst"}:
        return "analyst"
    return "read_only"


def _normalize_slug(candidate: str | None, fallback_id: str) -> str:
    if candidate:
        cleaned = re.sub(r"[^a-z0-9-]+", "-", candidate.strip().lower()).strip("-")
        if cleaned:
            return cleaned[:80]
    return f"ws-{re.sub(r'[^a-z0-9]+', '', fallback_id.lower())[:16]}"


@router.get("/me")
def get_auth_session(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    if settings.environment == "development" and settings.demo_auth_enabled:
        memberships = list(
            db.scalars(
                select(WorkspaceMembership).where(
                    WorkspaceMembership.user_id == settings.demo_user_id,
                    WorkspaceMembership.status == "active",
                )
            ).all()
        )
        return {
            "authenticated": True,
            "mode": "demo",
            "user_id": settings.demo_user_id,
            "claim_org_id": None,
            "memberships": [
                {"workspace_id": m.workspace_id, "role": m.role, "status": m.status} for m in memberships
            ],
        }

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer token required")

    token = authorization.split(" ", 1)[1].strip()
    claims = verify_oidc_bearer_token(token)
    user_id = str(claims["sub"])
    claim_org_id = _extract_claim_workspace_id(claims)
    memberships = list(
        db.scalars(
            select(WorkspaceMembership).where(
                WorkspaceMembership.user_id == user_id,
                WorkspaceMembership.status == "active",
            )
        ).all()
    )
    return {
        "authenticated": True,
        "mode": "oidc",
        "user_id": user_id,
        "claim_org_id": claim_org_id,
        "memberships": [
            {"workspace_id": m.workspace_id, "role": m.role, "status": m.status} for m in memberships
        ],
    }


@router.post("/bootstrap")
def bootstrap_workspace(
    payload: BootstrapWorkspaceRequest | None = None,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """Idempotently provision a MetricHawk workspace & membership from a verified Clerk JWT."""
    settings = get_settings()
    if settings.environment == "development" and settings.demo_auth_enabled:
        return {
            "workspace_id": settings.demo_workspace_id,
            "workspace_name": "Demo Workspace",
            "role": "owner",
            "created": False,
        }

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer token required")

    token = authorization.split(" ", 1)[1].strip()
    claims = verify_oidc_bearer_token(token)
    user_id = str(claims["sub"])
    claim_org_id = _extract_claim_workspace_id(claims)

    if claim_org_id:
        target_workspace_id = claim_org_id if len(claim_org_id) <= 36 else _personal_workspace_id(claim_org_id)
        role = _map_clerk_role(_extract_claim_org_role(claims))
        default_name = "Team Workspace"
    else:
        target_workspace_id = _personal_workspace_id(user_id)
        role = "owner"
        default_name = "Personal Workspace"

    workspace = db.scalar(select(Workspace).where(Workspace.id == target_workspace_id))
    created_workspace = False
    if workspace is None:
        desired_name = (payload.workspace_name.strip() if payload and payload.workspace_name else "") or default_name
        base_slug = _normalize_slug(payload.workspace_slug if payload else None, target_workspace_id)
        slug_taken = db.scalar(select(Workspace.id).where(Workspace.slug == base_slug))
        final_slug = f"{base_slug}-{target_workspace_id[-6:]}" if slug_taken else base_slug
        workspace = Workspace(id=target_workspace_id, name=desired_name[:160], slug=final_slug[:100])
        db.add(workspace)
        created_workspace = True

    membership = db.scalar(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == target_workspace_id,
            WorkspaceMembership.user_id == user_id,
        )
    )
    created_membership = False
    if membership is None:
        membership = WorkspaceMembership(
            id=str(uuid.uuid4()),
            workspace_id=target_workspace_id,
            user_id=user_id,
            role=role,
            status="active",
        )
        db.add(membership)
        created_membership = True
    elif membership.status != "active":
        membership.status = "active"
        membership.role = role

    if created_workspace or created_membership:
        db.add(
            AuditLog(
                id=str(uuid.uuid4()),
                workspace_id=target_workspace_id,
                actor_user_id=user_id,
                action="workspace.bootstrapped",
                target_type="workspace",
                target_id=target_workspace_id,
                safe_metadata={"clerk_org_scoped": bool(claim_org_id), "role": membership.role},
            )
        )
        db.commit()

    return {
        "workspace_id": workspace.id,
        "workspace_name": workspace.name,
        "role": membership.role,
        "created": created_workspace or created_membership,
    }
