# Security, Privacy and Safety — Developer Checklist

## Non-negotiable controls

- Never trust `workspace_id`, `product_id` or `environment_id` supplied only by a client. Resolve ingestion scope from the stored ingestion-key record; resolve application scope from authenticated membership.
- Verify OIDC issuer, audience, signature, expiry and key rotation. Enforce membership and role on every resource access.
- Keep local demo auth disabled by default and impossible to enable in production.
- Keep API and worker database roles separate when deployed; use least privilege.
- Store only a keyed hash of ingestion secrets. Show raw key once, support revocation/rotation, and never log it.
- Use TLS, parameterised SQL, request DTOs, bounded batch sizes, rate limits and timeouts.
- No direct identifiers or private content in event properties. Prefer enums, booleans, buckets and version fields.
- Explicit SDK capture only; no automatic DOM/form capture, session replay or clipboard collection.
- Logs use request/job IDs and safe error codes; do not log raw payloads, tokens, secrets or unnecessary personal data.
- AI adapter receives stored aggregate result objects only. It must not run arbitrary SQL, calculate statistics from prompts, or autonomously ship a variant.

## Required security tests before pilot

- Cross-tenant object ID substitution for every object and role.
- Revoked membership during queued export/analysis/worker processing.
- Expired/revoked/wrong-environment ingestion key.
- Duplicate event replay and invalid schema/property event.
- Malicious property names and payload size/depth limits.
- Cache-key tenant separation and cache invalidation on role change/deletion.
- AI request referencing another tenant's result must fail before provider call.
- Deletion job must not recreate derived rows after completion.
- Secret scanning in source, git history, container and build logs.

## Local demo warning
`DEMO_AUTH_ENABLED=true` is a developer convenience. It must be `false` outside local development and the API will reject startup if demo auth is enabled in a non-development environment. The default local workspace/user IDs are not suitable for a shared or public environment.

## Open legal/operational decisions

Retention periods, legal basis/notice, processor agreements, regions, incident reporting, backup lifecycle and customer rights workflows require qualified legal/security review. The code deliberately does not invent those policies.
