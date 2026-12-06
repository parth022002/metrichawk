import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from metrichawk.db.models import (
    AuditLog,
    Environment,
    EventQualityIssue,
    Job,
    Product,
    RawEvent,
    WorkspaceMembership,
)
from metrichawk.db.session import get_db
from metrichawk.governance.auth import Principal, get_principal

router = APIRouter(prefix="/api/v1", tags=["workspace"])


class ExpectedActionReconciliationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str
    environment_id: str
    event_name: str = Field(min_length=2, max_length=120)
    expected_count: int = Field(ge=0)
    window_label: str = Field(default="last_24h", min_length=2, max_length=60)


class MemberInvite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: str = Field(min_length=2, max_length=255)
    role: str = Field(pattern=r"^(admin|analyst|read_only)$")


class MemberRoleUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(pattern=r"^(admin|analyst|read_only)$")


def resolve_product(db: Session, principal: Principal, product_id: str | None) -> Product | None:
    query = select(Product).where(Product.workspace_id == principal.workspace_id)
    if product_id:
        query = query.where(Product.id == product_id)
    product = db.scalar(query.order_by(Product.created_at.asc()).limit(1))
    if product_id and product is None:
        raise HTTPException(status_code=404, detail="Product not found in this workspace")
    return product


@router.get("/overview")
def overview(
    x_product_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    product = resolve_product(db, principal, x_product_id)
    if product is None:
        return {
            "workspace_id": principal.workspace_id,
            "product": None,
            "events": {"accepted": 0, "rejected": 0, "duplicate": 0, "late": None, "unknown": 0},
            "readiness": "not_connected",
            "message": "Create a product and environment, approve event schemas, then send a test event.",
        }

    accepted_count = db.scalar(
        select(func.count(RawEvent.id)).where(
            RawEvent.workspace_id == principal.workspace_id,
            RawEvent.product_id == product.id,
        )
    ) or 0
    issue_rows = db.execute(
        select(EventQualityIssue.code, func.count(EventQualityIssue.id))
        .where(
            EventQualityIssue.workspace_id == principal.workspace_id,
            EventQualityIssue.product_id == product.id,
        )
        .group_by(EventQualityIssue.code)
    ).all()
    issue_counts = {str(code): int(count) for code, count in issue_rows}
    return {
        "workspace_id": principal.workspace_id,
        "product": {"id": product.id, "name": product.name, "status": product.status},
        "events": {
            "accepted": int(accepted_count),
            "rejected": issue_counts.get("SCHEMA_VALIDATION_FAILED", 0)
            + issue_counts.get("MISSING_REQUIRED_PROPERTY", 0)
            + issue_counts.get("UNKNOWN_OR_UNAPPROVED_SCHEMA", 0)
            + issue_counts.get("PRIVACY_POLICY_QUARANTINED", 0)
            + issue_counts.get("CLOCK_SKEW_FUTURE", 0),
            "duplicate": issue_counts.get("DUPLICATE_EVENT", 0),
            "late": issue_counts.get("LATE_ARRIVAL", 0),
            "unknown": issue_counts.get("UNKNOWN_OR_UNAPPROVED_SCHEMA", 0),
            "missing_property": issue_counts.get("MISSING_REQUIRED_PROPERTY", 0),
            "privacy_quarantined": issue_counts.get("PRIVACY_POLICY_QUARANTINED", 0),
        },
        "readiness": "receiving_events" if accepted_count else "awaiting_telemetry",
        "note": "Component-level event quality counts preserved separately without collapsing into a single score.",
    }


@router.get("/quality/events")
def quality_events(
    limit: int = 50,
    x_product_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if limit < 1 or limit > 200:
        raise HTTPException(status_code=400, detail="limit must be between 1 and 200")
    product = resolve_product(db, principal, x_product_id)
    if not product:
        return {"items": [], "message": "No product exists in this workspace."}
    issues = db.scalars(
        select(EventQualityIssue)
        .where(
            EventQualityIssue.workspace_id == principal.workspace_id,
            EventQualityIssue.product_id == product.id,
        )
        .order_by(EventQualityIssue.created_at.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": issue.id,
                "event_id": issue.event_id,
                "event_name": issue.event_name,
                "status": issue.code,
                "severity": issue.severity,
                "created_at": issue.created_at.isoformat(),
            }
            for issue in issues
        ]
    }


@router.post("/quality/reconcile")
def reconcile_expected_actions(
    payload: ExpectedActionReconciliationRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Compare accepted MetricHawk events against an independent host expected-action count."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    env = db.scalar(
        select(Environment).where(
            Environment.id == payload.environment_id,
            Environment.product_id == payload.product_id,
            Environment.workspace_id == principal.workspace_id,
        )
    )
    if not env:
        raise HTTPException(status_code=404, detail="Product/environment scope not found")

    observed_accepted = int(
        db.scalar(
            select(func.count(RawEvent.id)).where(
                RawEvent.workspace_id == principal.workspace_id,
                RawEvent.product_id == payload.product_id,
                RawEvent.environment_id == payload.environment_id,
                RawEvent.event_name == payload.event_name,
            )
        )
        or 0
    )
    if payload.expected_count == 0:
        coverage_pct = 100.0 if observed_accepted == 0 else None
        drop_count = 0
        drop_pct = 0.0
    else:
        coverage_pct = round(min(100.0, (observed_accepted / payload.expected_count) * 100), 2)
        drop_count = max(0, payload.expected_count - observed_accepted)
        drop_pct = round((drop_count / payload.expected_count) * 100, 2)

    deduped = False
    created_issue_id: str | None = None
    if drop_pct > 2.0:
        cutoff = datetime.now(UTC) - timedelta(minutes=60)
        recent_dup = db.scalar(
            select(EventQualityIssue.id).where(
                EventQualityIssue.environment_id == payload.environment_id,
                EventQualityIssue.event_name == payload.event_name,
                EventQualityIssue.code == "EXPECTED_ACTION_DROP",
                EventQualityIssue.created_at >= cutoff,
            )
        )
        if recent_dup:
            deduped = True
            created_issue_id = recent_dup
        else:
            issue = EventQualityIssue(
                id=str(uuid.uuid4()),
                workspace_id=principal.workspace_id,
                product_id=payload.product_id,
                environment_id=payload.environment_id,
                event_id=f"reconcile_{payload.event_name}_{payload.window_label}",
                event_name=payload.event_name,
                code="EXPECTED_ACTION_DROP",
                severity="high" if drop_pct >= 10.0 else "warning",
                safe_details={
                    "expected_count": payload.expected_count,
                    "observed_accepted": observed_accepted,
                    "drop_pct": drop_pct,
                    "window_label": payload.window_label,
                },
            )
            db.add(issue)
            created_issue_id = issue.id

    job = Job(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        product_id=payload.product_id,
        environment_id=payload.environment_id,
        job_type="events.reconcile_expected_actions",
        payload={
            "event_name": payload.event_name,
            "expected_count": payload.expected_count,
            "observed_accepted": observed_accepted,
            "drop_pct": drop_pct,
            "window_label": payload.window_label,
        },
        status="pending",
    )
    db.add(job)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="quality.reconciliation_recorded",
            target_type="event_quality",
            target_id=created_issue_id or job.id,
            safe_metadata={
                "event_name": payload.event_name,
                "expected_count": payload.expected_count,
                "observed_accepted": observed_accepted,
                "drop_pct": drop_pct,
                "alert_deduped": deduped,
            },
        )
    )
    db.commit()
    return {
        "event_name": payload.event_name,
        "window_label": payload.window_label,
        "expected_count": payload.expected_count,
        "observed_accepted": observed_accepted,
        "coverage_pct": coverage_pct,
        "drop_count": drop_count,
        "drop_pct": drop_pct,
        "alert_issue_id": created_issue_id,
        "alert_deduped": deduped,
        "job_id": job.id,
    }


