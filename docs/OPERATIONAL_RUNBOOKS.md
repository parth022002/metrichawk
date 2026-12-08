# MetricHawk — Operational & Disaster Recovery Runbooks (`P6.4`)

All 8 required operational and incident response runbooks for staging & production operations (`§24`).

---

## Runbook 1 — Ingestion Outage or Elevated 5xx Rate
- **Signals:** `GET /health/ready` returns `503`, Render health check fails, or Sentry reports spikes on `POST /api/v1/ingest/events`.
- **Actions:**
  1. Check `/health/ready` and Neon PostgreSQL dashboard connectivity.
  2. Verify Upstash Redis latency (Upstash rate limiter is fail-safe and should not block ingest unless credentials expired).
  3. Confirm `@metrichawk/sdk` retry queue (`maxRetries: 8`, `maxRetryDurationMs: 15m`) preserves `event_id` idempotency while API recovers.
  4. Roll back bad deployment via Render **Manual Deploy -> Rollback** if caused by a recent release.

## Runbook 2 — Compromised Ingestion Key
- **Signals:** Unexpected traffic burst, anomalous `UNKNOWN_OR_UNAPPROVED_SCHEMA` errors, or reported secret exposure.
- **Actions:**
  1. Immediately rotate or revoke via `/app/keys` or `POST /api/v1/ingestion-keys/{key_id}/rotate` (Owner/Admin + MFA).
  2. Confirm old key fails immediately with `401 INVALID_INGESTION_KEY`.
  3. Update host env `NEXT_PUBLIC_METRICHAWK_WRITE_KEY` / server write key and redeploy host.
  4. Audit `AuditLog` (`ingestion_key.rotated`, `ingestion_key.revoked`) and purge any bad test events if needed.

## Runbook 3 — Worker Backlog or Dead-Letter Queue (`dead_letter`) Spikes
- **Signals:** `jobs` rows stuck in `pending`/`retry` or rising `dead_letter` count.
- **Actions:**
  1. Inspect Sentry logs filtered by `metrichawk.worker` (`last_error_code`, `job_id`).
  2. Verify `EMBEDDED_WORKER_ENABLED=true` on Render API or scale up standalone worker (`python -m metrichawk.worker.main`).
  3. Requeue fixed jobs cleanly (`UPDATE jobs SET status='pending', attempts=0 WHERE id = ...`).

## Runbook 4 — Database Restore + Re-Erasure Replay
- **Signals:** Neon PITR branch restore executed (`RPO <= 24h`, `RTO <= 8h`).
- **Actions:**
  1. Point staging/prod DB connection string to restored Neon PITR branch and verify `alembic upgrade head`.
  2. Before exposing restored data to users/analysts, call `POST /api/v1/governance/re-erasure-replay` (`Owner/Admin` + MFA).
  3. Verify `privacy.re_erasure_replayed` completes in `AuditLog` and all previously erased `subject_key` records are purged across `raw_events`, `experiment_assignments`, and `experiment_exposures`.

## Runbook 5 — Erasure Job Failure Recovery
- **Signals:** `governance.execute_erasure` job transitions to `dead_letter`.
- **Actions:**
  1. Verify `subject_key` and workspace/product/environment scope in job payload.
  2. Fix data/connectivity blocker, reset `status='pending'`, and verify `privacy.erasure_completed` in `AuditLog`.

## Runbook 6 — Bad Event Schema Rollback
- **Signals:** Valid host telemetry suddenly rejected (`MISSING_REQUIRED_PROPERTY` or breaking schema diff detected in `GET /api/v1/instrumentation/schemas/{id}/diff`).
- **Actions:**
  1. Deprecate faulty version (`POST /api/v1/instrumentation/schemas/{id}/deprecate`) or promote corrected schema version.
  2. Check Event Quality Centre (`GET /api/v1/quality/events`) and run `POST /api/v1/quality/reconcile` + 60-minute clean verify-resolve.

## Runbook 7 — Experiment Invalidation / SRM & Covariate Drift
- **Signals:** Preflight returns `BLOCKED` or `WARNING` on `hawkguard_srm_plus`, `exposure_integrity`, or `covariate_balance` (`SMD > 0.10`).
- **Actions:**
  1. Stop impacted experiment (`POST /api/v1/experiments/{id}/stop`) before further traffic exposure.
  2. Diagnose daily stratum breakdown (`strata` with Holm-adjusted `p < 0.01`) and check SDK assignment timing vs exposure firing.
  3. Record an `inconclusive` or `stop` decision linked to the stored evidence run.

## Runbook 8 — PII Exposure or AI Explanation Policy Incident
- **Signals:** `PRIVACY_POLICY_QUARANTINED` alert or `HawkVerify-AI` flags prohibited causal claims / unmatched numbers.
- **Actions:**
  1. Confirm PII value scanner blocked raw value storage (`safe_details` records only key path/rule, never value).
  2. Purge any impacted test subject via `POST /api/v1/governance/erasure`.
  3. Rotate compromised client code emitting forbidden keys, notify workspace Owner & Incident Commander within CERT-In 6-hour / DPDP escalation window, and document in governance audit log.
