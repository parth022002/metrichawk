import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from metrichawk.db.models import AuditLog, Environment, Product
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal

router = APIRouter(prefix="/api/v1/products", tags=["products"])


class ProductDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=100)


class EnvironmentDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=80)
    kind: str = Field(pattern=r"^(development|staging|production)$")


@router.get("")
def list_products(db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    products = db.scalars(select(Product).where(Product.workspace_id == principal.workspace_id).order_by(Product.created_at)).all()
    return {"items": [{"id": p.id, "name": p.name, "slug": p.slug, "status": p.status} for p in products]}


@router.post("", status_code=201)
def create_product(payload: ProductDraft, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may create products")
    existing = db.scalar(select(Product.id).where(
        Product.workspace_id == principal.workspace_id, Product.slug == payload.slug
    ))
    if existing:
        raise HTTPException(status_code=409, detail="Product slug already exists")
    product = Product(id=str(uuid.uuid4()), workspace_id=principal.workspace_id, **payload.model_dump())
    db.add(product)
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="product.created", target_type="product", target_id=product.id,
        safe_metadata={"slug": product.slug},
    ))
    db.commit()
    return {"id": product.id, "name": product.name, "slug": product.slug, "status": product.status}


@router.get("/{product_id}/environments")
def list_environments(product_id: str, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    product = db.scalar(select(Product).where(
        Product.id == product_id, Product.workspace_id == principal.workspace_id
    ))
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    rows = db.scalars(select(Environment).where(
        Environment.workspace_id == principal.workspace_id, Environment.product_id == product_id
    ).order_by(Environment.created_at)).all()
    return {"items": [{"id": x.id, "name": x.name, "kind": x.kind} for x in rows]}


@router.post("/{product_id}/environments", status_code=201)
def create_environment(product_id: str, payload: EnvironmentDraft, db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace Owner/Admin may create environments")
    product = db.scalar(select(Product).where(
        Product.id == product_id, Product.workspace_id == principal.workspace_id
    ))
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if db.scalar(select(Environment.id).where(Environment.product_id == product_id, Environment.name == payload.name)):
        raise HTTPException(status_code=409, detail="Environment name already exists for product")
    environment = Environment(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, product_id=product_id,
        name=payload.name, kind=payload.kind,
    )
    db.add(environment)
    db.add(AuditLog(
        id=str(uuid.uuid4()), workspace_id=principal.workspace_id, actor_user_id=principal.user_id,
        action="environment.created", target_type="environment", target_id=environment.id,
        safe_metadata={"kind": environment.kind, "name": environment.name},
    ))
    db.commit()
    return {"id": environment.id, "name": environment.name, "kind": environment.kind}
