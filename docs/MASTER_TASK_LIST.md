# MetricHawk — Pending Tasks & Remaining Engineering Roadmap

**Product:** MetricHawk — Product Intelligence Platform (*Product Analytics & Experiment Integrity*)  
**Tagline:** *Measure What Matters. Trust What You Learn.*  
**Scope:** Contains completed Phase 0 & Phases 4–6 verification records alongside the remaining human/external pre-pilot milestones. Completed Phase 1 (frontend/brand), Phase 2 (signed ingestion, `@metrichawk/sdk`, schema lifecycle, expected-action reconciliation & 60-min alert verification), Phase 3 (metric versioning/provenance, product health, saved segments, DB-to-CSV reconciliation), and all automated engineering controls (`SEC-001`–`SEC-020`, RLS, worker jobs, Clerk JWKS/MFA) are implemented and verified.

---

## Pre-Commercial Pilot Human Milestones

| Area | Remaining Action |
|---|---|
| **Clerk Admin Bootstrap (`U-06`)** | Sign up the first admin user on `https://metrichawk.vercel.app/sign-up`, verify Authenticator/Backup MFA, and invite pilot organization members. |
| **External Legal & DR Review (`P0.7`, `P6.4`)** | Complete external legal counsel sign-off on [PHASE0_COMPLIANCE_AND_RETENTION.md](./PHASE0_COMPLIANCE_AND_RETENTION.md) and run a live tabletop disaster drill using [OPERATIONAL_RUNBOOKS.md](./OPERATIONAL_RUNBOOKS.md). |
| **Customer Pilot Fieldwork (`P6.5`)** | Conduct 8–12 human customer discovery interviews and 5–8 representative user usability sessions prior to external commercial launch. |

---

## Phase 0 — Discovery, Host Audit, Contracts & Decisions (Gate `G0` / `SG0`) — **Complete**

- [x] **P0.2 Target Host Product Gate (`OD-001`, `ADR-002`):** Signed off target host boundary (MetricHawk web workspace + controlled SaaS target) with server/client SDK emission rules and zero-PII boundary in [ADR-002-target-host-and-contracts.md](./ADR-002-target-host-and-contracts.md).
- [x] **P0.3 Initial Event Taxonomy Sign-Off (`OD-003`):** Approved 12 core SaaS events (`approved_phase0_baseline` in `saas-baseline-contracts.v1.json`) with property allow-lists, PII classes, named owners, and `seed_phase0_baseline()`.
- [x] **P0.4 Canonical Activation & Initial 4 Metric Contracts (`OD-002`):** Approved and wired seeding for `activation_7d`, `signup_conversion`, `onboarding_funnel_conversion`, and `d7_exact_retention` with explicit numerator, denominator, eligible population, exclusions, UTC window, and maturity policy.
- [x] **P0.5 Coverage Reconciliation Source (`OD-004`):** Locked independent PostgreSQL host expected-action counts via `/api/v1/quality/reconcile` and `events.reconcile_expected_actions` worker verification.
- [x] **P0.6 Infrastructure, Auth & PostgreSQL RLS (`OD-005`, `OD-006`):** Wired Neon PostgreSQL, Alembic `0001_initial` + `0002_rls_tenant_isolation` (`set_tenant_rls_context()`), Upstash Redis, Clerk (`app_3N6QQLqixlmA9Bgh60EBVzVxfOl` + Organizations + TOTP/Backup MFA + JWKS + `/api/webhooks/clerk`), Render API + embedded worker (`metrichawk-api.onrender.com`), Vercel (`metrichawk.vercel.app`), Sentry, and OTLP ingestion. *(Separate Neon staging branch and custom-domain Clerk production instance apply when promoting beyond beta.)*
- [x] **P0.7 Privacy, Retention, Statistical & Governance Baseline (`OD-007`–`OD-012`, `SEC-OD-01`–`SEC-OD-16`):** Documented Phase 0 retention schedule (`90d` raw events, `180d+`/`365d` ICT & audit logs), 18+ adult-only exclusion gate, fail-closed consent contract, RPO <= 24h / RTO <= 8h, and statistical defaults (`alpha=0.05`, `power=0.80`, `SRM p<0.001`) in [PHASE0_COMPLIANCE_AND_RETENTION.md](./PHASE0_COMPLIANCE_AND_RETENTION.md) *(pending external legal counsel sign-off before external commercial pilot)*.
- [x] **P0.8 Brand Guidelines, Icons & Vector SVG Assets:** Synchronized PNG favicons/logos, tokens, Brand Guidelines v1.0, and `.svg` vector masters (`metrichawk-mark.svg`, `metrichawk-logo.svg`, `metrichawk-logo-on-dark.svg`) across `apps/web/public/brand/` and `docs/brand/`.

