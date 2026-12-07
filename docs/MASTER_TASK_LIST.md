# MetricHawk — Pending Tasks & Remaining Engineering Roadmap

**Product:** MetricHawk — Product Intelligence Platform (*Product Analytics & Experiment Integrity*)  
**Tagline:** *Measure What Matters. Trust What You Learn.*  
**Scope:** Contains **only remaining/pending tasks**. Completed Phase 1 (frontend/brand), Phase 2 (signed ingestion, `@metrichawk/sdk`, schema lifecycle, expected-action reconciliation & 60-min alert verification), Phase 3 (metric versioning/provenance, product health, saved segments, DB-to-CSV reconciliation), and verified Phase 0/4/5 core engines have been removed.

---

## Remaining Work by Layer

| Layer | Remaining Work |
|---|---|
| **API (`python/metrichawk/api`)** | Clerk/OIDC JWKS signature & MFA verification in staging/production (`DEMO_AUTH_ENABLED=false` outside dev) |
| **Worker (`python/metrichawk/worker`)** | Periodic scheduled metric-run & fixed-horizon experiment evaluation jobs, backup-restore re-erasure replay automation |
| **Database & Security** | PostgreSQL RLS (`SET LOCAL` transaction context for Neon pooler), separate runtime/worker/readonly DB roles, `identity_links` isolation, full `SEC-001`–`SEC-020` negative suite |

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

## Phase 4 — Experimentation Integrity & Statistical Engine (Gates `G3`, `G4`)

- [ ] **P4.1 Experiment Plan (`FR-014`, `§14.2`):**
  - [ ] Backend: Enforce separate reviewer approval gate before plan transition to active.
- [ ] **P4.3–P4.4 Experimentation Covariate Balance & Worker Automation (`FR-016`, `FR-017`):**
  - [ ] Wire automated pre-experiment covariate balance check and scheduled fixed-horizon worker evaluation jobs.

---

## Phase 5 — Evidence-Linked Decisions & Governance (Gate `G5`)

- [ ] **P5.1–P5.3 Governance & Compliance Hardening (`FR-018`–`FR-023`):**
  - [ ] Backend & Worker: Complete backup-restore re-erasure replay automation and end-to-end Clerk/OIDC JWT + MFA enforcement (`DEMO_AUTH_ENABLED=false` outside local dev).

---

## Phase 6 — Security Hardening, Performance, Accessibility & Pilot Readiness (Gates `G6`, `SG1`–`SG6`)

- [ ] **P6.1 Security & Isolation Verification (`SEC-001`–`SEC-020`):** Run automated negative tests for cross-tenant IDOR, role bypass, JWT tampering, env key mismatch, PII rejection, deep JSON DoS, replay/idempotency, rate limits, CSV injection, worker post-revocation execution, AI prompt injection, and audit tamper protection.
- [ ] **P6.2 Load & Freshness Benchmarks (`§21`):** Benchmark 50 events/s sustained (15 min) and 100 events/s burst (`p95 <= 1s`), plus dashboard/funnel queries on 500k-event fixture (`p95 <= 3s`).
- [ ] **P6.3 Accessibility & Responsive QA (`§20.7`):** Test keyboard-only navigation, screen-reader landmarks, chart table fallbacks, `prefers-reduced-motion`, and breakpoints at `1440px`, `1280px`, `1024px`, `768px`, `390px`, `360px`.
- [ ] **P6.4 Operational Runbooks & Disaster Drills (`§24`):** Author and drill all 8 runbooks (ingestion outage, key compromise, worker backlog, DB restore + erasure replay, deletion failure, bad schema rollback, experiment invalidation, PII/AI incident).
- [ ] **P6.5 Controlled Pilot & Discovery (`OD-011`):** Conduct 8–12 customer discovery interviews and execute 5–8 representative PM/analyst/engineer task usability tests before external pilot launch.
