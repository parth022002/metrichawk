# MetricHawk — Phase 0 Inputs & Operational Checklist Status

**Document Purpose:** Tracks Phase 0 product/infra/policy status. Phase 0 internal baselines are now approved and codified in [`ADR-002-target-host-and-contracts.md`](./ADR-002-target-host-and-contracts.md) and [`PHASE0_COMPLIANCE_AND_RETENTION.md`](./PHASE0_COMPLIANCE_AND_RETENTION.md); only external commercial-pilot operational items remain below.

---

## 1. Host Product & Phase 0 Decisions (Gate `G0` — **Complete**)

| ID | Decision / Item | Phase 0 Resolution | Reference | Status |
|---|---|---|---|---|
| **U-01** | **Target Application (`OD-001`)** | MetricHawk web workspace + controlled SaaS target | [`ADR-002`](./ADR-002-target-host-and-contracts.md) | `[x] Complete` |
| **U-02** | **Route & Event Map** | SDK + server HMAC capture at authoritative transitions | [`ADR-002`](./ADR-002-target-host-and-contracts.md) | `[x] Complete` |
| **U-03** | **Initial 12-Event Taxonomy (`OD-003`)** | Approved (`approved_phase0_baseline`) with named owners | `saas-baseline-contracts.v1.json` | `[x] Complete` |
| **U-04** | **Canonical Metric Contracts (`OD-002`)** | `activation_7d`, `signup_conversion`, `onboarding_funnel_conversion`, `d7_exact_retention` approved & seedable | `saas-baseline-contracts.v1.json` | `[x] Complete` |
| **U-05** | **Reconciliation Source (`OD-004`)** | PostgreSQL host action counts via `/api/v1/quality/reconcile` | [`ADR-002`](./ADR-002-target-host-and-contracts.md) | `[x] Complete` |
| **U-06** | **First Admin Sign-Up & Team Invites** | Clerk ready on `metrichawk.vercel.app`; create first admin user at `/sign-up` & assign org roles | Clerk Dashboard / UI | `[ ] Action Required` |

---

## 2. Infrastructure, Auth & Observability (**Active on Beta**)

| Item | Current State | Operational Follow-Up Before Commercial Pilot |
|---|---|---|
| **Clerk Auth & Organizations** | `MetricHawk` (`app_3N6QQLqixlmA9Bgh60EBVzVxfOl`), Organizations (`membership optional`), Authenticator App + Backup MFA enabled, FastAPI JWKS/OIDC live | Provision Clerk production instance once custom domain DNS is attached |
| **Vercel & Render + Sentry + OTLP** | Live on `https://metrichawk.vercel.app` and `https://metrichawk-api.onrender.com` with `sentry_enabled: true` & `otlp_configured: true` | Optionally add `SENTRY_AUTH_TOKEN` in Vercel for source maps |
| **Neon DB & Postgres RLS** | Schema `0001_initial` + Alembic `0002_rls_tenant_isolation` (`set_tenant_rls_context`) applied live on Neon | Provision dedicated Neon staging/prod branches & least-privilege roles when scaling beyond beta |

---

## 3. Privacy, Legal Baseline & Statistical Sign-Offs

- **Statistical Defaults (`S-01`–`S-02`):** `[x] Approved` (`alpha=0.05`, `power=0.80`, `SRM p<0.001`, `late_grace=24h`, `session_timeout=30m`, fixed-horizon, HMAC-SHA256 allocator).
- **Retention & Privacy Baseline (`L-01`–`L-09`):** `[x] Baseline Documented` (`90d` raw events, `180d+`/`365d` ICT & audit logs, 18+ adult-only, fail-closed consent, RPO <= 24h / RTO <= 8h) in [`PHASE0_COMPLIANCE_AND_RETENTION.md`](./PHASE0_COMPLIANCE_AND_RETENTION.md) — schedule formal **external legal counsel review** before onboarding paying external pilots.

---

## 4. Brand Assets (**Complete**)

PNG favicons (`16/32/48/512`), `favicon.ico`, `apple-touch-icon.png`, Brand Guidelines v1.0, brand tokens, and vector `.svg` masters (`metrichawk-mark.svg`, `metrichawk-logo.svg`, `metrichawk-logo-on-dark.svg`) are synchronized under `apps/web/public/brand/` and `docs/brand/`.
