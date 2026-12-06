# MetricHawk — Starter Development Repository

**Product Intelligence Platform · Product Analytics & Experiment Integrity**  
**Measure What Matters. Trust What You Learn.**

This repository is a practical starting point for the MetricHawk MVP described in the approved Product Development Requirements Document (PDRD), Website Design & Experience Blueprint, and Security, Privacy & Safety Standard.

> **Status:** Active product codebase with full frontend, SDK, proprietary statistical/quality engines, and hardened FastAPI endpoints. Live production hosting (Neon, Clerk/OIDC, Vercel, Render) requires environment configuration before external launch.

## 1. Product boundary

MetricHawk is a measurement-assurance and experiment-governance layer around a host application. The host application remains responsible for user experience, authentication where appropriate, and business transactions. MetricHawk receives explicitly instrumented, privacy-minimised events and provides:

1. Instrumentation setup and an Event Quality Centre.
2. Versioned event schemas and metric contracts.
3. Product health, funnels, cohorts, retention and feature-adoption analysis.
4. Experiment plans, preflight checks, results and human-owned decisions.
5. Evidence-linked decision records and a constrained, read-only AI explanation layer.

The MVP is intentionally narrow. Do not add session replay, autocapture, a CDP, full feature-flag rollout, autonomous winner selection, or a data warehouse until product evidence and scale justify them.

## 2. Repository layout

```text
MetricHawk_Starter_Project/
├── apps/web/                    # Next.js App Router + TypeScript UI
├── packages/sdk/                # Typed TypeScript tracking SDK
├── packages/contracts/          # Shared event JSON Schema + brand tokens
├── python/                      # FastAPI, worker, domain modules, Alembic, tests
│   ├── metrichawk/api/           # HTTP routes and application entrypoint
│   ├── metrichawk/ingestion/     # ingestion-key and event acceptance rules
│   ├── metrichawk/events/        # event envelope and schema validation
│   ├── metrichawk/quality/       # quality diagnostics (no opaque score)
│   ├── metrichawk/metrics/       # versioned metric contract validation
│   ├── metrichawk/analytics/     # deterministic analytical primitives
│   ├── metrichawk/experiments/   # experiment plan and preflight gates
│   ├── metrichawk/decisions/     # human-owned decision records
│   ├── metrichawk/ai/            # safe explanation-provider boundary
│   ├── metrichawk/governance/    # authorization and audit helpers
│   ├── metrichawk/worker/        # separate background worker process
│   ├── alembic/                  # sole database migration owner
│   └── tests/
├── infra/                       # local PostgreSQL compose file
├── scripts/                     # bootstrap and developer scripts
├── examples/                    # sample event fixtures (synthetic)
└── docs/                         # architecture, setup, ADRs, security notes
```

## 3. Technology baseline

| Layer | Target in this scaffold |
|---|---|
| Web | Next.js App Router, React, TypeScript, Tailwind CSS |
| SDK | Typed TypeScript SDK; explicit opt-in event tracking |
| API | Python 3.12+, FastAPI, Pydantic |
| Worker | Separate Python process; DB-backed job table pattern |
| Database | PostgreSQL (Neon for hosted target); SQLAlchemy 2.x |
| Migrations | Alembic only — do not add Drizzle migrations for the same database |
| Authentication | Clerk/OIDC target; development stub is local-only and disabled by default |
| Statistics | SciPy / Statsmodels for deterministic, versioned methods |
| Rate limiting | Upstash Redis optional; enable shared limiting before public SDK distribution |
| CI / observability | GitHub Actions, OpenTelemetry, Sentry or equivalent |
| Web hosting | Vercel target; API and worker as persistent services (Render target in PDRD) |

PostgreSQL remains the source of truth. Do not add Kafka, ClickHouse, or microservices until measured volume and query benchmarks justify them.

## 4. Local setup

### Prerequisites

- Node.js 20 LTS or a compatible current LTS release.
- npm 10+.
- Python 3.12+.
- Docker Desktop (for local PostgreSQL), or an existing PostgreSQL 16 database.

### A. Start PostgreSQL

From the repository root:

```bash
docker compose -f infra/docker-compose.yml up -d postgres
```

### B. Configure the Python API and worker

```bash
cd python
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate
python -m pip install --upgrade pip
pip install -e ".[dev]"
copy .env.example .env  # Windows PowerShell
# cp .env.example .env # macOS/Linux
```

Set `DATABASE_URL` and `INGESTION_KEY_PEPPER` in `python/.env`. Use a unique random pepper for local development; never reuse it across environments. For the local-only starter dashboard, set `DEMO_AUTH_ENABLED=true` while keeping `ENVIRONMENT=development`. The setting is rejected outside development and must never be deployed or exposed over a public tunnel.

