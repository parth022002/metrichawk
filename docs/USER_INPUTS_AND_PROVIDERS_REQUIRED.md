# MetricHawk — Pending Inputs & Providers Required

**Document Purpose:** Single consolidated checklist of **only the remaining pending** credentials, accounts, product decisions, legal sign-offs, and brand deliverables needed before moving to live host telemetry, staging, or an external pilot.

> **Important Rule from the PDRD & Security Standard:** MetricHawk never invents customer claims, retention durations, legal compliance assertions, host event taxonomies, or production credentials. Every item below corresponds to an explicit Phase 0 (`G0` / `SG0`) or pre-pilot (`G1`–`G6` / `SG1`–`SG6`) gate.

---

## 1. Host Product & Phase 0 Product Decisions (Blocks Gate `G0`)

| ID | What You Need to Provide / Decide | Why It Is Needed | Where It Goes | Status |
|---|---|---|---|---|
| **U-01** | **Target Application Decision (`OD-001`):** Confirm the first SaaS web/server application to instrument with MetricHawk (your production application OR a controlled staging/demo SaaS target). | MetricHawk is a standalone measurement-assurance platform; it instruments an application's explicit events without owning its UX or transactions. | `docs/ADR-002`, Target App | `[ ] Pending` |
| **U-02** | **Target App Route & Event Map:** Identify the exact server handlers and client views for signup, onboarding, core value, and billing in the application you want to measure. | Required to place server-side `MetricHawk` events at authoritative state transitions (e.g., `signup_completed`, `first_analysis_completed`). | Host Integration Plan | `[ ] Pending` |
| **U-03** | **Initial 8–15 Event Taxonomy & Property Allow-Lists (`OD-003`):** Approve the initial SaaS event taxonomy (`signup_started`, `signup_completed`, `onboarding_completed`, `first_analysis_completed`, `analysis_results_viewed`, `saved_view_created`, `subscription_started`, etc.), enum values, numeric buckets, and **named Event Owner** per event. | Production ingestion rejects any event without an `approved` schema version (`ADR-003`). | Event Dictionary / Seed | `[ ] Pending` |
| **U-04** | **Canonical Activation Metric Definition (`OD-002`):** Confirm or revise your activation definition: *"Eligible new signup completes `first_analysis_completed` AND `analysis_results_viewed` within 7 days of `signup_completed` (excluding internal/QA accounts)."* | Governs Product Health, Cohort Explorer, and primary experiment metric contracts. | `activation_7d` Metric Contract | `[ ] Pending` |
| **U-05** | **Independent Expected-Action Reconciliation Source (`OD-004`):** Specify the host database count / server audit source used to verify MetricHawk coverage (so we never manufacture coverage denominators from accepted events alone). | Required by `FR-006` and Event Quality Centre to compute true event loss / drop rate. | Quality Reconciliation Job | `[ ] Pending` |
| **U-06** | **Named Approvers & Workspace Owners:** Provide real user IDs/emails for **Owner**, **Admin**, **Analyst**, and **Decision Approver** roles (and whether Analysts have delegated schema/decision approval rights). | Required for RBAC (`FR-023`), audit trails (`FR-020`), and human-owned Decision Records (`FR-018`). | Workspace Memberships / Clerk | `[ ] Pending` |

---

## 2. Remaining Infrastructure Accounts, Auth & Observability (`OD-005`, `OD-006`)

Provide these before deploying **staging** and **production**—never reuse credentials across environments.

### A. Authentication & Identity (`OD-005`, Clerk / OIDC)
| Variable / Item | What to Provide | Scope |
|---|---|---|
| **Auth Provider Choice** | Confirm **Clerk** (recommended in architecture diagram) or another OIDC provider (Auth0 / Cognito / WorkOS). | Auth Architecture |
| `AUTH_ISSUER` | OIDC Issuer URL (e.g., `https://<your-clerk-domain>`). | Backend & Frontend |
| `AUTH_AUDIENCE` | Expected JWT `aud` claim for MetricHawk API. | Backend |
| `AUTH_JWKS_URL` | JWKS endpoint (`/.well-known/jwks.json`) for server-side signature & key-rotation verification. | Backend |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Clerk keys (if using Clerk) for Next.js App Router sign-in/session middleware. **Note:** Set `DEMO_AUTH_ENABLED=false` in staging & production. | Vercel / Render |
| **MFA Policy** | Confirm MFA enforcement in Clerk/OIDC for all `Owner` and `Admin` accounts (`SEC-003`). | Auth Provider Dashboard |

### B. Hosting, Production DB Isolation & Observability
| Variable / Item | What to Provide | Scope |
|---|---|---|
| **Vercel Deployment** | Import `parth022002/metrichawk` in Vercel (Root Directory: `apps/web`, default `*.vercel.app` URL — no custom domain needed) and set `API_BASE_URL` / `NEXT_PUBLIC_API_BASE_URL`. | Frontend Hosting |
| **Render Services** | Render account for (1) FastAPI Web Service (long-running) and (2) Python Background Worker (`python -m metrichawk.worker.main`) + region alignment. | API & Worker Hosting |
| **Staging/Prod Neon Branches & DB Roles** | Separate Neon `staging` and `production` branches (with PITR retention policy) and least-privilege PostgreSQL roles (`api_runtime`, `worker_runtime`, `analytics_readonly`, `migrator`). | Neon / Production Ops |
| `SENTRY_DSN` | Separate Sentry DSNs for `web`, `api`, and `worker` with PII scrubbing enabled. | Observability |
| `OTEL_EXPORTER_OTLP_ENDPOINT` & Headers | OpenTelemetry collector endpoint & auth headers (verify India/regional log residency if CERT-In applies). | Observability |

