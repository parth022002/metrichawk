# Initial API Contract (starter)

Base path: `/api/v1`.

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/health/live` | Process liveness | Public |
| GET | `/health/ready` | DB readiness | Public |
| GET | `/health/observability` | Secret-free Sentry & OTLP telemetry status | Public |
| POST | `/auth/bootstrap` | Provision & bind workspace/membership from Clerk JWT | Clerk JWT / Demo |
| GET | `/auth/me` | Current verified user claims & workspace memberships | Clerk JWT / Demo |
| POST | `/ingest/events` | Scoped event ingestion (optional HMAC signature) | Environment ingestion key |
| GET | `/overview` | Workspace/product component event summary | OIDC or local demo session |
| GET | `/quality/events` | Recent event quality issues | OIDC or local demo session |
| POST | `/quality/reconcile` | Independent host expected-action coverage check | Owner/Admin/Analyst |
| POST | `/ingestion-keys/{id}/rotate` | Revoke key & issue scoped replacement | Owner/Admin |
| POST | `/experiments/{id}/submit-review` | Submit experiment draft for peer review | Owner/Admin/Analyst |
| POST | `/experiments/{id}/approve` | Separate reviewer approval (`draft` -> `active`) | Separate Owner/Admin |
| POST | `/experiments/{id}/covariate-check` | Pre-assignment covariate SMD balance check | OIDC or local demo session |
| POST | `/experiments/{id}/analyze` | Fail-closed preflight + ITT/CACE statistical run | Owner/Admin/Analyst |
| POST | `/experiments/{id}/schedule-evaluation` | Queue fixed-horizon worker evaluation job | Owner/Admin/Analyst |
| POST | `/governance/erasure` | Queue scoped DPDP/consent erasure job | Owner/Admin (+ MFA if enabled) |
| POST | `/governance/re-erasure-replay` | Replay historical erasures post DB restore | Owner/Admin (+ MFA if enabled) |
| POST | `/governance/observability/verify` | Emit & audit clean Sentry verification event | Owner/Admin (+ MFA if enabled) |
| GET | `/metrics/contracts` | List metric contracts | OIDC or local demo session |
| POST | `/metrics/contracts` | Create a metric contract draft | OIDC or local demo session |
| POST | `/metrics/contracts/{id}/approve` | Owner/Admin approves a metric contract | OIDC or local demo session |
| GET | `/products` | List workspace products | OIDC or local demo session |
| POST | `/products` | Create a workspace product | Owner/Admin |
| GET | `/products/{id}/environments` | List product environments | OIDC or local demo session |
| POST | `/products/{id}/environments` | Create a product environment | Owner/Admin |
| GET | `/instrumentation/schemas` | List workspace-scoped event schemas | OIDC or local demo session |
| POST | `/instrumentation/schemas` | Create an event schema draft | Owner/Admin/Analyst |
| POST | `/instrumentation/schemas/{id}/approve` | Approve and freeze an event schema version | Owner/Admin |
| GET | `/ingestion-keys` | List key metadata (never secrets) | Owner/Admin |
| POST | `/ingestion-keys` | Create environment-scoped key (shown once) | Owner/Admin |
| POST | `/ingestion-keys/{id}/revoke` | Revoke a key | Owner/Admin |
| GET | `/experiments` | List experiment plans | OIDC or local demo session |
| POST | `/experiments` | Create an experiment plan draft | OIDC or local demo session |
| POST | `/experiments/{id}/preflight` | Evaluate available preflight evidence | OIDC or local demo session |

## Ingestion envelope

```json
{
  "event_id": "uuid-or-stable-id",
  "event_name": "sign_up_completed",
  "event_version": 1,
  "occurred_at": "2026-11-15T10:00:00Z",
  "anonymous_id": "anon_pseudonymous_123",
  "user_id": "usr_pseudonymous_123",
  "session_id": "ses_pseudonymous_123",
  "event_properties": {"method": "email"},
  "context": {"sdk_version": "0.1.0", "platform": "web"},
  "consent": {"analytics": true}
}
```

`product_id`, `environment_id` and `workspace_id` are not client fields; the API resolves them from the ingestion key. `received_at` is server generated. Event properties must not contain direct identifiers or raw private content.

## Per-event result status

- `accepted`: approved schema validated and stored.
- `duplicate`: same environment/event ID already accepted; do not count again.
- `rejected`: invalid envelope or schema; stable code included.

The UI must distinguish unknown, late, duplicate, rejected and missing-property states. The current API is deliberately an initial slice; full batch endpoint inventory and stable error catalogue must be completed before SDK distribution.
