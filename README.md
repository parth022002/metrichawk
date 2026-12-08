<div align="center">
  <img src="apps/web/public/brand/metrichawk-mark.png" alt="MetricHawk Logo" width="76" height="76" />
  <h1>MetricHawk — Product Intelligence Platform</h1>
  <p><strong>Product Analytics, Schema Governance &amp; Experiment Integrity · <em>Measure What Matters. Trust What You Learn.</em></strong></p>
  <p>
    <code>product-analytics</code> · <code>experimentation</code> · <code>ab-testing</code> · <code>data-quality</code> · <code>causal-inference</code> · <code>cuped</code> · <code>cupac</code> · <code>sample-ratio-mismatch</code> · <code>markov-attribution</code> · <code>ai-guardrails</code>
  </p>
  <p>
    <a href="https://metrichawk.vercel.app"><strong>Live Web App &amp; Studio</strong></a> ·
    <a href="https://metrichawk-api.onrender.com/docs"><strong>Backend API (Render)</strong></a> ·
    <a href="docs/ARCHITECTURE.md"><strong>Architecture</strong></a> ·
    <a href="docs/API_CONTRACT.md"><strong>API Contract</strong></a> ·
    <a href="docs/PROPRIETARY_ALGORITHMS_AND_WORKFLOWS.md"><strong>Algorithms</strong></a> ·
    <a href="docs/SECURITY_BOUNDARIES.md"><strong>Security Standard</strong></a>
  </p>
</div>

---

## Overview

**MetricHawk** is a deterministic **measurement-assurance, product analytics, and experiment-governance platform**. It sits between raw product telemetry and leadership decisions to guarantee that numbers, retention curves, attribution ROI shares, and A/B test results cannot be distorted by silent schema drift, denominator mismatch, immature cohorts, sample ratio mismatch (SRM), or AI hallucinations.

Instead of rendering confident-looking charts over broken instrumentation, MetricHawk synchronizes **data quality -> machine learning -> causal inference -> multi-touch attribution -> verified AI synthesis** in a single fault-propagating dependency pipeline, surfaced both inside an effortless **6-in-1 All-in-One Studio** tab (`/app/intelligence`) and across specialized workflow hubs.

| Environment | Live URL / Endpoint | Verification |
|---|---|---|
| **Frontend Web & Studio (Vercel)** | https://metrichawk.vercel.app | Next.js 15 App Router (`38` routes), Clerk Auth & Organizations, Sentry |
| **All-in-One Platform Studio** | https://metrichawk.vercel.app/app/intelligence | 6-in-1 tabbed workbench for Auto-Pilot, Web Audit, Quality, ML, Experiments & AI |
| **Backend API & Worker (Render)** | https://metrichawk-api.onrender.com | FastAPI, SQLAlchemy 2.x, Neon PostgreSQL (RLS), embedded `SKIP LOCKED` worker |
| **Health Checks** | `/api/health/observability` · `/health/ready` | Production observability & live database readiness probes |

---

## The Problem MetricHawk Solves

Modern product analytics tools (`GA4`, `Mixpanel`, `Amplitude`, `PostHog`) prioritize fast chart rendering and DOM autocapture, but routinely produce **misleading or invalid product conclusions** in real engineering teams:

