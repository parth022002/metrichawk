# Target Architecture (MVP)

```mermaid
flowchart LR
  Host[Host application] --> SDK[Typed TypeScript SDK]
  SDK -->|TLS + environment ingestion key| API[FastAPI ingestion API]
  Browser[Next.js web workspace] -->|OIDC JWT + RBAC| API
  API --> DB[(Neon PostgreSQL)]
  API --> Jobs[(DB-backed jobs)]
  Jobs --> Worker[Python background worker]
  Worker --> DB
  DB --> Analytics[Deterministic analytics / metrics]
  Analytics --> API
  API -->|Validated aggregate result only| AI[AI explanation adapter]
  API --> Obs[OpenTelemetry / Sentry]
  Worker --> Obs
```

## Deployment target

- Next.js web app: Vercel.
- FastAPI ingestion/query API: persistent service (Render target).
- Python worker: separate persistent background worker (Render target).
- PostgreSQL: Neon; pooled URL for runtime, direct URL for migrations/administration where appropriate.
- Auth: Clerk or OIDC-compatible provider; MetricHawk owns workspace roles.
- Rate limiting: Upstash Redis when shared limits are required; enable before public SDK distribution.
- Migrations: Alembic is the only schema migration owner.

## Trust boundaries

1. Host → SDK: explicit event/property allow-list and host consent state.
2. SDK → ingestion API: untrusted client payload, scoped key, schema validation, limits and idempotency.
3. API → DB: server-derived tenant/product/environment scope.
4. DB → worker: immutable scoped job; re-check scope at execution.
5. DB → web UI: authorised aggregates and quality states; no raw event export by default.
6. API → AI provider: structured aggregate results only; no raw events/direct identifiers.

This is a target design, not proof of deployment or vendor configuration.
