# Suggested Build Order

## Phase 0 — confirm foundations

- [ ] Inspect current host repository and signup-to-first-value journey.
- [ ] Confirm first target SaaS host application and event source points.
- [ ] Approve initial 8–15 event taxonomy, property allow-lists and owner.
- [ ] Define activation after validating actual user value and data availability.
- [ ] Freeze event envelope, error semantics, DB schema and API contracts.
- [ ] Complete threat model, retention decisions, provider/region review and deployment ADRs.

## Phase 1 — secure measurement foundation

- [ ] Production Clerk/OIDC integration and workspace membership UI.
- [ ] Product/environment and ingestion-key lifecycle UI (create once, rotate, revoke).
- [ ] Schema lifecycle: draft → review → approve → deprecate → retire.
- [ ] SDK integration, batch retry and browser/server source separation.
- [ ] Ingestion limits, shared rate limiting, idempotency and event-quality issue persistence.
- [ ] Event Quality Centre with issue detail, denominator, time range and remediation.

## Phase 2 — metric registry and product analytics

- [ ] Metric contract lifecycle and canonical SQL/Python definitions.
- [ ] Activation, funnel, retention, cohort and feature-adoption calculations.
- [ ] Known-answer fixtures and reproducibility metadata.
- [ ] Query budgets, freshness and maturity policy.

## Phase 3 — experimentation integrity

- [ ] Provider adapter or bounded internal/demo assignment integration.
- [ ] Separate assignment, exposure and outcome records.
- [ ] Fixed-horizon frequentist method pinned and simulation-tested.
- [ ] A/A, known-effect, SRM, invalid exposure and late/mature cohort fixtures.
- [ ] Preflight PASS / WARNING / BLOCKED with fail-closed interpretation.
- [ ] Results and immutable evidence-linked decision record.

## Phase 4 — constrained AI and pilot readiness

- [ ] AI adapter over validated result objects only.
- [ ] Structured response, numeric reconciliation and abstention tests.
- [ ] Security, privacy, deletion, backup/restore and incident drills.
- [ ] User interviews/usability validation and controlled adult pilot.