Run migrations and seed a local-only demo workspace:

```bash
alembic upgrade head
python -m metrichawk.seed_demo
```

The seed command prints one development ingestion key once. Store it securely in your local SDK example. The database stores only a keyed hash/verifier, not the raw key. The seed contains generic synthetic SaaS events for local development.

Start the API:

```bash
uvicorn metrichawk.api.main:app --reload --host 127.0.0.1 --port 8000
```

Start the worker in a second terminal (same virtual environment):

```bash
python -m metrichawk.worker.main
```

API health checks:

- `http://127.0.0.1:8000/health/live`
- `http://127.0.0.1:8000/health/ready`
- `http://127.0.0.1:8000/docs` (local development only)

### C. Start the web application

```bash
cd apps/web
npm install
copy .env.example .env.local  # Windows PowerShell
# cp .env.example .env.local # macOS/Linux
npm run dev
```

Open `http://localhost:3000`.

The dashboard reads the API when configured. With no telemetry it should show zero/empty states, not invented KPIs. Configure the local-only demo session only in the local `.env.local`; do not expose it in a production build.

## 5. Send a test event

The demo seed creates approved schemas for a few generic example events. Use the ingestion key printed by the seed command:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/ingest/events \
  -H "Authorization: Bearer YOUR_LOCAL_INGESTION_KEY" \
  -H "Content-Type: application/json" \
  -d '{"events":[{"event_id":"11111111-1111-4111-8111-111111111111","event_name":"sign_up_completed","event_version":1,"occurred_at":"2026-11-15T10:00:00Z","anonymous_id":"anon_demo_01","event_properties":{"method":"email","source":"demo"},"context":{"sdk_version":"0.1.0","platform":"web"},"consent":{"analytics":true}}]}'
```

Expected behaviour:

- First submission: `accepted` if the event schema is approved.
- Same event ID submitted again in the same environment: `duplicate` (idempotent).
- Unknown event/schema version: rejected with a stable error code.

The product/environment scope is resolved from the ingestion-key record. Do not add client-controlled `workspace_id`, `product_id`, or `environment_id` to the event body.

## 6. Development commands

```bash
# Python
cd python
pytest
ruff check .
ruff format --check .

# Web
cd apps/web
npm run lint
npm run typecheck

# SDK
cd packages/sdk
npm install
npm test
npm run typecheck
```

## 7. Security and privacy defaults

- SDK collection is explicit; no DOM scraping, form capture, autocapture, or session replay.
- Event properties are allow-listed by approved event schemas. Never send raw document text, private prompts, email, phone, name, credentials, or full URLs with query strings.
- Ingestion keys are environment-scoped, ingestion-only, shown once, and stored as keyed hashes.
- Authenticated APIs fail closed outside the explicitly enabled development demo mode. Production must configure OIDC/JWKS and workspace membership checks.
- Every application query must be scoped by authenticated workspace membership and resource ownership.
- Do not pass raw events or direct identifiers to an AI provider. AI must consume validated, stored aggregate result objects only.
- No autonomous experiment winner declaration or production rollout.
- Retention durations and host consent/legal basis remain explicit Phase 0/legal decisions; do not hard-code assumed retention.

Read `docs/SECURITY_BOUNDARIES.md` before exposing any service publicly.

## 8. Important open decisions before a pilot

1. Confirm the initial target SaaS application's signup-to-first-value journey, event source points, and privacy constraints.
2. Approve the initial 8–15 event taxonomy and host-side expected-action reconciliation source.
3. Confirm canonical activation and business-value definitions with the host owner.
4. Finalise auth provider configuration, deployment regions, CORS origins, secret storage and workspace/RLS policy.
5. Set ingestion/body/volume limits via load testing; do not invent quotas.
6. Approve raw-event, derived-data, export and backup retention with qualified legal/security review.
7. Validate statistical methods against A/A, known-effect, SRM, invalid-exposure and immature-cohort fixtures.
8. Complete vendor/data-processing reviews and incident-response exercises before real customer telemetry or an external pilot.

## 9. What is intentionally not implemented yet

This starter provides application boundaries and working local foundations. Remaining integration/ops work before external commercial launch includes: production Clerk/OIDC configuration, live Neon PostgreSQL migrations & RLS hardening, Upstash Redis provisioning, external AI provider DPA/key wiring, CI/CD deployment pipelines, and load benchmarking.

A requirement becomes “implemented” only when code is deployed in the target environment, passes acceptance/security tests, and has inspectable evidence.
