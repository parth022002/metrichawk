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

## Phase 0 — Discovery, Host Audit, Contracts & Decisions (Gate `G0` / `SG0`)

- [ ] **P0.2 Target Host Product Gate (`OD-001`, `ADR-002`):** Confirm the first target SaaS application's signup → onboarding → core-value → billing journey, server-side event emission points, and privacy boundary.
- [ ] **P0.3 Initial Event Taxonomy Sign-Off (`OD-003`):** Approve 8–15 core SaaS events, property enums/buckets, PII classification, and named event owner per event.
- [ ] **P0.4 Canonical Activation & Initial 4 Metric Contracts (`OD-002`):** Approve `activation_7d`, `signup_conversion`, `onboarding_funnel_conversion`, and `d7_exact_retention` with exact numerator, denominator, eligible population, exclusions, window, UTC/display timezone, and maturity policy.
- [ ] **P0.5 Coverage Reconciliation Source (`OD-004`):** Define independent host-side expected-action counter or QA benchmark so Event Quality Centre never invents coverage denominators.
- [ ] **P0.6 Remaining Infrastructure & Auth Setup (`OD-005`, `OD-006`):** Provision staging/prod Neon branches, Clerk/OIDC tenant with MFA for Owner/Admin, Render API + Worker services, connect `parth022002/metrichawk` on Vercel (`*.vercel.app`, no custom domain), Sentry, and OTel collector. *(Local Neon dev DB, Upstash Redis, Groq/OpenRouter keys, `apps/web/vercel.json`, and `*.vercel.app` CORS support are already configured.)*
- [ ] **P0.7 Privacy, Legal & Policy Decisions (`OD-007`–`OD-012`, `SEC-OD-01`–`SEC-OD-16`):** Complete India DPDP Act/Rules & CERT-In legal review, confirm adult-only / minor-exclusion gate, finalize consent fail-closed contract (`unknown/granted/denied/withdrawn`), approve retention schedule, set payload/rate limits, establish RPO ≤ 24h / RTO ≤ 8h, and assign Incident Commander.
- [ ] **P0.8 Optional Brand Enhancements:** Optionally supply master `.svg` vector logos, reversed white-on-dark wordmark (`metrichawk-logo-on-dark.svg/png`) for dark-mode headers, and self-hosted `.woff2` Inter & JetBrains Mono fonts. *(Brand Guidelines v1.0, transparent logo, 512px favicon, multi-size `favicon.ico`, and 180×180 `apple-touch-icon.png` are already installed.)*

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
