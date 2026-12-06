# Product Boundary and MVP Principles

## Signature workflow

**Event Quality → Metric Contract → Experiment Preflight → Evidence-linked Decision**

## User roles

- **Owner:** workspace control, ownership transfer, destructive workspace actions.
- **Admin:** products, environments, keys, members, schemas and configuration.
- **Analyst:** quality, metric/experiment drafts, analysis and permitted decisions/exports.
- **Read-only:** view only; no edits, keys, raw event exports or destructive actions.

## Required product behaviour

- Persist workspace, product, environment, timezone and date/filter context across measurement pages.
- Show separate accepted/rejected/duplicate/late/unknown/missing-property statuses. Do not collapse them into one opaque “health score”.
- Keep metric definitions versioned and adjacent to every metric result.
- Keep assignment, exposure and outcome as separate records.
- Block winner language when quality, sample, SRM, exposure or other required preflight checks fail.
- Store a reproducible analysis run with exact metric version, plan version, filters, time range, method, counts and provenance.
- Human decision is authoritative; AI may explain a stored result but may not create or execute a decision.

## Host integration

MetricHawk is a standalone product intelligence platform that connects to any customer SaaS application via explicit SDK and HTTP ingestion keys after confirming the event taxonomy, server-side event sources, and privacy boundary.
