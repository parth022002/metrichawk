# ADR-002 — Target Host Application, Canonical Contracts & Infrastructure Isolation

- **Status:** Accepted (Phase 0 Sign-Off Complete)
- **Decides:** `OD-001`, `OD-002`, `OD-003`, `OD-004`, `OD-005`, `OD-006` (`P0.2`–`P0.6`)

## 1. Target Host Boundary (`OD-001` / `P0.2`)

MetricHawk instruments the **MetricHawk web workspace (`apps/web`) and controlled SaaS application targets** via `@metrichawk/sdk` (`MetricHawkClient` for browser UI telemetry and `MetricHawkServerClient` with HMAC-SHA256 signing for authoritative server-side state transitions) plus `POST /api/v1/ingest/events`.

- Direct identifiers (`email`, `phone`, `name`, prompts, raw document text, clipboard contents) are strictly excluded at both SDK pre-flight and server ingest gates (`PRIVACY_POLICY_QUARANTINED`).
- Unknown analytics consent (`consent.analytics !== true`) fails closed and drops collection before queueing.

## 2. Approved Baseline Event Taxonomy (`OD-003` / `P0.3`)

The 12 baseline SaaS events in [`packages/contracts/schemas/saas-baseline-contracts.v1.json`](../packages/contracts/schemas/saas-baseline-contracts.v1.json) (`status: "approved_phase0_baseline"`) are approved for ingestion and seeded via `seed_phase0_baseline()`:

| Event Name | Owner | Scope / Journey Stage |
|---|---|---|
| `landing_page_viewed` | `growth-lead` | Public marketing acquisition |
| `signup_started` | `growth-lead` | Account registration start |
| `signup_completed` | `growth-lead` | Authoritative server/Clerk registration |
| `onboarding_started` | `activation-pm` | Workspace onboarding entry |
| `onboarding_step_completed` | `activation-pm` | Step-level progress tracking |
| `onboarding_completed` | `activation-pm` | Onboarding finish (`duration_bucket`) |
| `file_upload_started` | `core-eng` | Core workflow input initiation |
| `first_analysis_completed` | `core-pm` | Authoritative first value transition |
| `analysis_results_viewed` | `core-pm` | Results surface view |
| `saved_view_created` | `core-pm` | Saved segment/funnel/cohort creation |
| `meaningful_action_completed` | `core-pm` | Retention-qualifying value action |
| `subscription_started` | `billing-owner` | Tier conversion event |

## 3. Canonical Activation & Core Metric Contracts (`OD-002` / `P0.4`)

Approved immutable v1 contracts seeded in `seed_phase0_baseline()`:
- **`activation_7d`** (*7-Day Activation Rate*): Distinct eligible adult signups completing `first_analysis_completed` and `analysis_results_viewed` within 7 days of `signup_completed` (UTC, 7d + 24h late grace).
- **`signup_conversion`** (*Signup Conversion Rate*): Distinct users completing `signup_completed` within 24h of `signup_started` (24h + 24h late grace).
- **`onboarding_funnel_conversion`** (*Onboarding Funnel Conversion*): Distinct users completing `onboarding_completed` within 7 days of `onboarding_started`.
- **`d7_exact_retention`** (*Day-7 Exact Retention*): Distinct cohort users firing `meaningful_action_completed` in exact 168h–192h window post-signup with strict right-censoring (`INCOMPLETE` rather than `0%` before horizon closure).

## 4. Expected-Action Reconciliation Denominator (`OD-004` / `P0.5`)

Ingestion completeness is reconciled against authoritative **PostgreSQL expected-action counts** (for example Clerk/host database signup and server-transition row counts) submitted to `POST /api/v1/quality/reconcile` and verified asynchronously by `events.reconcile_expected_actions` worker jobs. MetricHawk never derives ingestion coverage denominators solely from accepted events.

## 5. Hosting, Auth & PostgreSQL RLS Isolation (`OD-005`, `OD-006` / `P0.6`)

- **Frontend Hosting:** Vercel (`https://metrichawk.vercel.app`, `apps/web`, `vercel.json` security headers).
- **Backend & Worker Hosting:** Render (`https://metrichawk-api.onrender.com`, FastAPI + `EMBEDDED_WORKER_ENABLED=true`, optional standalone worker `python -m metrichawk.worker.main`).
- **Identity & Auth:** Clerk (`app_3N6QQLqixlmA9Bgh60EBVzVxfOl`) with Organizations enabled (`membership optional`), Authenticator App + Backup Code MFA enabled (`required_for_sign_in` policy configurable per org), `/api/webhooks/clerk` Svix verification, and FastAPI OIDC/JWKS validation (`DEMO_AUTH_ENABLED=false` outside local development).
- **Observability:** Sentry (`metrichawk-frontend`, `metrichawk-api`) + Sentry OTLP ingestion with `userInfo: false` and header/cookie/payload scrubbing.
- **PostgreSQL RLS & Least-Privilege Roles:** Alembic migration `0002_rls_tenant_isolation` enables PostgreSQL Row-Level Security on all 13 workspace-scoped tables keyed off transaction-local `app.current_workspace_id` (`set_tenant_rls_context()` in `metrichawk/db/session.py`). Recommended dedicated Neon roles prior to customer pilot:

```sql
CREATE ROLE api_runtime NOLOGIN;
CREATE ROLE worker_runtime NOLOGIN;
CREATE ROLE analytics_readonly NOLOGIN;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO api_runtime, worker_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO analytics_readonly;
```