@router.post("/quality/alerts/{issue_id}/acknowledge")
def acknowledge_quality_alert(
    issue_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    issue = db.scalar(
        select(EventQualityIssue).where(
            EventQualityIssue.id == issue_id,
            EventQualityIssue.workspace_id == principal.workspace_id,
        )
    )
    if not issue:
        raise HTTPException(status_code=404, detail="Quality issue not found")
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="quality_alert.acknowledged",
            target_type="event_quality_issue",
            target_id=issue.id,
            safe_metadata={"event_name": issue.event_name, "code": issue.code},
        )
    )
    db.commit()
    return {"id": issue.id, "status": "acknowledged", "event_name": issue.event_name, "code": issue.code}


@router.post("/quality/alerts/{issue_id}/verify-resolve")
def verify_and_resolve_quality_alert(
    issue_id: str,
    verification_window_minutes: int = 60,
    as_of: datetime | None = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    """Fail closed unless no newer matching issue occurred during the 60-min clean recheck window."""
    if principal.role not in {"owner", "admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Insufficient role")
    issue = db.scalar(
        select(EventQualityIssue).where(
            EventQualityIssue.id == issue_id,
            EventQualityIssue.workspace_id == principal.workspace_id,
        )
    )
    if not issue:
        raise HTTPException(status_code=404, detail="Quality issue not found")

    now_utc = (as_of or datetime.now(UTC)).astimezone(UTC)
    window_start = now_utc - timedelta(minutes=max(1, verification_window_minutes))
    issue_created = issue.created_at
    if issue_created.tzinfo is None:
        issue_created = issue_created.replace(tzinfo=UTC)

    recent_matches = int(
        db.scalar(
            select(func.count(EventQualityIssue.id)).where(
                EventQualityIssue.environment_id == issue.environment_id,
                EventQualityIssue.event_name == issue.event_name,
                EventQualityIssue.code == issue.code,
                EventQualityIssue.id != issue.id,
                EventQualityIssue.created_at >= window_start,
            )
        )
        or 0
    )
    if recent_matches > 0 or issue_created > window_start:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "VERIFICATION_WINDOW_NOT_CLEAN",
                "message": "Matching quality issues remain inside the clean verification window.",
                "verification_window_minutes": verification_window_minutes,
                "recent_occurrences": recent_matches + (1 if issue_created > window_start else 0),
            },
        )

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="quality_alert.resolved",
            target_type="event_quality_issue",
            target_id=issue.id,
            safe_metadata={
                "event_name": issue.event_name,
                "code": issue.code,
                "verification_window_minutes": verification_window_minutes,
            },
        )
    )
    db.commit()
    return {
        "id": issue.id,
        "status": "resolved",
        "verification_window_minutes": verification_window_minutes,
    }


