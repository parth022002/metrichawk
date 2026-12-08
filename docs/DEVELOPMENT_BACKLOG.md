# Build Roadmap & Completion Ledger

## Phase 0 — confirm foundations (**Complete**)

- [x] Inspect current host repository and signup-to-first-value journey (`ADR-001`, `ADR-002`).
- [x] Confirm target SaaS host boundaries and PostgreSQL expected-action source (`ADR-002`).
- [x] Approve initial 12-event baseline taxonomy, property allow-lists and named owners (`saas-baseline-contracts.v1.json`).
- [x] Approve canonical `activation_7d` and core metric contracts (`seed_phase0_baseline`).
- [x] Freeze event envelope, error semantics, DB schema (`0001_initial` + `0002_rls_tenant_isolation`) and API contracts.
- [x] Document threat model, retention baseline (`PHASE0_COMPLIANCE_AND_RETENTION.md`), provider architecture, and Clerk MFA (`TOTP`/`backup_code`).

## Phase 1 — secure measurement foundation (**Complete**)

- [x] Production Clerk/OIDC integration, Organizations (`<OrganizationSwitcher />`), webhook handler, and `/api/v1/auth/bootstrap`.
- [x] Product/environment and ingestion-key lifecycle UI & API (create once, rotate, revoke).
- [x] Schema lifecycle: draft → in_review → approve → deprecate → retire.
- [x] SDK integration (`@metrichawk/sdk`), batch retry, HMAC server signing, and browser/server source separation.
- [x] Ingestion limits, Upstash shared rate limiting, idempotency, and event-quality issue persistence.
- [x] Event Quality Centre with component counts, reconciliation, 60-min verify-resolve, and remediation.

## Phase 2 — metric registry and product analytics (**Complete**)

- [x] Metric contract lifecycle, versioning, SQL provenance templates, and consumer dependency tracking.
- [x] Activation, funnel, retention, right-censored cohort (`HawkMature-Horizon`), and small-cell feature-adoption calculations.
- [x] Known-answer fixtures, DB-to-CSV export parity, and reproducibility metadata.
- [x] Query budgets, freshness, and maturity policy.

## Phase 3 — experimentation integrity (**Complete**)

- [x] Bounded deterministic HMAC-SHA256 assignment (`experiment_assignment_salt`).
- [x] Separate assignment, exposure, and outcome records (`detect_exposure_anomalies`).
- [x] Fixed-horizon frequentist method (`HawkGate-ITT` + Welch + CACE) pinned and simulation-tested.
- [x] A/A, known-effect, SRM, invalid exposure, covariate SMD balance, and late/mature cohort fixtures.
- [x] Preflight PASS / WARNING / BLOCKED with fail-closed interpretation.
- [x] Separate peer-reviewer approval gate (`/submit-review`, `/approve`), fixed-horizon worker evaluation (`experiments.evaluate_fixed_horizon`), results, and immutable evidence-linked decision record.

## Phase 4 — constrained AI, governance hardening, security & pilot readiness (**Complete — Human Pilot Field Work Remains**)

- [x] `HawkVerify-AI` adapter over stored aggregate result objects only (Groq / OpenRouter + deterministic).
- [x] Structured response, numeric reconciliation, and unsafe winner-language blocking tests.
- [x] Security negative suite (`SEC-001`–`SEC-020`), scoped deletion + post-restore re-erasure replay, benchmark harness, accessibility skip links/reduced-motion, Sentry + OTLP observability, and all 8 operational runbooks.
- [ ] External legal counsel sign-off, live tabletop disaster drill, and `P6.5` user interviews/usability validation ahead of commercial pilot.
