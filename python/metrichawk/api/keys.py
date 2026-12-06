import uuid
from datetime import UTC

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.db.models import AuditLog, Environment, IngestionKey, Product
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal
from metrichawk.ingestion.keys import generate_ingestion_key

router = APIRouter(prefix="/api/v1/ingestion-keys", tags=["ingestion keys"])


class KeyDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    source: str = Field(default="browser_sdk", pattern=r"^(browser_sdk|server_sdk|server_api)$")


@router.get("")
def list_keys(db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    rows = db.scalars(select(IngestionKey).where(
        IngestionKey.workspace_id == principal.workspace_id
    ).order_by(IngestionKey.created_at.desc())).all()
    return {"items": [{
        "id": row.id, "key_prefix": row.key_prefix, "product_id": row.product_id,
        "environment_id": row.environment_id, "source": row.source, "status": row.status,
        "created_at": row.created_at.isoformat(),
    } for row in rows]}


@router.post("", status_code=201)
def create_key(payload: KeyDraft, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may create ingestion keys")
    product = db.scalar(select(Product).where(
        Product.id == payload.product_id, Product.workspace_id == principal.workspace_id
    ))
    environment = db.scalar(select(Environment).where(
        Environment.id == payload.environment_id, Environment.product_id == payload.product_id,
        Environment.workspace_id == principal.workspace_id,
    ))
    if not product or not environment:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")
    raw_key, prefix, digest = generate_ingestion_key(environment.kind)
    row = IngestionKey(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, product_id=payload.product_id,
        environment_id=payload.environment_id, source=payload.source, key_prefix=prefix,
        key_hash=digest, status="active",
    )
    db.add(row)
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="ingestion_key.created", target_type="ingestion_key", target_id=row.id,
        safe_metadata={"key_prefix": prefix, "environment_id": payload.environment_id, "source": payload.source},
    ))
    db.commit()
    return {
        "id": row.id,
        "key_prefix": prefix,
        "raw_key": raw_key,
        "display_warning": "Copy this secret now. It will not be shown again.",
    }


@router.post("/{key_id}/rotate")
def rotate_key(key_id: str, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    """Revoke existing key and issue a replacement key in the same product/environment/source scope."""
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may rotate ingestion keys")
    old_row = db.scalar(
        select(IngestionKey).where(IngestionKey.id == key_id, IngestionKey.workspace_id == principal.workspace_id)
    )
    if not old_row:
        raise HTTPException(status_code=404, detail="Ingestion key not found")
    env = db.scalar(select(Environment).where(Environment.id == old_row.environment_id))
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")

    from datetime import datetime

    if old_row.status != "revoked":
        old_row.status = "revoked"
        old_row.revoked_at = datetime.now(UTC)

    raw_key, prefix, digest = generate_ingestion_key(env.kind)
    new_row = IngestionKey(
        id=str(uuid.uuid4()),
        workspace_id=old_row.workspace_id,
        product_id=old_row.product_id,
        environment_id=old_row.environment_id,
        source=old_row.source,
        key_prefix=prefix,
        key_hash=digest,
        status="active",
    )
    db.add(new_row)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="ingestion_key.rotated",
            target_type="ingestion_key",
            target_id=new_row.id,
            safe_metadata={"previous_key_id": old_row.id, "new_key_prefix": prefix},
        )
    )
    db.commit()
    return {
        "id": new_row.id,
        "revoked_key_id": old_row.id,
        "key_prefix": prefix,
        "raw_key": raw_key,
        "display_warning": "Copy this secret now. It will not be shown again.",
    }


@router.post("/{key_id}/revoke")
def revoke_key(key_id: str, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may revoke ingestion keys")
    row = db.scalar(select(IngestionKey).where(
        IngestionKey.id == key_id, IngestionKey.workspace_id == principal.workspace_id
    ))
    if not row:
        raise HTTPException(status_code=404, detail="Ingestion key not found")
    if row.status != "revoked":
        row.status = "revoked"
        from datetime import datetime
        row.revoked_at = datetime.now(UTC)
        db.add(AuditLog(
            id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
            action="ingestion_key.revoked", target_type="ingestion_key", target_id=row.id,
            safe_metadata={"key_prefix": row.key_prefix},
        ))
        db.commit()
    return {"id": row.id, "status": row.status}