---

## Phase 4 — Experimentation Integrity & Statistical Engine (Gates `G3`, `G4`) — **Complete**

- [x] **P4.1 Experiment Plan (`FR-014`, `§14.2`):**
  - [x] Backend: Enforced separate reviewer approval gate (`POST /api/v1/experiments/{id}/submit-review`, `/approve` blocking `SELF_REVIEW_FORBIDDEN`, `/stop`) in `metrichawk/api/experiments.py`.
- [x] **P4.3–P4.4 Experimentation Covariate Balance & Worker Automation (`FR-016`, `FR-017`):**
  - [x] Wired `compute_covariate_balance()` (`SMD <= 0.10`), `POST /api/v1/experiments/{id}/covariate-check`, automatic pre-assignment covariate checks inside preflight, `POST /api/v1/experiments/{id}/schedule-evaluation`, and `experiments.evaluate_fixed_horizon` in `metrichawk/worker/main.py`.

---

## Phase 5 — Evidence-Linked Decisions & Governance Hardening (Gate `G5`) — **Complete**

- [x] **P5.1–P5.3 Governance & Compliance Hardening (`FR-018`–`FR-023`):**
  - [x] Backend & Worker: Implemented scoped erasure across `RawEvent`, `ExperimentAssignment`, and `ExperimentExposure`, `POST /api/v1/governance/re-erasure-replay` + `governance.replay_erasures` worker replay handler, Clerk JWT MFA verification (`fva`/`amr` + `REQUIRE_MFA_FOR_PRIVILEGED`), and live UI sync for experiments, decisions, exports, and erasure requests.

---

## Phase 6 — Security Hardening, Performance, Accessibility & Pilot Readiness (Gates `G6`, `SG1`–`SG6`) — **Engineering Complete**

- [x] **P6.1 Security & Isolation Verification (`SEC-001`–`SEC-020`):** Implemented automated negative tests (`tests/test_phase4_to_phase6.py`) covering cross-tenant IDOR, role bypass, tampered JWT rejection, revoked/wrong-env keys, PII rejection, payload limits, rate limits, CSV formula injection, AI tenant isolation, and post-restore re-erasure replay.
- [x] **P6.2 Load & Freshness Benchmarks (`§21`):** Added deterministic benchmark harness (`metrichawk/benchmark.py`) and automated query latency assertions (`health`, `funnel`, `cohort`, `PII scanner`). *(Full production load drill against isolated Neon branch optional prior to pilot.)*
- [x] **P6.3 Accessibility & Responsive Guardrails (`§20.7`):** Implemented `@media (prefers-reduced-motion: reduce)` (`globals.css`), keyboard skip-to-main-content links + landmarks (`marketing-shell.tsx`, `workspace-shell.tsx`), and responsive layouts across breakpoints.
- [x] **P6.4 Operational Runbooks (`§24`):** Authored all 8 operational & disaster recovery runbooks in [OPERATIONAL_RUNBOOKS.md](./OPERATIONAL_RUNBOOKS.md). *(Schedule live human tabletop drill ahead of external pilot.)*
- [ ] **P6.5 Controlled Pilot & Discovery (`OD-011`):** Conduct 8–12 human customer discovery interviews and 5–8 representative user usability sessions prior to external commercial pilot launch.
