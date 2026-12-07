import json
import pathlib
import uuid
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session


class MetricContractDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=3, max_length=160)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:_[a-z0-9]+)*$", max_length=120)
    purpose: str = Field(min_length=10)
    owner: str = Field(min_length=2, max_length=255)
    unit: str = Field(min_length=1, max_length=80)
    formula_description: str = Field(min_length=10)
    numerator: str = Field(min_length=3)
    denominator: str = Field(min_length=3)
    eligible_population: str = Field(min_length=5)
    time_window: str = Field(min_length=2, max_length=120)
    timezone: str = "UTC"
    maturity_policy: str = Field(min_length=5)
    known_limitations: str = Field(min_length=5)

    @field_validator("timezone")
    @classmethod
    def timezone_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("timezone is required")
        return value


def _baseline_contracts_path() -> pathlib.Path:
    return pathlib.Path(__file__).resolve().parents[3] / "packages" / "contracts" / "schemas" / "saas-baseline-contracts.v1.json"


def load_phase0_baseline_bundle() -> dict[str, Any]:
    """Load the Phase 0 baseline SaaS event taxonomy and canonical metric contracts."""
    return json.loads(_baseline_contracts_path().read_text(encoding="utf-8"))


def seed_phase0_baseline(
    db: Session,
    *,
    workspace_id: str,
    product_id: str,
    environment_id: str,
) -> dict[str, int]:
    """Idempotently seed approved Phase 0 baseline EventSchemas and MetricContracts."""
    from metrichawk.db.models import EventSchema, MetricContract

    bundle = load_phase0_baseline_bundle()
    schemas_added = 0
    contracts_added = 0

    for ev in bundle.get("events", []):
        exists = db.scalar(
            select(EventSchema.id).where(
                EventSchema.environment_id == environment_id,
                EventSchema.event_name == ev["event_name"],
                EventSchema.version == int(ev["version"]),
            )
        )
        if not exists:
            db.add(
                EventSchema(
                    id=str(uuid.uuid4()),
                    workspace_id=workspace_id,
                    product_id=product_id,
                    environment_id=environment_id,
                    event_name=ev["event_name"],
                    version=int(ev["version"]),
                    status="approved",
                    owner=ev.get("owner"),
                    schema_json=ev["event_properties_schema"],
                )
            )
            schemas_added += 1

    for mc in bundle.get("metric_contracts", []):
        parsed = MetricContractDraft(**mc)
        exists = db.scalar(
            select(MetricContract.id).where(
                MetricContract.workspace_id == workspace_id,
                MetricContract.slug == parsed.slug,
                MetricContract.version == 1,
            )
        )
        if not exists:
            db.add(
                MetricContract(
                    id=str(uuid.uuid4()),
                    workspace_id=workspace_id,
                    product_id=product_id,
                    version=1,
                    status="approved",
                    **parsed.model_dump(),
                )
            )
            contracts_added += 1

    return {"schemas_added": schemas_added, "contracts_added": contracts_added}
