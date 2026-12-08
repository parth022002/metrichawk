from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import Depends, Header, HTTPException, status
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.core.config import get_settings
from metrichawk.db.models import WorkspaceMembership
from metrichawk.db.session import get_db, set_tenant_rls_context


@dataclass(frozen=True)
class Principal:
    user_id: str
    workspace_id: str
    role: str
    mfa_verified: bool = False


@lru_cache(maxsize=4)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url)


def _extract_claim_workspace_id(claims: dict) -> str | None:
    org_id = claims.get("org_id")
    if isinstance(org_id, str) and org_id.strip():
        return org_id.strip()
    org_obj = claims.get("o")
    if isinstance(org_obj, dict):
        nested_id = org_obj.get("id")
        if isinstance(nested_id, str) and nested_id.strip():
            return nested_id.strip()
    return None


def _claims_have_mfa(claims: dict) -> bool:
    """Detect second-factor MFA verification from Clerk `fva` or standard OIDC `amr` claims."""
    fva = claims.get("fva")
    if isinstance(fva, list) and len(fva) >= 2 and isinstance(fva[1], (int, float)) and fva[1] >= 0:
        return True
    amr = claims.get("amr")
    if isinstance(amr, list) and any(str(item).lower() in {"mfa", "totp", "otp", "hwk", "swk"} for item in amr):
        return True
    return False


def require_privileged_mfa(principal: Principal) -> None:
    """Enforce MFA on Owner/Admin governance mutations when REQUIRE_MFA_FOR_PRIVILEGED is enabled."""
    if get_settings().require_mfa_for_privileged and not principal.mfa_verified:
        raise HTTPException(
            status_code=403,
            detail={"code": "MFA_REQUIRED", "message": "Multi-factor authentication is required for this governance action."},
        )


def verify_oidc_bearer_token(token: str) -> dict:
    settings = get_settings()
    if not (settings.oidc_issuer and settings.oidc_jwks_url):
        raise HTTPException(status_code=503, detail="OIDC authentication is not configured")

    try:
        jwks = _get_jwk_client(settings.oidc_jwks_url)
        signing_key = jwks.get_signing_key_from_jwt(token)
        decode_kwargs: dict = {
            "algorithms": ["RS256", "ES256"],
            "issuer": settings.oidc_issuer,
            "options": {"require": ["exp", "iat", "sub", "iss"]},
        }
        if settings.oidc_audience:
            decode_kwargs["audience"] = settings.oidc_audience
            decode_kwargs["options"] = {"require": ["exp", "iat", "sub", "iss", "aud"]}
        return jwt.decode(token, signing_key.key, **decode_kwargs)
    except PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid bearer token") from exc


def get_principal(
    authorization: str | None = Header(default=None),
    x_workspace_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Principal:
    settings = get_settings()

    # Local developer shortcut only. It uses a server-configured workspace and ignores caller scope IDs.
    if settings.environment == "development" and settings.demo_auth_enabled:
        membership = db.scalar(
            select(WorkspaceMembership).where(
                WorkspaceMembership.workspace_id == settings.demo_workspace_id,
                WorkspaceMembership.user_id == settings.demo_user_id,
                WorkspaceMembership.status == "active",
            )
        )
        if membership is None:
            raise HTTPException(status_code=503, detail="Demo workspace is not seeded")
        set_tenant_rls_context(db, settings.demo_workspace_id)
        return Principal(settings.demo_user_id, settings.demo_workspace_id, membership.role, mfa_verified=True)

    if not (settings.oidc_issuer and settings.oidc_jwks_url):
        raise HTTPException(status_code=503, detail="OIDC authentication is not configured")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer token required")

    token = authorization.split(" ", 1)[1].strip()
    claims = verify_oidc_bearer_token(token)

    user_id = str(claims["sub"])
    requested_workspace_id = x_workspace_id or _extract_claim_workspace_id(claims)
    query = select(WorkspaceMembership).where(
        WorkspaceMembership.user_id == user_id,
        WorkspaceMembership.status == "active",
    )
    if requested_workspace_id:
        query = query.where(WorkspaceMembership.workspace_id == requested_workspace_id)
    memberships = list(db.scalars(query.limit(50)).all())
    if not memberships:
        raise HTTPException(status_code=403, detail="No active workspace membership")
    if not requested_workspace_id and len(memberships) > 1:
        raise HTTPException(status_code=400, detail="X-Workspace-Id is required for multiple workspaces")
    selected = memberships[0]
    set_tenant_rls_context(db, selected.workspace_id)
    return Principal(user_id, selected.workspace_id, selected.role, mfa_verified=_claims_have_mfa(claims))