@router.get("/workspace/members")
def list_workspace_members(db: Session = Depends(get_db), principal: Principal = Depends(get_principal)):
    rows = db.scalars(
        select(WorkspaceMembership)
        .where(WorkspaceMembership.workspace_id == principal.workspace_id)
        .order_by(WorkspaceMembership.created_at.asc())
    ).all()
    return {
        "items": [
            {
                "id": m.id,
                "user_id": m.user_id,
                "role": m.role,
                "status": m.status,
                "created_at": m.created_at.isoformat(),
            }
            for m in rows
        ]
    }


@router.post("/workspace/members", status_code=201)
def add_workspace_member(
    payload: MemberInvite,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only Owner/Admin may manage workspace members")
    existing = db.scalar(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == principal.workspace_id,
            WorkspaceMembership.user_id == payload.user_id,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="User is already a member of this workspace")
    member = WorkspaceMembership(
        id=str(uuid.uuid4()),
        workspace_id=principal.workspace_id,
        user_id=payload.user_id,
        role=payload.role,
        status="active",
    )
    db.add(member)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="workspace.member_added",
            target_type="workspace_membership",
            target_id=member.id,
            safe_metadata={"member_user_id": payload.user_id, "role": payload.role},
        )
    )
    db.commit()
    return {"id": member.id, "user_id": member.user_id, "role": member.role, "status": member.status}


@router.patch("/workspace/members/{member_id}")
def update_workspace_member_role(
    member_id: str,
    payload: MemberRoleUpdate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
):
    if principal.role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only Owner/Admin may update member roles")
    member = db.scalar(
        select(WorkspaceMembership).where(
            WorkspaceMembership.id == member_id,
            WorkspaceMembership.workspace_id == principal.workspace_id,
        )
    )
    if not member:
        raise HTTPException(status_code=404, detail="Membership not found")
    if member.role == "owner":
        raise HTTPException(status_code=400, detail="Owner role requires dedicated ownership transfer")
    previous_role = member.role
    member.role = payload.role
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            workspace_id=principal.workspace_id,
            actor_user_id=principal.user_id,
            action="workspace.member_role_updated",
            target_type="workspace_membership",
            target_id=member.id,
            safe_metadata={"previous_role": previous_role, "new_role": payload.role},
        )
    )
    db.commit()
    return {"id": member.id, "user_id": member.user_id, "role": member.role}