| Hidden Failure Mode | What Goes Wrong in Typical Tools | How MetricHawk Prevents It Deterministically |
|---|---|---|
| **Silent Schema Drift** | Missing or renamed event properties silently drop funnel steps to `0%` without warning downstream reports. | **HawkTrace DAG** validates every payload against versioned contracts and automatically marks impacted metrics and experiments compromised. |
| **Semantic Enum Drift** | Payloads remain schema-valid while category distributions (e.g., `model_tier`, `duration_bucket`) silently shift due to frontend regressions. | **HawkDrift-PSI** computes Laplace-smoothed $PSI$ and Jensen-Shannon divergence ($JSD$) across enum buckets to raise early warnings. |
| **Denominator Drift** | Overview dashboards count all signups while feature pages count exposed users, creating conflicting KPI numbers across teams. | **11-Field Metric Contract Registry** pins exact numerator, denominator, eligibility filters, exclusions, window, and version across every UI view and CSV export. |
| **Immature Cohort Crash** | Users who signed up 2 days ago appear as `0%` Day-7 retention next to completed cohorts. | **HawkMature-Horizon** mathematically separates `Mature`, `Provisional (24h)`, and `Right-Censored` cohorts and visually hatches unobserved windows. |
| **Masked SRM & Exposure Dilution** | Cumulative `50/50` counts hide multi-day randomization outages; unexposed users dilute Intention-to-Treat statistical power. | **HawkGuard-SRM++** runs Bonferroni-Holm daily strata $\chi^2$ checks + covariate $SMD$, while **HawkGate-ITT** separates Assignment from Exposure to report both ITT, $VIF$, and Complier $CACE$. |
| **Unverified Attribution & Peeking** | Broken channel telemetry inflates channel ROI; repeated dashboard peeking inflates false positives; LLMs hallucinate lift numbers. | **HawkAttrib-MarkovShapley** discounts channels by telemetry reliability, **HawkPeek-Alpha** enforces always-valid $mSPRT$, and **HawkVerify-AI** fails closed unless every metric token reconciles to stored `analysis_run_id` results. |

---

## Proprietary & Unique Innovations

1. **Synchronized Fault-Propagating 5-Stage Orchestrator (`orchestrator.py`):** Unlike disjoint analytics widgets, MetricHawk executes **Quality -> ML Cohorts -> Causal Experimentation -> Attribution -> AI Synthesis** as one dependency DAG where upstream instrumentation faults automatically suppress unsafe variance reduction (`CUPAC`), downgrade channel weights, and block AI winner claims.
2. **All-in-One 6-in-1 Studio (`/app/intelligence`):** Collapses traditionally scattered growth, quality, experimentation, ML, and governance tooling into one intuitive 6-tab cockpit so both engineers and non-technical stakeholders can audit sites, resolve event faults, forecast cohorts, verify experiments, and check AI claims in one screen.
3. **Stratified Bonferroni-Holm SRM++ with Covariate Balance & Safety-Gated Out-of-Fold CUPAC:** Goes beyond standard aggregate SRM by checking per-day stratum $\chi^2$, pre-assignment Standardized Mean Difference ($SMD$), and automatically disabling variance reduction whenever covariate imbalance triggers.
4. **Hard Boundary Between Observed Denominators and ML Forecasts (`HawkPredict-ML`):** Fader-Hardie Shifted-Beta-Geometric (`sBG`) LTV projections and L2 Logistic Propensity drivers are strictly labeled as model forecasts and isolated from canonical KPI denominators.
5. **Telemetry-Reliability-Weighted Markov-Shapley Attribution & Floor-Locked Bandits:** Multi-touch conversion credit blends absorbing Markov Removal Effects with Shapley coalition values adjusted by live event quality weights, paired with Thompson Sampling / UCB1-Tuned bandits constrained by a hard causal exploration floor.
6. **Deterministic Read-Only AI Claim Compiler (`HawkVerify-AI`):** Inspects natural-language summaries token by token against stored aggregate statistics and preflight status—eliminating numeric hallucinations and unsafe causal wording before executive decision records are saved.
7. **Privacy-By-Design Edge Quarantine & RLS Enforcement:** Zero autocapture, fail-closed `unknown` consent, automatic rejection/redaction of PII keys/values at ingestion, cryptographic HMAC key hashing, formula-sanitized CSV exports (`SEC-010`), SSRF-safe public scanning (`HawkAudit-Web`), and PostgreSQL Row-Level Security (`RLS`).

---

## Target Use Cases & Scope Boundaries

