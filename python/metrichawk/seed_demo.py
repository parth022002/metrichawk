"""Create a clearly synthetic local workspace and one-time ingestion key."""
import uuid

from sqlalchemy import select

from metrichawk.core.config import get_settings
from metrichawk.db.models import (
    Environment,
    EventSchema,
    IngestionKey,
    Product,
    Workspace,
    WorkspaceMembership,
)
from metrichawk.db.session import SessionLocal
from metrichawk.ingestion.keys import generate_ingestion_key
from metrichawk.metrics.contracts import seed_phase0_baseline

WORKSPACE_ID = "11111111-1111-4111-8111-111111111111"
PRODUCT_ID = "22222222-2222-4222-8222-222222222222"
ENVIRONMENT_ID = "33333333-3333-4333-8333-333333333333"

DEMO_SCHEMAS = {
    "sign_up_completed": {
        "type": "object", "additionalProperties": False,
        "properties": {
            "method": {"type": "string", "enum": ["email", "sso", "oauth"]},
            "source": {"type": "string", "maxLength": 40},
        }, "required": ["method"],
    },
    "feature_used": {
        "type": "object", "additionalProperties": False,
        "properties": {
            "feature_key": {"type": "string", "maxLength": 80},
            "surface": {"type": "string", "maxLength": 40},
        }, "required": ["feature_key"],
    },
    "report_created": {
        "type": "object", "additionalProperties": False,
        "properties": {
            "report_type": {"type": "string", "maxLength": 60},
            "status": {"type": "string", "enum": ["started", "completed", "failed"]},
        }, "required": ["report_type", "status"],
    },
}


def main() -> None:
    settings = get_settings()
    if settings.environment != "development":
        raise SystemExit("Demo seed is allowed only when ENVIRONMENT=development")
    if not settings.ingestion_key_pepper:
        raise SystemExit("Set INGESTION_KEY_PEPPER in python/.env before seeding")

    raw_key, prefix, digest = generate_ingestion_key("dev")
    db = SessionLocal()
    try:
        workspace = db.get(Workspace, WORKSPACE_ID)
        if not workspace:
            workspace = Workspace(id=WORKSPACE_ID, name="MetricHawk Local Demo", slug="metrichawk-local-demo")
            db.add(workspace)
            db.flush()
        if not db.get(WorkspaceMembership, "44444444-4444-4444-8444-444444444444"):
            db.add(WorkspaceMembership(
                id="44444444-4444-4444-8444-444444444444",
                workspace_id=WORKSPACE_ID,
                user_id=settings.demo_user_id,
                role="owner",
                status="active",
            ))
        product = db.get(Product, PRODUCT_ID)
        if not product:
            product = Product(id=PRODUCT_ID, workspace_id=WORKSPACE_ID, name="Demo SaaS Product", slug="demo-saas-product")
            db.add(product)
            db.flush()
        environment = db.get(Environment, ENVIRONMENT_ID)
        if not environment:
            environment = Environment(
                id=ENVIRONMENT_ID, workspace_id=WORKSPACE_ID, product_id=PRODUCT_ID,
                name="development", kind="development",
            )
            db.add(environment)
        db.flush()

        for event_name, schema in DEMO_SCHEMAS.items():
            existing = db.scalar(select(EventSchema).where(
                EventSchema.environment_id == ENVIRONMENT_ID,
                EventSchema.event_name == event_name,
                EventSchema.version == 1,
            ))
            if not existing:
                db.add(EventSchema(
                    id=str(uuid.uuid4()), workspace_id=WORKSPACE_ID, product_id=PRODUCT_ID,
                    environment_id=ENVIRONMENT_ID, event_name=event_name, version=1,
                    status="approved", schema_json=schema, owner="local-developer",
                ))
        db.add(IngestionKey(
            id=str(uuid.uuid4()), workspace_id=WORKSPACE_ID, product_id=PRODUCT_ID,
            environment_id=ENVIRONMENT_ID, source="browser_sdk", key_prefix=prefix,
            key_hash=digest, status="active",
        ))
        baseline_counts = seed_phase0_baseline(
            db, workspace_id=WORKSPACE_ID, product_id=PRODUCT_ID, environment_id=ENVIRONMENT_ID
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print("\nMetricHawk local demo workspace created/verified.")
    print("Workspace:", WORKSPACE_ID)
    print("Product:", PRODUCT_ID)
    print("Environment:", ENVIRONMENT_ID)
    print("Approved demo event schemas:", ", ".join(DEMO_SCHEMAS))
    print("Phase 0 baseline seeded:", baseline_counts)
    print("\nONE-TIME DEVELOPMENT INGESTION KEY (store locally; it cannot be revealed again):")
    print(raw_key)
    print("\nThis is a local demo credential. Do not use it for staging or production.\n")


if __name__ == "__main__":
    main()
