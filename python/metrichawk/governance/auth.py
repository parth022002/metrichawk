from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.core.config import get_settings
from metrichawk.db.models import WorkspaceMembership
from metrichawk.db.session import get_db


@dataclass(frozen=True)
class Principal:
    user_id: str
    workspace_id: str
    role: str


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
        return Principal(settings.demo_user_id, settings.demo_workspace_id, membership.role)

    if not (settings.oidc_issuer and settings.oidc_audience and settings.oidc_jwks_url):
        raise HTTPException(status_code=503, detail="OIDC authentication is not configured")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer token required")

    token = authorization.split(" ", 1)[1].strip()
    try:
        jwks = PyJWKClient(settings.oidc_jwks_url)
        signing_key = jwks.get_signing_key_from_jwt(token)
        claims = __import__("jwt").decode(
            token,
            signing_key.key,
            algorithms=["RS256", "ES256"],
            issuer=settings.oidc_issuer,
            audience=settings.oidc_audience,
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid bearer token") from exc

    user_id = str(claims["sub"])
    query = select(WorkspaceMembership).where(
        WorkspaceMembership.user_id == user_id,
        WorkspaceMembership.status == "active",
    )
    if x_workspace_id:
        query = query.where(WorkspaceMembership.workspace_id == x_workspace_id)
    memberships = list(db.scalars(query.limit(50)).all())
    if not memberships:
        raise HTTPException(status_code=403, detail="No active workspace membership")
    if not x_workspace_id and len(memberships) > 1:
        raise HTTPException(status_code=400, detail="X-Workspace-Id is required for multiple workspaces")
    selected = memberships[0]
    return Principal(user_id, selected.workspace_id, selected.role)
