"""Automated verification suite for Phase 0 (Baseline Contracts, Brand/Asset Setup,
Hosting Config, Security Invariants) and Phase 1 (Marketing + Workspace Routes & UI Tokens).
"""

import json
import pathlib
import re
import struct

import pytest

from metrichawk.api.instrumentation import _validate_schema_privacy
from metrichawk.core.config import Settings
from metrichawk.events.schemas import EventEnvelope
from metrichawk.metrics.contracts import MetricContractDraft

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
WEB_ROOT = REPO_ROOT / "apps" / "web"
PUBLIC_ROOT = WEB_ROOT / "public"
BRAND_PUBLIC = PUBLIC_ROOT / "brand"
BRAND_DOCS = REPO_ROOT / "docs" / "brand"
CONTRACTS_ROOT = REPO_ROOT / "packages" / "contracts"


# ---------------------------------------------------------------------------
# Phase 0 Verification Tests
# ---------------------------------------------------------------------------


def test_phase0_brand_assets_and_multisize_favicon():
    required_pngs = [
        BRAND_PUBLIC / "metrichawk-logo.png",
        BRAND_PUBLIC / "metrichawk-mark.png",
        BRAND_PUBLIC / "metrichawk-favicon.png",
        BRAND_PUBLIC / "favicon-16x16.png",
        BRAND_PUBLIC / "favicon-32x32.png",
        BRAND_PUBLIC / "favicon-48x48.png",
        BRAND_PUBLIC / "apple-touch-icon.png",
        PUBLIC_ROOT / "apple-touch-icon.png",
    ]
    for path in required_pngs:
        assert path.exists(), f"Missing PNG asset: {path}"
        data = path.read_bytes()
        assert data.startswith(b"\x89PNG\r\n\x1a\n"), f"Invalid PNG header in {path}"

    for ico_path in (PUBLIC_ROOT / "favicon.ico", BRAND_PUBLIC / "favicon.ico"):
        assert ico_path.exists(), f"Missing ICO asset: {ico_path}"
        ico_bytes = ico_path.read_bytes()
        reserved, kind, count = struct.unpack("<HHH", ico_bytes[:6])
        assert (reserved, kind) == (0, 1)
        assert count == 3  # 16x16, 32x32, 48x48


def test_phase0_docs_brand_and_tokens_synchronized():
    assert (BRAND_DOCS / "MetricHawk_Brand_Guidelines_v1.0.docx").exists()
    css_docs = (BRAND_DOCS / "brand-tokens.css").read_text(encoding="utf-8")
    css_app = (WEB_ROOT / "app" / "brand-tokens.css").read_text(encoding="utf-8")
    assert css_docs == css_app

    json_docs = json.loads((BRAND_DOCS / "brand-tokens.json").read_text(encoding="utf-8"))
    json_pkg = json.loads((CONTRACTS_ROOT / "metrichawk-brand-tokens.json").read_text(encoding="utf-8"))
    assert json_docs == json_pkg
    assert json_pkg["brand"]["navy950"] == "#060F23"
    assert json_pkg["brand"]["blue600"] == "#0269D7"
    assert json_pkg["brand"]["violet600"] == "#4740D9"


def test_phase0_contracts_and_saas_baseline_schemas_pass_privacy_gates():
    envelope_schema = json.loads(
        (CONTRACTS_ROOT / "schemas" / "event-envelope.v1.schema.json").read_text(encoding="utf-8")
    )
    assert envelope_schema["type"] == "object"

    baseline = json.loads(
        (CONTRACTS_ROOT / "schemas" / "saas-baseline-contracts.v1.json").read_text(encoding="utf-8")
    )
    assert len(baseline["events"]) >= 12
    assert len(baseline["metric_contracts"]) == 4

    for item in baseline["events"]:
        _validate_schema_privacy(item["event_properties_schema"])
        # Construct synthetic valid envelope per event name to verify envelope gate
        EventEnvelope(
            event_id=f"evt_{item['event_name']}_1",
            event_name=item["event_name"],
            event_version=item["version"],
            occurred_at="2026-12-06T00:00:00Z",
            user_id="usr_anon_01",
            event_properties={},
            context={"sdk_version": "0.2.0", "platform": "web"},
            consent={"analytics": True},
        )

    for contract in baseline["metric_contracts"]:
        parsed = MetricContractDraft(**contract)
        assert parsed.timezone == "UTC"


