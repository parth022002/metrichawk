# ADR-001 — Modular MVP Architecture

- **Status:** Accepted as target baseline; provider/account configuration pending.
- **Decision:** Next.js web, FastAPI API, separate Python worker, Neon PostgreSQL, SQLAlchemy/Alembic, optional Upstash rate limiting.
- **Reason:** Keep ingestion independent of UI serverless request constraints, keep deterministic Python analytics server side, and avoid premature event-streaming infrastructure.
- **Consequences:** A small modular codebase with explicit boundaries; deployment and provider regions must be confirmed in Phase 0.
- **Not selected:** Kafka, ClickHouse, separate microservices and a second migration system before measured need.
