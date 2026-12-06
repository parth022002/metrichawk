"""Initial MetricHawk MVP schema.

Revision ID: 0001_initial
Revises:
"""
from alembic import op
from metrichawk.db import models  # noqa: F401 — register metadata
from metrichawk.db.base import Base

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Initial snapshot. Future revisions must use explicit Alembic operations.
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