* **Who It Is Built For:** SaaS product teams, growth/data engineers, experimentation leads, and security-conscious organizations running controlled web/backend telemetry who need verifiable KPIs and defensible A/B decisions.
* **Intentional Non-Goals (Scope Discipline):** MetricHawk deliberately excludes full DOM session replay, uncurated autocapture, raw user document storage, customer-data-platform (CDP) routing, and autonomous unreviewed winner rollouts.

---

## Visual Tour & Live Screenshots

### 1. Public Platform & Assurance Workbench
Landing page hero ([metrichawk.vercel.app](https://metrichawk.vercel.app/)) introducing the deterministic assurance pipeline and interactive 4-stage inspection console (**Quality -> Contract -> Preflight -> Decision**).

![MetricHawk Landing Hero](docs/screenshots/01-landing-hero.png)

### 2. Streamlined 5-Hub Workspace & Guided Overview
The workspace organizes 18 routes behind **5 clear sidebar hubs** (`Overview`, `All-in-One Studio`, `Data & Metrics`, `Experiments & AI`, `Settings & Privacy`) and a **3-Step Quickstart Launchpad** so any team member can operate the platform in seconds.

![MetricHawk Workspace Overview](docs/screenshots/02-workspace-overview.png)

### 3. All-in-One Studio — Everything in One Tab (`/app/intelligence`)
Every core and advanced capability lives inside a single 6-tab cockpit:
1. **Auto-Pilot:** One-click 5-stage synchronized orchestrator (`POST /api/v1/intelligence/run`) with fault-protection simulation and verified executive brief.
2. **Web Audit & SDK (`HawkAudit-Web`):** SSRF-safe public site tracker scanner, consent-gate detector, auto-generated candidate event schemas, TypeScript SDK snippet, and 1-click smoke tester.
3. **Quality & Metrics:** Live event fault resolution, `HawkDrift-PSI` semantic distribution drift monitor, and locked metric contracts.
4. **Health & ML:** Interactive `HawkPredict-sBG` survival forecaster, conversion funnel, L2 logistic activation drivers, and 14-day health trends.
5. **Experiments & ROI:** `HawkGuard-SRM++`, ITT vs CACE, CUPED/CUPAC variance reduction, mSPRT always-valid p-values, `HawkAttrib-MarkovShapley` attribution, and `HawkBandit-MAB` traffic allocator.
6. **AI Briefs & Privacy:** Live `HawkVerify-AI` claim hallucination guard, immutable human decision records, and audit trail readiness.

![All-in-One Studio Auto-Pilot](docs/screenshots/03-all-in-one-studio.png)

<details>
<summary><strong>Expand Additional Live Studio & Hub Screenshots (Web Audit, ML Cohorts, Experiments ROI, Quality & Preflight)</strong></summary>

#### Tab 2: HawkAudit-Web Public Tracker Scanner & SDK Setup
![All-in-One Studio Web Audit](docs/screenshots/04-studio-webaudit.png)

#### Tab 4: HawkPredict-sBG ML Cohorts & Funnel Drivers
![All-in-One Studio ML Cohorts](docs/screenshots/05-studio-ml-cohorts.png)

#### Tab 5: Experiment Preflight, Markov-Shapley Attribution & Bandit MAB
![All-in-One Studio Experiments and Attribution](docs/screenshots/06-studio-experiments-roi.png)

#### Data & Metrics Hub — Event Quality Centre & HawkDrift-PSI
![Event Quality Centre](docs/screenshots/07-event-quality-centre.png)

#### Experiments & AI Hub — HawkGuard-SRM++ Preflight Gate
![Experiment Preflight Gate](docs/screenshots/08-experiment-preflight.png)

</details>

---

## System & User Journey Architecture

### Platform Architecture
![MetricHawk Project Architecture](docs/diagrams/MetricHawk_Project_Architecture.svg)

### End-to-End User & Assurance Flow
![MetricHawk User Journey](docs/diagrams/MetricHawk_User_Journey.svg)

---

## Proprietary Engines & Mathematical Architecture

MetricHawk unifies classical software engineering, statistical testing, machine learning, and multi-touch attribution behind a fault-propagating DAG (`python/metrichawk/orchestrator.py`):

| Stage | Engine / Module | Method & What Problem It Solves | Source Module |
|---|---|---|---|
| **Stage 1 · Quality** | **HawkTrace** | Traverses `Event Schema -> Metric Contract -> Experiment` dependency DAG to automatically flag compromised downstream assets when payloads break. | [`quality/hawktrace.py`](python/metrichawk/quality/hawktrace.py) |
| **Stage 1 · Quality** | **HawkDrift-PSI** | Computes Laplace-smoothed Population Stability Index ($PSI$) and Jensen-Shannon divergence ($JSD$) on discrete enum properties to catch silent distribution shifts inside schema-valid events. | [`quality/hawkdrift.py`](python/metrichawk/quality/hawkdrift.py) |
| **Stage 1 · Setup** | **HawkAudit-Web** | SSRF-guarded (`ipaddress` private/loopback block + `robots.txt` respect) public HTML auditor detecting third-party trackers, autocapture risk, consent gates, and synthesizing draft event schemas. | [`quality/webaudit.py`](python/metrichawk/quality/webaudit.py) |
| **Stage 2 · Cohorts** | **HawkMature-Horizon** | Enforces strict maturity boundaries (`Mature`, `Provisional 24h`, `Right-Censored`) so recent signups never zero-fill retention headlines. | [`analytics/engine.py`](python/metrichawk/analytics/engine.py) |
| **Stage 2 · ML** | **HawkPredict-ML** | Fader-Hardie Shifted-Beta-Geometric (`sBG`) Beta-prior survival MLE for LTV forecasting + pure L2-regularized Logistic Regression (with Brier calibration & ROC-AUC) over non-PII features. | [`analytics/ml_marketing.py`](python/metrichawk/analytics/ml_marketing.py) |
| **Stage 3 · Causal** | **HawkGuard-SRM++** | Runs Bonferroni-Holm adjusted daily strata $\chi^2$ SRM checks plus pre-assignment covariate Standardized Mean Difference ($SMD$) balance tests so canceling outages cannot hide. | [`experiments/preflight.py`](python/metrichawk/experiments/preflight.py) |
| **Stage 3 · Causal** | **HawkGate-ITT & CUPAC** | Separates Assignment from Exposure to compute Intention-to-Treat (ITT), Variance Inflation Factor ($VIF$), Complier CACE, K-Fold Out-of-Fold CUPAC / CUPED variance reduction (suppressed on covariate imbalance), and Fieller ratio CIs. | [`experiments/statistics.py`](python/metrichawk/experiments/statistics.py) |
| **Stage 3 · Causal** | **HawkPeek-Alpha** | Always-valid sequential testing using Mixture Sequential Probability Ratio Testing ($mSPRT$) for inflation-free continuous monitoring. | [`experiments/statistics.py`](python/metrichawk/experiments/statistics.py) |
| **Stage 4 · Growth** | **HawkAttrib-MarkovShapley** | Blends absorbing Markov Chain Removal Effect with Monte Carlo Shapley coalition credit, discounted by Stage-1 `HawkTrace` channel telemetry reliability. | [`analytics/ml_marketing.py`](python/metrichawk/analytics/ml_marketing.py) |
| **Stage 4 · Growth** | **HawkBandit-MAB** | Adaptive Thompson Sampling (Beta posterior draws) + UCB1-Tuned with a configurable minimum causal traffic floor ($e.g.\ge 10\%$) to prevent SRM blindness. | [`analytics/ml_marketing.py`](python/metrichawk/analytics/ml_marketing.py) |
| **Stage 5 · AI** | **HawkVerify-AI** | Strictly read-only executive brief compiler; reconciles every numeric token back to stored `analysis_run_id` figures and blocks causal/winner claims when preflight fails. | [`ai/explainer.py`](python/metrichawk/ai/explainer.py) |

### Synchronized 5-Stage Backend Pipeline (`POST /api/v1/intelligence/run`)

```text
Stage 1 (Quality & Drift) ──[reliability weight & gate flag]──▶ Stage 2 (sBG ML & Logistic Propensity)
         │                                                                   │
         ▼ [suppresses CUPAC/CACE if Stage 1 critical]                       ▼
Stage 3 (SRM++ / ITT / CUPAC / mSPRT) ──▶ Stage 4 (Telemetry-Weighted Markov-Shapley + MAB)
         │                                                                   │
         └──────────────────────────▶ Stage 5 (HawkVerify-AI Claim Reconciler) ◀───────────────┘
```

---

## Repository Structure

```text
MetricHawk/
├── apps/web/                         # Next.js 15 App Router frontend (38 routes)
│   ├── app/                          # Marketing pages (/platform, /security, /pricing, /docs) & /app/* hubs
│   │   ├── app/intelligence/         # 6-in-1 All-in-One Platform Studio (One-Tab cockpit)
│   │   ├── app/events/               # Event Quality Centre & Versioned Schema Dictionary
│   │   ├── app/metrics/              # 11-field Canonical Metric Contract Registry
│   │   ├── app/analytics/            # Health, Funnels, Right-Censored Cohorts & Feature Adoption
│   │   ├── app/experiments/          # Experiment Plans, Preflight Gate & Results/CACE
│   │   ├── app/decisions/            # Append-only Human Decision Records & HawkVerify-AI
│   │   └── app/governance/           # Audit Logs, Durable Deletion, Keys, Products & RBAC Team
│   ├── components/                   # Shared WorkspaceShell, MarketingShell, PageHeader, Charts & Context
│   └── lib/                          # Deterministic client engines parity, API client, types & sandbox
├── packages/
│   ├── sdk/                          # @metrichawk/sdk typed browser/server SDK + Vitest suite
│   └── contracts/                    # JSON Schema (event-envelope.v1) + canonical SaaS baseline + brand tokens
├── python/
│   ├── metrichawk/
│   │   ├── orchestrator.py           # Synchronized 5-stage Unified Intelligence Engine
│   │   ├── api/                      # FastAPI modular routers (ingest, quality, analytics, intelligence, etc.)
│   │   ├── analytics/                # Right-censored analytics + sBG / Logistic / Markov-Shapley / MAB
│   │   ├── experiments/              # HMAC-SHA256 assignment, SRM++, CUPAC, mSPRT, Fieller, CACE
│   │   ├── quality/                  # Diagnostics, HawkTrace DAG, HawkDrift-PSI, HawkAudit-Web scraper
│   │   ├── metrics/                  # Canonical contract lifecycle validator & dependency graph
│   │   ├── governance/               # Clerk/OIDC JWKS auth, 4-role RBAC, MFA gates, formula-safe CSV exports
│   │   ├── ai/                       # Grounded HawkVerify-AI reconciler
│   │   ├── worker/                   # PostgreSQL SKIP LOCKED job runner + Dead-Letter Queue (DLQ)
│   │   └── db/                       # SQLAlchemy 2.x 17-table relational schema + RLS context helper
│   ├── alembic/                      # Database migrations (0001_initial_schema, 0002_rls_tenant_isolation)
│   └── tests/                        # 64 automated unit, integration, security (SEC-001..020) & stats tests
├── docs/                             # ADRs, API contract, runbooks, architecture diagrams & screenshots
├── examples/                         # Valid & rejected synthetic ingestion event fixtures
├── infra/                            # Local PostgreSQL Docker Compose configuration
├── scripts/                          # Local bootstrap scripts (PowerShell & Bash)
├── Dockerfile.python                 # Production container image for Render API/Worker
├── Makefile                          # Common local dev, test, migration & seed shortcuts
└── package.json                      # Root npm workspaces configuration
```

---

## Technology Stack

| Layer | Technology & Role |
|---|---|
| **Frontend** | Next.js `15.5`, React `19`, TypeScript `5.7`, Tailwind CSS `3.4`, Recharts `2.13`, Lucide Icons |
| **SDK** | `@metrichawk/sdk` (TypeScript ESM/browser + server HMAC request signing, Vitest) |
| **Backend API** | Python `3.12+`, FastAPI, Pydantic v2, Uvicorn |
| **Statistics & ML** | SciPy, Statsmodels, pure-Python regularized MLE (`sBG`, L2 Logistic, Markov/Shapley, Thompson MAB) |
| **Database & Isolation** | Neon PostgreSQL, SQLAlchemy `2.x`, Alembic migrations, Postgres Row-Level Security (`RLS`) |
| **Auth & Access Control** | Clerk Next.js (`@clerk/nextjs` + Organizations + MFA) + FastAPI OIDC/JWKS + 4-role RBAC (`Owner`, `Admin`, `Analyst`, `Read-only`) |
| **Rate Limiting & Ops** | Upstash Redis sliding-window rate limiter, Sentry (`@sentry/nextjs` + `sentry-sdk`), OpenTelemetry OTLP |
| **Hosting & CI** | Vercel (`metrichawk.vercel.app`) & Render (`metrichawk-api.onrender.com`) |

---

## Security, Privacy & Integrity Boundaries

MetricHawk enforces privacy-by-design and strict analytical guardrails across every layer:
1. **No Autocapture or Document Scraping:** `@metrichawk/sdk` captures explicit named events only (`track`, `identify`, `setConsent`), failing closed when consent is `unknown`.
2. **Edge PII Quarantine:** Ingestion rejects forbidden property keys (`email`, `phone`, `name`, `document_text`, `prompt`, `password`) and regex-matched PII values before persistence.
3. **Environment-Scoped Cryptographic Keys:** Ingestion keys apply only to a single `workspace -> product -> environment -> source`, are shown once, and are stored strictly as keyed HMAC hashes (optional `X-MetricHawk-Signature` request signing with replay protection).
4. **PostgreSQL Row-Level Security (RLS):** Tenant and environment isolation is enforced both in server-side FastAPI dependencies and via `set_tenant_rls_context()` Postgres RLS (`0002_rls_tenant_isolation`).
5. **CSV Formula Guard (`SEC-010`):** Spreadsheet exports sanitize leading `=`, `+`, `-`, `@`, tab, and CR characters and embed exact filter/metric provenance headers.
6. **SSRF & Anti-Bypass Guarantees:** `HawkAudit-Web` validates DNS/IP resolution to block private/loopback/metadata IPs (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, etc.), respects `robots.txt`, never logs into gated pages, and never bypasses CAPTCHAs.
7. **Grounded Read-Only AI:** `HawkVerify-AI` receives authorized aggregate result summaries only and cannot invent numbers, run arbitrary SQL, or promote experiment winners autonomously.

---

## Local Development Quick Start

### Prerequisites
- **Node.js** 20+ & **npm** 10+
- **Python** 3.12+
- **PostgreSQL 16+** (via Docker Desktop `infra/docker-compose.yml` or Neon connection string)

### 1. Start PostgreSQL & Setup Python Backend
```bash
# Start local Postgres (optional if using Neon DATABASE_URL)
docker compose -f infra/docker-compose.yml up -d postgres

# Setup Python environment & install dev dependencies
cd python
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux:        source .venv/bin/activate
pip install --upgrade pip && pip install -e ".[dev]"

# Configure environment & apply migrations + baseline seed
cp .env.example .env
alembic upgrade head
python -m metrichawk.seed_demo
```

Run the FastAPI server (and optional background worker):
```bash
uvicorn metrichawk.api.main:app --reload --host 127.0.0.1 --port 8000
# Separate terminal (or set EMBEDDED_WORKER_ENABLED=true):
python -m metrichawk.worker.main
```

### 2. Setup & Run Next.js Frontend
```bash
cd apps/web
npm install
cp .env.example .env.local
npm run dev
```
Visit **`http://localhost:3000`** for the landing site and **`http://localhost:3000/app/intelligence`** for the All-in-One Studio.

### 3. Build & Test Commands
```bash
# Python lint & test suite (64 unit, integration, statistical & security specs)
cd python && ruff check . && pytest -q

# TypeScript SDK tests & typecheck (7 Vitest specs)
cd packages/sdk && npm install && npm test && npm run typecheck

# Next.js typecheck, ESLint & production build (38 routes)
cd apps/web && npm run typecheck && npm run lint && npm run build
```

---

## API Endpoint Map

| Prefix | Capabilities |
|---|---|
| `/health/*` | `GET /health/live`, `GET /health/ready` (DB readiness), `GET /health/observability` |
| `/api/v1/auth/*` | Clerk/OIDC session resolution & workspace bootstrap (`POST /api/v1/auth/bootstrap`) |
| `/api/v1/ingest/*` | Idempotent event batch ingestion (`POST /api/v1/ingest/events`), PII quarantine, rate limiting |
| `/api/v1/instrumentation/*` | Event schema contracts, structural schema diff, SSRF-safe `HawkAudit-Web` scanner |
| `/api/v1/quality/*` | Event Quality diagnostics, `HawkDrift-PSI`, expected-action reconciliation, `HawkTrace` blast radius |
| `/api/v1/metrics/*` | 11-field versioned metric contract lifecycle (`draft -> review -> approved -> deprecated`) |
| `/api/v1/analytics/*` | Product Health, Ordered Funnels, `HawkMature-Horizon` Cohorts, Feature Adoption & `HawkPredict-ML` |
| `/api/v1/experiments/*` | HMAC assignment, `HawkGuard-SRM++` preflight, covariate SMD balance, reviewer approval gate, CACE & CUPAC |
| `/api/v1/intelligence/*` | Unified 5-stage synchronized orchestrator (`POST /api/v1/intelligence/run`, `GET /runs`) |
| `/api/v1/decisions/*` & `/ai/*` | Human Decision Records & `HawkVerify-AI` evidence-reconciled explainer |
| `/api/v1/governance/*` & `/keys/*` | Append-only audit trail, DPDP erasure + re-erasure replay, formula-safe CSV exports, key rotation |

---

## Documentation Index

| Document | Purpose |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Multi-layer system architecture, data flows & component boundaries |
| [`docs/PROPRIETARY_ALGORITHMS_AND_WORKFLOWS.md`](docs/PROPRIETARY_ALGORITHMS_AND_WORKFLOWS.md) | Mathematical specification of all proprietary MetricHawk engines |
| [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) | Full HTTP API payload contracts, error codes & headers |
| [`docs/SECURITY_BOUNDARIES.md`](docs/SECURITY_BOUNDARIES.md) | Tenant RLS, key hashing, SSRF protections, AI boundary & CSP/headers |
| [`docs/PHASE0_COMPLIANCE_AND_RETENTION.md`](docs/PHASE0_COMPLIANCE_AND_RETENTION.md) | DPDP & CERT-In privacy baseline, consent fail-closed rules & retention policies |
| [`docs/OPERATIONAL_RUNBOOKS.md`](docs/OPERATIONAL_RUNBOOKS.md) | Production incident, backup/DR, key compromise & worker DLQ runbooks |
| [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) | Detailed audit of completed subsystems & external pre-commercial checklist |

---

## Keywords & GitHub Topics

`product-analytics` · `product-intelligence` · `experimentation` · `ab-testing` · `causal-inference` · `data-quality` · `schema-governance` · `sample-ratio-mismatch` · `cuped` · `cupac` · `sequential-testing` · `msprt` · `cohort-analysis` · `markov-attribution` · `shapley-value` · `multi-armed-bandit` · `thompson-sampling` · `ai-guardrails` · `llm-hallucination-prevention` · `privacy-by-design` · `dpdp` · `row-level-security` · `nextjs` · `fastapi` · `postgresql` · `typescript-sdk`