def test_phase0_vercel_no_custom_domain_and_security_config():
    vercel_cfg = json.loads((WEB_ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert vercel_cfg["framework"] == "nextjs"
    header_keys = {h["key"] for rule in vercel_cfg["headers"] for h in rule["headers"]}
    assert {"X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy"} <= header_keys

    settings = Settings(environment="development")
    pattern = re.compile(settings.cors_origin_regex or "")
    assert pattern.match("https://metrichawk.vercel.app")
    assert pattern.match("https://metrichawk-git-main-parth.vercel.app")
    assert not pattern.match("https://evil.vercel.app")
    assert not pattern.match("https://evil.com")

    with pytest.raises(ValueError, match="DEMO_AUTH_ENABLED"):
        Settings(environment="production", demo_auth_enabled=True)


def test_phase0_env_examples_contain_no_live_secrets():
    py_example = (REPO_ROOT / "python" / ".env.example").read_text(encoding="utf-8")
    web_example = (WEB_ROOT / ".env.example").read_text(encoding="utf-8")
    for forbidden_prefix in ("sk-or-v1-", "gsk_", "npg_", "gQAAAAAAA"):
        assert forbidden_prefix not in py_example
        assert forbidden_prefix not in web_example
    assert (REPO_ROOT / "python" / "alembic" / "versions" / "0001_initial_schema.py").exists()


# ---------------------------------------------------------------------------
# Phase 1 Verification Tests
# ---------------------------------------------------------------------------


def test_phase1_all_marketing_and_workspace_routes_exist():
    expected_routes = [
        "",  # /
        "platform",
        "platform/event-quality",
        "platform/metric-registry",
        "platform/experiment-integrity",
        "integrations",
        "security",
        "docs",
        "pricing",
        "sign-in",
        "app",
        "app/products",
        "app/team",
        "app/integrations",
        "app/keys",
        "app/events/dictionary",
        "app/events/quality",
        "app/metrics",
        "app/analytics/health",
        "app/analytics/funnels",
        "app/analytics/cohorts",
        "app/analytics/adoption",
        "app/experiments",
        "app/experiments/preflight",
        "app/experiments/results",
        "app/decisions",
        "app/governance",
    ]
    for route in expected_routes:
        if route == "sign-in":
            page_file = WEB_ROOT / "app" / "sign-in" / "[[...sign-in]]" / "page.tsx"
        else:
            page_file = WEB_ROOT / "app" / route / "page.tsx" if route else WEB_ROOT / "app" / "page.tsx"
        assert page_file.exists(), f"Missing Phase 1 route page: {page_file}"


def test_phase1_layout_icons_and_brand_tokens_wired():
    layout_src = (WEB_ROOT / "app" / "layout.tsx").read_text(encoding="utf-8")
    assert "/favicon.ico" in layout_src
    assert "/apple-touch-icon.png" in layout_src
    assert "/brand/metrichawk-favicon.png" in layout_src
    assert "WorkspaceProvider" in layout_src

    css_app = (WEB_ROOT / "app" / "brand-tokens.css").read_text(encoding="utf-8")
    for token in (
        "--mh-brand-950: #060F23;",
        "--mh-blue-700: #0753BE;",
        "--mh-blue-600: #0269D7;",
        "--mh-blue-500: #078CF2;",
        "--mh-violet-700: #392AA2;",
        "--mh-violet-600: #4740D9;",
        "--mh-canvas: #F7F9FC;",
        "--mh-surface: #FFFFFF;",
    ):
        assert token in css_app


def test_phase1_repo_has_zero_foreign_project_contamination():
    forbidden = ("talentforge", "productpulse", "resume_uploaded", "resume_parsed")
    for root_dir in (WEB_ROOT / "app", WEB_ROOT / "components", REPO_ROOT / "python" / "metrichawk", CONTRACTS_ROOT):
        for file_path in root_dir.rglob("*"):
            if file_path.is_file() and file_path.suffix in {".ts", ".tsx", ".py", ".json", ".css"}:
                text = file_path.read_text(encoding="utf-8", errors="ignore").lower()
                for word in forbidden:
                    assert word not in text, f"Forbidden token '{word}' found in {file_path}"


def test_phase1_observability_status_and_pii_scrubber():
    from fastapi.testclient import TestClient

    from metrichawk.api.main import app
    from metrichawk.core.observability import _scrub_sentry_event, get_observability_status

    status = get_observability_status()
    assert status["service"] == "metrichawk-api"
    assert status["pii_scrubbing"] == "strict_enabled"
    assert "dsn" not in status

    with TestClient(app) as client:
        res = client.get("/health/observability")
        assert res.status_code == 200
        body = res.json()
        assert body["service"] == "metrichawk-api"
        assert body["pii_scrubbing"] == "strict_enabled"

    scrubbed = _scrub_sentry_event(
        {
            "user": {"email": "leak@example.com"},
            "request": {
                "cookies": {"sid": "secret"},
                "data": {"raw": "secret"},
                "headers": {"Authorization": "Bearer secret", "Content-Type": "application/json"},
            },
        },
        {},
    )
    assert scrubbed is not None
    assert "user" not in scrubbed
    assert "cookies" not in scrubbed["request"]
    assert "data" not in scrubbed["request"]
    assert scrubbed["request"]["headers"]["Authorization"] == "[Filtered]"
    assert scrubbed["request"]["headers"]["Content-Type"] == "application/json"


def test_phase1_clerk_oidc_jwt_verification_and_audience_enforcement(monkeypatch):
    from datetime import UTC, datetime, timedelta
    from types import SimpleNamespace

    import jwt as pyjwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi import HTTPException

    from metrichawk.core.config import get_settings
    from metrichawk.governance import auth as auth_mod

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    issuer = "https://oriented-cobra-9460.clerk.accounts.dev"
    now = datetime.now(tz=UTC)

    monkeypatch.setenv("OIDC_ISSUER", issuer)
    monkeypatch.setenv("OIDC_JWKS_URL", f"{issuer}/.well-known/jwks.json")
    monkeypatch.delenv("OIDC_AUDIENCE", raising=False)
    get_settings.cache_clear()
    auth_mod._get_jwk_client.cache_clear()

    class FakeJwkClient:
        def get_signing_key_from_jwt(self, _token: str):
            return SimpleNamespace(key=public_key)

    monkeypatch.setattr(auth_mod, "_get_jwk_client", lambda _url: FakeJwkClient())

    clerk_session_token = pyjwt.encode(
        {
            "sub": "user_clerk_123",
            "iss": issuer,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=5)).timestamp()),
            "o": {"id": "org_123", "rol": "admin"},
        },
        private_key,
        algorithm="RS256",
    )
    claims = auth_mod.verify_oidc_bearer_token(clerk_session_token)
    assert claims["sub"] == "user_clerk_123"
    assert auth_mod._extract_claim_workspace_id(claims) == "org_123"

    # When OIDC_AUDIENCE is configured, tokens without matching aud fail closed
    monkeypatch.setenv("OIDC_AUDIENCE", "metrichawk-api")
    get_settings.cache_clear()
    with pytest.raises(HTTPException) as exc_info:
        auth_mod.verify_oidc_bearer_token(clerk_session_token)
    assert exc_info.value.status_code == 401
    get_settings.cache_clear()


