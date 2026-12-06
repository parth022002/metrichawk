# Shared Contracts

- `schemas/event-envelope.v1.schema.json` is the canonical transport envelope.
- `schemas/saas-baseline-contracts.v1.json` defines the Phase 0 proposed SaaS baseline event taxonomy and 4 starter metric contracts (`activation_7d`, `signup_conversion`, `onboarding_funnel_conversion`, `d7_exact_retention`) awaiting host sign-off (`OD-002` / `OD-003`).
- Event-specific `event_properties` schemas live in the backend `event_schemas` registry and are approved/versioned per environment.
- `metrichawk-brand-tokens.json` mirrors the approved brand token file (`docs/brand/brand-tokens.json` & `apps/web/app/brand-tokens.css`).

Keep API request/response types and SDK types in sync. Breaking event meaning or property changes require a new event schema version; never silently rewrite historical definitions.
