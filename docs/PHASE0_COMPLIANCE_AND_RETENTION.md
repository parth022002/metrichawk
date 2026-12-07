# Phase 0 — Privacy, Retention, Operational & Statistical Policy Baseline

- **Status:** Adopted as Phase 0 Working Policy Baseline *(pending external legal counsel formal review prior to external commercial pilot launch)*
- **Covers:** `OD-007`–`OD-012`, `SEC-OD-01`–`SEC-OD-16`, `P0.7`, `L-01`–`L-09`, `S-01`–`S-02`

## 1. Roles, Adult-Only Eligibility & Consent (`L-01`–`L-04`)

- **Legal Roles (`SEC-OD-01`):** MetricHawk acts as **Data Processor** for scoped host telemetry (`raw_events`, `event_quality_issues`, `analysis_runs`) and **Data Fiduciary / Controller** for workspace accounts, governance audit logs, and billing records.
- **Child / Minor Exclusion (`DPDP Sec 9`, `L-03`):** Connected host applications are restricted to adult accounts (**18+**) or must suppress all telemetry emission client/server-side for minor accounts before events leave the host.
- **Fail-Closed Consent (`OD-009`, `L-04`):** Valid states are `granted` (`consent.analytics === true`), `denied`, and `withdrawn`. Unset/`unknown` states block capture at SDK entry and fail closed at ingestion. Withdrawal queues a scoped `POST /api/v1/governance/erasure` job (`CONSENT_WITHDRAWN`).

## 2. Retention Schedule Baseline (`OD-008`, `L-05`–`L-06`)

| Data Class | Phase 0 Baseline Window | Operational Basis |
|---|---|---|
| `raw_events` | **90 days** | Bounded product/experiment analysis horizon; earlier purge via erasure queue |
| `rejected_events` / `event_quality_issues` | **90 days** (no raw PII stored) | Quality diagnostics & schema remediation only |
| `identity_links` | **90 days** (isolated scope) | Linked to raw telemetry lifecycle & subject erasure |
| `derived_metrics` / `analysis_runs` | **365 days** (aggregates + provenance) | Reproducible non-identifying metric & decision evidence |
| `exports` | **90 days** metadata (`CSV` formula-sanitized) | Governance export auditability |
| `audit_logs` & ICT/Security logs | **365 days** (`>= 180d` CERT-In ICT floor, DPDP Rule 6 parity) | Security forensics & immutable governance trail |

*(Confirm regional Neon/Render/Vercel/Sentry/Upstash data residency and Customer DPA addenda with qualified Indian/global legal counsel before onboarding external commercial pilots.)*

## 3. Payload Guardrails, RPO/RTO & AI Governance (`L-07`–`L-09`)

- **Ingestion Guardrails (`OD-007`):** Max **100 events/batch**, **256 KB** request body ceiling (`MAX_INGEST_BODY_BYTES=262144`), **16 KB** per-event ceiling (`MAX_EVENT_BYTES=16384`), and **120 req/min** per active ingestion key enforced via Upstash Redis (`429 + Retry-After`).
- **Recovery Targets (`SEC-OD-13`):** **RPO <= 24 hours** (Neon PITR backups), **RTO <= 8 hours**; incident escalation owned by workspace Owner / designated Incident Commander (`SEC-OD-15`).
- **AI Provider Terms (`OD-010`, `SEC-OD-12`):** Groq & OpenRouter APIs receive aggregate numeric/provenance summaries only (never raw events, user IDs, emails, or free-text prompts), reconciled fail-closed by `HawkVerify-AI` deterministic verifier, with `AI_TIMEOUT_SECONDS=12.0`.

## 4. Experimentation & Statistical Defaults (`S-01`–`S-02`)

- **Assignment Mode (`S-01`):** Deterministic HMAC-SHA256 allocator (`EXPERIMENT_ASSIGNMENT_SALT`) for internal/MVP experiments, keeping assignment, exposure, and outcome in distinct tables (`experiment_assignments`, `experiment_exposures`, `raw_events`).
- **Statistical Defaults (`S-02`):** Two-sided significance `alpha = 0.05`, default `power = 0.80` (`0.90` recommended for high-risk monetization/auth changes), `HawkGuard-SRM++` mismatch alert threshold `p < 0.001`, late-event grace window `24h`, session inactivity timeout `30 min`, and **fixed-horizon evaluation** (no premature peeking).