def test_phase1_clerk_bootstrap_provisions_personal_and_org_workspaces(monkeypatch):
    from datetime import UTC, datetime, timedelta
    from types import SimpleNamespace

    import jwt as pyjwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from metrichawk.api.main import app
    from metrichawk.core.config import get_settings
    from metrichawk.db.base import Base
    from metrichawk.db.session import get_db
    from metrichawk.governance import auth as auth_mod

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    issuer = "https://oriented-cobra-9460.clerk.accounts.dev"
    now = datetime.now(tz=UTC)

    monkeypatch.setenv("OIDC_ISSUER", issuer)
    monkeypatch.setenv("OIDC_JWKS_URL", f"{issuer}/.well-known/jwks.json")
    monkeypatch.delenv("OIDC_AUDIENCE", raising=False)
    get_settings.cache_clear()
    auth_mod._get_jwk_client.cache_clear()

    class FakeJwkClient:
        def get_signing_key_from_jwt(self, _token: str):
            return SimpleNamespace(key=public_key)

    monkeypatch.setattr(auth_mod, "_get_jwk_client", lambda _url: FakeJwkClient())

    def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    try:
        personal_token = pyjwt.encode(
            {
                "sub": "user_personal_01",
                "iss": issuer,
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=5)).timestamp()),
            },
            private_key,
            algorithm="RS256",
        )
        org_member_token = pyjwt.encode(
            {
                "sub": "user_member_02",
                "iss": issuer,
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=5)).timestamp()),
                "o": {"id": "org_team_01", "rol": "member"},
            },
            private_key,
            algorithm="RS256",
        )

        with TestClient(app) as client:
            boot_personal = client.post(
                "/api/v1/auth/bootstrap",
                headers={"Authorization": f"Bearer {personal_token}"},
                json={"workspace_name": "Parth Personal", "workspace_slug": "parth-personal"},
            )
            assert boot_personal.status_code == 200
            p_body = boot_personal.json()
            assert p_body["workspace_id"].startswith("ws_")
            assert p_body["role"] == "owner"
            assert p_body["created"] is True

            # Subsequent /api/v1/products call works with the provisioned personal workspace
            prod_res = client.get(
                "/api/v1/products",
                headers={
                    "Authorization": f"Bearer {personal_token}",
                    "X-Workspace-Id": p_body["workspace_id"],
                },
            )
            assert prod_res.status_code == 200
            assert prod_res.json()["items"] == []

            # Org member gets analyst role (never owner) scoped to the Clerk org_id
            boot_org = client.post(
                "/api/v1/auth/bootstrap",
                headers={"Authorization": f"Bearer {org_member_token}"},
                json={"workspace_name": "Acme Analytics", "workspace_slug": "acme"},
            )
            assert boot_org.status_code == 200
            o_body = boot_org.json()
            assert o_body["workspace_id"] == "org_team_01"
            assert o_body["role"] == "analyst"

            me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {org_member_token}"})
            assert me_res.status_code == 200
            assert me_res.json()["claim_org_id"] == "org_team_01"
            assert me_res.json()["memberships"][0]["workspace_id"] == "org_team_01"
    finally:
        app.dependency_overrides.clear()
        db.close()
        get_settings.cache_clear()


