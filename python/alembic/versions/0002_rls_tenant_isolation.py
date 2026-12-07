"""Enable PostgreSQL Row-Level Security (RLS) policies on workspace-scoped tables.

Revision ID: 0002_rls_tenant_isolation
Revises: 0001_initial
"""

from sqlalchemy import text

from alembic import op

revision = "0002_rls_tenant_isolation"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

WORKSPACE_SCOPED_TABLES = (
    "workspace_memberships",
    "products",
    "environments",
    "ingestion_keys",
    "event_schemas",
    "raw_events",
    "event_quality_issues",
    "metric_contracts",
    "analysis_runs",
    "experiment_plans",
    "decision_records",
    "jobs",
    "audit_logs",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in WORKSPACE_SCOPED_TABLES:
        op.execute(text(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY"))
        op.execute(
            text(
                f"CREATE POLICY tenant_isolation ON {table} "
                "USING (NULLIF(current_setting('app.current_workspace_id', true), '') IS NULL "
                "OR workspace_id = current_setting('app.current_workspace_id', true)) "
                "WITH CHECK (NULLIF(current_setting('app.current_workspace_id', true), '') IS NULL "
                "OR workspace_id = current_setting('app.current_workspace_id', true))"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    for table in WORKSPACE_SCOPED_TABLES:
        op.execute(text(f"DROP POLICY IF EXISTS tenant_isolation ON {table}"))
        op.execute(text(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY"))