---

## 3. Legal, Privacy, Security & Compliance Decisions (`OD-008`, `OD-009`, `SEC-OD-01`–`SEC-OD-16`)

MetricHawk code **deliberately refuses** to hard-code assumed retention windows, consent semantics, or compliance claims without your sign-off and qualified legal review.

| ID | Required Decision / Document | Specific Details Needed From You |
|---|---|---|
| **L-01** | **Data Fiduciary / Processor Role & DPA (`SEC-OD-01`)** | Confirm MetricHawk acts as **Data Processor** for host telemetry and **Fiduciary/Controller** for its own account/billing/audit logs; provide customer DPA template & subprocessor list. |
| **L-02** | **India DPDP Act 2023 & Rules 2025 Review (`§18.5`)** | Qualified legal counsel review covering notice/consent (Rules May 2027 milestone), purpose limitation, Data Principal rights (access, correction, erasure, grievance officer contact email), and confirming MetricHawk is **not** a Consent Manager (Nov 2026 milestone). |
| **L-03** | **Child / Minor Exclusion Verification (`DPDP Sec 9`)** | Confirm connected applications are restricted to adults (18+) OR provide a host-side age-eligibility exclusion signal so zero minor data is profiled. |
| **L-04** | **Host Consent Contract (`OD-009`)** | Define exact consent signal semantics (`granted` / `denied` / `withdrawn` / `unknown` — note `unknown` fails closed in MetricHawk SDK) and how consent withdrawal triggers erasure/suppression. |
| **L-05** | **Data Retention Schedule (`OD-008`, `SEC-OD-05`)** | Specify exact retention days for: (a) `raw_events`, (b) `rejected_events`, (c) `identity_links`, (d) `derived_metrics` / `analysis_runs`, (e) `exports`, (f) `audit_events` & security logs (evaluate CERT-In 180-day ICT log rule & DPDP Rule 6 1-year security retention). |
| **L-06** | **CERT-In & Regional Log Residency (`SEC-OD-06`)** | Confirm whether Indian CERT-In 6-hour incident reporting & 180-day in-India ICT log retention apply to your entity, and verify log/backup regions across Render, Neon, Vercel, Sentry, and Upstash. |
| **L-07** | **Ingestion Payload & Rate Limits (`OD-007`)** | Approve/load-test initial caps (baseline proposal: max 100 events/batch, 256 KB request body, 16 KB/event, per-key req/min quota). |
| **L-08** | **RPO / RTO & Incident Contacts (`SEC-OD-13`, `SEC-OD-15`)** | Approve target RPO (e.g., ≤ 24h) / RTO (e.g., ≤ 8h), and name the **Incident Commander**, 24/7 escalation channel, and official **Security / Grievance Point of Contact** (`security@...` / `privacy@...`). |
| **L-09** | **AI Provider DPA & Token Spend Cap (`OD-010`, `SEC-OD-12`)** | Confirm zero-data-retention / no-training terms and monthly token spend cap / per-workspace rate limit for Groq & OpenRouter before production AI summaries. |

---

## 4. Remaining Optional Brand Enhancements

*(Primary logo lockup, standalone 512px favicon, multi-size `favicon.ico`, 180×180 `apple-touch-icon.png`, brand tokens, and Brand Guidelines v1.0 are already installed under `apps/web/public/brand/` and `docs/brand/`, and hosting uses default `*.vercel.app` with no custom domain.)*

| Asset / Item | Why It Is Needed | Current Status |
|---|---|---|
| **Master Vector Logo (`metrichawk-mark.svg` & full vector `.svg`)** | Brand Guidelines §23 lists vector masters as an optional upgrade for infinite vector scaling beyond the approved 512px/1024px PNG masters. | `[ ] Optional` |
| **Reversed / Light-on-Dark Full Logo (`metrichawk-logo-on-dark.png` / `.svg`)** | Brand Guidelines §06 keeps the current dark-navy wordmark on light surfaces; only needed if adding full dark-mode header parity later. | `[ ] Optional (Dark Mode only)` |
| **Self-Hosted Font Files (`Inter` & `JetBrains Mono` `.woff2`)** | Brand Guidelines §21 recommends self-hosting `.woff2` files in `apps/web/public/fonts/` if strict offline/CSP font bundling is needed. | `[ ] Optional` |

---

## 5. Statistical, Experimentation & Commercial Sign-Offs

| ID | Item You Need to Provide / Approve | Detail |
|---|---|---|
| **S-01** | **Experimentation Assignment Mode (`FR-015`)** | Confirm whether MVP uses MetricHawk's **deterministic HMAC-SHA256 demo/internal allocator** only, OR provide API/webhook specs if integrating an existing feature-flag tool (e.g., GrowthBook / LaunchDarkly / Statsig) in R2. |
| **S-02** | **Statistical Defaults Sign-Off (`§14.4`)** | Confirm default `alpha = 0.05` (two-sided), `power = 0.80` (or `0.90` for high-risk changes), `SRM threshold p < 0.001`, `late-event grace = 24h`, `session timeout = 30 min`, and `fixed-horizon` (no peeking) policy. |
| **S-03** | **Customer Discovery & Pricing (`OD-011`)** | Conduct 8–12 discovery interviews with target PMs/analysts/founders and confirm pricing/packaging tiers before publishing any `/pricing` page or commercial claims on the marketing site. |
| **S-04** | **Verified Social Proof / Case Studies** | Do NOT publish logos, testimonials, or lift percentages until real pilot customers give written permission. Provide approved case-study copy only after pilot completion. |