def test_phase0_alembic_initial_migration_applies_cleanly(tmp_path, monkeypatch):
    from alembic.config import Config
    from sqlalchemy import create_engine, inspect

    from alembic import command
    from metrichawk.core.config import get_settings

    db_file = tmp_path / "alembic_phase0.sqlite3"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", db_url)
    get_settings.cache_clear()

    cfg = Config(str(REPO_ROOT / "python" / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "python" / "alembic"))

    try:
        command.upgrade(cfg, "head")
        engine = create_engine(db_url)
        tables = set(inspect(engine).get_table_names())
        expected_tables = {
            "workspaces",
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
            "experiment_assignments",
            "experiment_exposures",
            "experiment_results",
            "decision_records",
            "jobs",
            "audit_logs",
        }
        assert expected_tables <= tables

        command.downgrade(cfg, "base")
        assert not (expected_tables & set(inspect(engine).get_table_names()))
        command.upgrade(cfg, "head")
        assert expected_tables <= set(inspect(engine).get_table_names())
        engine.dispose()
    finally:
        get_settings.cache_clear()


def test_phase0_vector_svgs_docs_baseline_seeding_and_rls_helper():
    from types import SimpleNamespace

    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from metrichawk.db.base import Base
    from metrichawk.db.models import Environment, EventSchema, MetricContract, Product, Workspace
    from metrichawk.db.session import set_tenant_rls_context
    from metrichawk.metrics.contracts import load_phase0_baseline_bundle, seed_phase0_baseline

    for svg_name in ("metrichawk-mark.svg", "metrichawk-logo.svg", "metrichawk-logo-on-dark.svg"):
        pub_svg = BRAND_PUBLIC / svg_name
        doc_svg = BRAND_DOCS / svg_name
        assert pub_svg.exists() and doc_svg.exists()
        assert pub_svg.read_text(encoding="utf-8") == doc_svg.read_text(encoding="utf-8")

    assert (REPO_ROOT / "docs" / "ADR-002-target-host-and-contracts.md").exists()
    assert (REPO_ROOT / "docs" / "PHASE0_COMPLIANCE_AND_RETENTION.md").exists()

    bundle = load_phase0_baseline_bundle()
    assert bundle["status"] == "approved_phase0_baseline"

    engine = create_engine("sqlite://")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    db = Session()
    try:
        db.add(Workspace(id="ws_p0", name="Phase 0 WS", slug="ws-p0"))
        db.add(Product(id="prod_p0", workspace_id="ws_p0", name="Host SaaS", slug="host-saas"))
        db.add(Environment(id="env_p0", workspace_id="ws_p0", product_id="prod_p0", name="production", kind="production"))
        db.flush()

        first = seed_phase0_baseline(db, workspace_id="ws_p0", product_id="prod_p0", environment_id="env_p0")
        db.commit()
        assert first == {"schemas_added": 12, "contracts_added": 4}

        second = seed_phase0_baseline(db, workspace_id="ws_p0", product_id="prod_p0", environment_id="env_p0")
        assert second == {"schemas_added": 0, "contracts_added": 0}
        assert db.query(EventSchema).filter_by(workspace_id="ws_p0", status="approved").count() == 12
        assert db.query(MetricContract).filter_by(workspace_id="ws_p0", status="approved").count() == 4

        # SQLite is a safe no-op; Postgres emits parameterized transaction-local set_config
        set_tenant_rls_context(db, "ws_p0")
        recorded = []

        class FakePgSession:
            def get_bind(self):
                return SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

            def execute(self, stmt, params):
                recorded.append((str(stmt), params))

        set_tenant_rls_context(FakePgSession(), "ws_pg_1")  # type: ignore[arg-type]
        assert len(recorded) == 1
        assert "app.current_workspace_id" in recorded[0][0]
        assert recorded[0][1] == {"ws_id": "ws_pg_1"}
    finally:
        db.close()
        engine.dispose()
