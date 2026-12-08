import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  GitBranch,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { HeroAssuranceWorkbench } from "@/components/marketing/hero-assurance-workbench";
import { SdkContractPreview } from "@/components/marketing/sdk-contract-preview";

const FAILURE_MODES = [
  {
    failure: "Silent schema drift",
    engine: "HawkTrace DAG",
    typical: "Missing event properties drop funnel steps silently to 0% without flagging impacted KPIs.",
    control:
      "Validates incoming types against immutable contracts and flags downstream Metric Contracts & Experiments automatically.",
    href: "/platform/event-quality",
  },
  {
    failure: "Denominator drift",
    engine: "Metric Registry",
    typical: "Overview dashboards count all signups while feature pages count exposed users, creating conflicting KPIs.",
    control:
      "Pins owner, numerator, denominator, eligibility filters, window, and contract version across every view and CSV export.",
    href: "/platform/metric-registry",
  },
  {
    failure: "Immature cohort crash",
    engine: "HawkMature-Horizon",
    typical: "Users who signed up 2 days ago render as 0% Day-7 retention next to completed cohorts.",
    control:
      "Separates Mature, Provisional (24h grace), and Right-Censored cohorts mathematically and visually.",
    href: "/app/analytics/cohorts",
  },
  {
    failure: "Canceling SRM & dilution",
    engine: "SRM++ & HawkGate",
    typical: "Aggregate 50/50 split masks a 3-day SDK outage; unexposed users dilute Intention-to-Treat power.",
    control:
      "Runs Bonferroni-Holm stratified daily SRM checks, isolates assignment from exposure, and computes CACE diagnostics.",
    href: "/platform/experiment-integrity",
  },
  {
    failure: "AI numeric hallucinations",
    engine: "HawkVerify-AI",
    typical: "LLM assistants invent rounded conversion lifts or declare winners from underpowered experiments.",
    control:
      "Operates strictly read-only over verified aggregates, reconciles every figure to result IDs, and requires human sign-off.",
    href: "/decisions",
  },
  {
    failure: "Silent enum & bucket drift",
    engine: "HawkDrift-PSI",
    typical: "Schema-valid events silently shift category shares (e.g., model_tier or duration_bucket) without raising alerts.",
    control:
      "Computes Laplace-smoothed PSI and Jensen-Shannon divergence over discrete enums to flag semantic drift before KPIs skew.",
    href: "/app/events/quality",
  },
];

export default function LandingPage() {
  return (
    <MarketingShell>
      {/* Hero Band */}
      <section className="relative overflow-hidden bg-[#060F23] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_72%_15%,rgba(2,105,215,0.28),transparent_68%),radial-gradient(ellipse_45%_45%_at_18%_82%,rgba(71,64,217,0.22),transparent_65%)]"
        />
        <div aria-hidden="true" className="bg-telemetry-grid pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative mx-auto max-w-[1280px] px-5 py-14 md:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="min-w-0 lg:col-span-5">
              <h1 className="font-display text-[38px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-[46px] lg:text-[52px]">
                Measure What Matters. Trust What You Learn.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-[#CBD5E1]">
                MetricHawk is the deterministic assurance layer between event telemetry and product decisions. Validate
                typed schemas, lock metric denominators, block SRM-compromised experiments, and link every human
                verdict to immutable proof.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/app/intelligence"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0269D7] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#0269D7]/25 transition hover:bg-[#078CF2]"
                >
                  <span>Open All-in-One Studio</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  href="/app"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                >
                  <span>Workspace overview</span>
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-[#CBD5E1] transition hover:border-white/30 hover:text-white"
                >
                  <Code2 size={16} aria-hidden="true" />
                  <span>Docs</span>
                </Link>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">Ingestion</dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Strict schema contracts</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">Preflight</dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Stratified SRM++ gate</dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">Privacy</dt>
                  <dd className="mt-1 text-sm font-semibold text-white">Edge PII quarantine</dd>
                </div>
              </dl>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <HeroAssuranceWorkbench />
            </div>
          </div>
        </div>
      </section>

      {/* Failure Modes Comparison Matrix */}
      <section className="mx-auto max-w-[1280px] px-5 py-16 md:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <h2 className="font-display text-[28px] font-bold leading-tight tracking-[-0.025em] text-[#061125] sm:text-[34px]">
              Most analytics suites render confident charts over broken telemetry
            </h2>
            <p className="mt-3 text-base leading-7 text-[#475467]">
              Funnels and retention curves are commodities. MetricHawk governs the structural integrity layer that proves
              whether a number or experiment call can be trusted before you ship.
            </p>
          </div>
          <Link
            href="/platform"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-[#0753BE] hover:text-[#0269D7]"
          >
            Inspect full assurance pipeline <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475467]">
                <tr>
                  <th className="w-[24%] px-6 py-4">Failure mode</th>
                  <th className="w-[34%] px-6 py-4">Typical analytics tool</th>
                  <th className="w-[42%] px-6 py-4">MetricHawk assurance control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-sm">
                {FAILURE_MODES.map((row) => (
                  <tr key={row.failure} className="transition hover:bg-[#F9FAFB]">
                    <td className="px-6 py-5 align-top">
                      <span className="block font-semibold text-[#061125]">{row.failure}</span>
                      <span className="mt-1.5 inline-flex rounded-md border border-[#D0D5DD] bg-[#F7F9FC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0753BE]">
                        {row.engine}
                      </span>
                    </td>
                    <td className="px-6 py-5 align-top text-[13px] leading-6 text-[#475467]">
                      <div className="flex items-start gap-2">
                        <ShieldAlert size={15} className="mt-1 shrink-0 text-[#B42318]/75" aria-hidden="true" />
                        <span>{row.typical}</span>
                      </div>
                    </td>
                    <td className="px-6 py-5 align-top text-[13px] leading-6 text-[#101828]">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 size={15} className="mt-1 shrink-0 text-[#15803D]" aria-hidden="true" />
                        <div>
                          <span className="block">{row.control}</span>
                          <Link
                            href={row.href}
                            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE] hover:underline"
                          >
                            View module <ArrowRight size={12} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Seven Deterministic Engines - Balanced 2 + 3 + 2 Bento */}
      <section className="border-y border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-16 md:px-8 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-[28px] font-bold leading-tight tracking-[-0.025em] text-[#061125] sm:text-[34px]">
                Seven deterministic engines built for measurement integrity
              </h2>
              <p className="mt-3 text-base leading-7 text-[#475467]">
                Every engine executes reproducibly over inspectable schemas, contracts, and pinned SciPy/Statsmodels runs.
              </p>
            </div>
            <Link
              href="/platform"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0753BE] hover:text-[#0269D7]"
            >
              Explore platform architecture <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-6">
            {/* Engine 1 - Wide */}
            <Link
              href="/platform/event-quality"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3"
            >
              <div className="grid gap-5 sm:grid-cols-[1.2fr_0.95fr] sm:items-center">
                <div>
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkTrace
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-[#061125]">
                    Schema Drift &amp; Blast-Radius DAG
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">
                    Maps every property type mismatch, missing payload field, or PII block across Event → Metric
                    Contract → Funnel → Experiment before downstream stakeholders read corrupted metrics.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <svg viewBox="0 0 210 110" className="w-full h-auto" role="img" aria-label="HawkTrace impact graph diagram">
                    <path d="M 68 55 C 88 55, 88 26, 112 26" stroke="#D97706" strokeWidth="1.75" fill="none" />
                    <path d="M 68 55 C 88 55, 88 84, 112 84" stroke="#B42318" strokeWidth="1.75" fill="none" />
                    <rect x="6" y="38" width="62" height="34" rx="7" fill="#FFFFFF" stroke="#D97706" strokeWidth="1.4" />
                    <text x="37" y="54" textAnchor="middle" fill="#061125" fontSize="8.5" fontFamily="monospace" fontWeight="700">Event</text>
                    <text x="37" y="64" textAnchor="middle" fill="#B54708" fontSize="7.5" fontFamily="monospace">DRIFT v2</text>

                    <rect x="112" y="10" width="90" height="32" rx="7" fill="#FFFFFF" stroke="#E4E7EC" />
                    <text x="157" y="25" textAnchor="middle" fill="#061125" fontSize="8" fontFamily="monospace" fontWeight="600">activation_v2</text>
                    <text x="157" y="35" textAnchor="middle" fill="#B54708" fontSize="7" fontFamily="monospace">Provisional</text>

                    <rect x="112" y="68" width="90" height="32" rx="7" fill="#FEF3F2" stroke="#FCA5A5" />
                    <text x="157" y="83" textAnchor="middle" fill="#B42318" fontSize="8" fontFamily="monospace" fontWeight="600">exp_v3_gate</text>
                    <text x="157" y="93" textAnchor="middle" fill="#B42318" fontSize="7" fontFamily="monospace">Gate Hold</text>
                  </svg>
                </div>
              </div>

              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Inspect Event Quality Centre <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 2 - Wide */}
            <Link
              href="/platform/experiment-integrity"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3"
            >
              <div className="grid gap-5 sm:grid-cols-[1.2fr_0.95fr] sm:items-center">
                <div>
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkGuard-SRM++
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-[#061125]">
                    Stratified Temporal SRM &amp; Balance
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">
                    Exposes canceling assignment skew day-by-day and platform-by-platform via Bonferroni-Holm
                    corrected chi-square tests alongside pre-assignment covariate SMD checks.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-[#475467]">
                    <span>Daily SRM Window</span>
                    <span className="font-bold text-[#B42318]">p = 0.0004</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[
                      { d: "D1", ok: true },
                      { d: "D2", ok: true },
                      { d: "D3", ok: false },
                      { d: "D4", ok: false },
                      { d: "D5", ok: true },
                    ].map((item) => (
                      <div key={item.d} className="text-center">
                        <div
                          className={`h-11 rounded-md border ${
                            item.ok
                              ? "border-[#0269D7]/30 bg-[#EFF8FF]"
                              : "border-red-300 bg-[#FEF3F2]"
                          } flex items-center justify-center font-mono text-[10px] font-bold ${
                            item.ok ? "text-[#0753BE]" : "text-[#B42318]"
                          }`}
                        >
                          {item.ok ? "OK" : "SKEW"}
                        </div>
                        <span className="mt-1 block font-mono text-[9px] text-[#667085]">{item.d}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Inspect SRM++ Preflight <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 3 */}
            <Link
              href="/platform/experiment-integrity"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3 lg:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkGate-ITT
                  </span>
                  <span className="rounded bg-[#EFF8FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0753BE]">
                    CACE · 2.1x VIF
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-[#061125]">
                  Dilution &amp; CACE Diagnostics
                </h3>
                <p className="mt-2 text-xs leading-6 text-[#475467]">
                  Separates assignment from real feature exposure, computes Variance Inflation Factor (VIF), and surfaces
                  Complier Average Causal Effect alongside Intention-to-Treat.
                </p>
                <div className="mt-4 space-y-1.5 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <div className="flex justify-between font-mono text-[10px] text-[#475467]">
                    <span>Exposed compliers</span>
                    <span className="font-bold text-[#061125]">72.1%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                    <div className="h-full w-[72%] rounded-full bg-[#0269D7]" />
                  </div>
                </div>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Explore exposure diagnostics <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 4 */}
            <Link
              href="/platform/metric-registry"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3 lg:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkMature-Horizon
                  </span>
                  <span className="rounded bg-[#FFFAEB] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#B54708]">
                    24h Grace
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-[#061125]">
                  Right-Censoring Cohort Engine
                </h3>
                <p className="mt-2 text-xs leading-6 text-[#475467]">
                  Isolates Mature, Provisional, and Right-Censored signup cohorts so unfinished retention windows never
                  distort Day-7 or rolling horizon baselines.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-1.5 font-mono text-[10px]">
                  <div className="rounded border border-emerald-200 bg-[#ECFDF3] px-2 py-1.5 text-center font-semibold text-[#15803D]">
                    Mature
                  </div>
                  <div className="rounded border border-amber-200 bg-[#FFFAEB] px-2 py-1.5 text-center font-semibold text-[#B54708]">
                    Provisional
                  </div>
                  <div className="cohort-incomplete-hatch rounded border border-[#D0D5DD] px-2 py-1.5 text-center font-semibold text-[#344054]">
                    Censored
                  </div>
                </div>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Explore cohort engine <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 5 */}
            <Link
              href="/app/experiments/results"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-6 lg:col-span-2"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkVariance-CUPED
                  </span>
                  <span className="rounded bg-[#ECFDF3] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#15803D]">
                    Safety-Gated
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-[#061125]">
                  Pre-Exposure Variance Reduction
                </h3>
                <p className="mt-2 text-xs leading-6 text-[#475467]">
                  Applies optimal theta* covariate adjustment to tighten experiment CIs while failing closed whenever pre-assignment |SMD| exceeds 0.10.
                </p>
                <div className="mt-4 flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 font-mono text-[10px]">
                  <span className="text-[#475467]">Sample multiplier (r=0.68)</span>
                  <span className="font-bold text-[#0753BE]">1.86×</span>
                </div>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Open CUPED &amp; mSPRT diagnostics <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 6 - Wide */}
            <Link
              href="/app/events/quality"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3"
            >
              <div className="grid gap-5 sm:grid-cols-[1.2fr_0.95fr] sm:items-center">
                <div>
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#0753BE]">
                    HawkDrift-PSI
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-[#061125]">
                    Semantic Property Distribution Sentinel
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">
                    Tracks Laplace-smoothed Population Stability Index and Jensen-Shannon divergence across enum and
                    bucket properties to surface silent shifts inside schema-valid events.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3 text-[10px] font-mono">
                  <div className="flex items-center justify-between text-[#475467]">
                    <span>model_tier PSI</span>
                    <span className="font-bold text-[#B42318]">0.892 DRIFT</span>
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-12 text-[#667085]">Base</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4E7EC]">
                        <div className="h-full w-[72%] bg-[#94A3B8]" />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-12 text-[#061125]">Curr</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4E7EC]">
                        <div className="h-full w-[19%] bg-[#0269D7]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Inspect distribution drift <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>

            {/* Engine 7 - Wide */}
            <Link
              href="/decisions"
              className="surface-card-interactive flex flex-col justify-between p-6 md:col-span-3"
            >
              <div className="grid gap-5 sm:grid-cols-[1.2fr_0.95fr] sm:items-center">
                <div>
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#4740D9]">
                    HawkVerify-AI
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-[#061125]">
                    Deterministic Claim Reconciler
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">
                    Verifies every numeric token in executive narratives against exact analysis run IDs, blocks
                    unsupported winner language, and records human sign-off ledgers.
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3 font-mono text-[10px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#475467]">Reconciled run_9f41e</span>
                    <span className="font-bold text-[#15803D]">100% PASS</span>
                  </div>
                  <div className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[#392AA2]">
                    4/4 citations verified · Human verdict required
                  </div>
                </div>
              </div>

              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                Inspect decision ledger <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Developer SDK & Contract Preview */}
      <section className="mx-auto max-w-[1280px] px-5 py-16 md:px-8 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            <h2 className="font-display text-[28px] font-bold leading-tight tracking-[-0.025em] text-[#061125] sm:text-[34px]">
              Explicit instrumentation built for engineering teams
            </h2>
            <p className="mt-3 text-base leading-7 text-[#475467]">
              Replace fragile autocapture guesswork with strongly typed TypeScript tracking and versioned metric
              contracts stored alongside your releases.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-[#344054]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="mt-1 shrink-0 text-[#0753BE]" aria-hidden="true" />
                <span>Idempotent ingestion keyed by (environment_id, event_id) prevents double-counted retries.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="mt-1 shrink-0 text-[#0753BE]" aria-hidden="true" />
                <span>Automatic PII field quarantine rejects emails, form text, and tokens at edge validation.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 size={16} className="mt-1 shrink-0 text-[#0753BE]" aria-hidden="true" />
                <span>Row-level tenant isolation enforced in PostgreSQL across Development, Staging, and Production.</span>
              </li>
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/integrations"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#061125] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1E293B]"
              >
                Explore SDK &amp; architecture <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/app/intelligence"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#061125] transition hover:bg-[#F7F9FC]"
              >
                Try ML &amp; Web Audit Lab
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <SdkContractPreview />
          </div>
        </div>
      </section>

      {/* Security & Integration Architecture Boundary */}
      <section className="mx-auto max-w-[1280px] px-5 pb-16 md:px-8 lg:pb-20">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-7">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
                <Lock size={19} aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#061125]">Strict Privacy &amp; Security Boundary</h2>
                <p className="text-xs text-[#667085]">Telemetry assurance without host-document storage</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-[#475467]">
              Direct PII, private files, session replays, prompts, and passwords are blocked before persistence at both
              the TypeScript SDK and FastAPI ingestion edge.
            </p>

            <ul className="mt-5 space-y-2.5 text-xs text-[#344054]">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 size={15} className="shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>Environment-scoped write keys hashed with dedicated server pepper</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 size={15} className="shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>Workspace, product, and environment isolation verified via Postgres RLS</span>
              </li>
              <li className="flex items-center gap-2.5">
                <CheckCircle2 size={15} className="shrink-0 text-[#15803D]" aria-hidden="true" />
                <span>DPDP &amp; GDPR data-principal pseudonymized erasure and audit receipts</span>
              </li>
            </ul>

            <Link
              href="/security"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE] hover:underline"
            >
              Review Security &amp; Privacy Standard <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="surface-card p-7">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4740D9]">
                <GitBranch size={19} aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#061125]">
                  Transparent Scope &amp; Confirmed Stack
                </h2>
                <p className="text-xs text-[#667085]">Production-verified components without inflated claims</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-[#475467]">
              Production feature-flag rollouts, DOM autocapture, and session replay remain intentionally out of scope
              so measurement integrity stays sharp and auditable.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                <span className="font-mono font-bold text-[#061125]">@metrichawk/sdk</span>
                <p className="mt-1 text-[11px] text-[#667085]">Typed TS · Explicit opt-in</p>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                <span className="font-mono font-bold text-[#061125]">FastAPI + Neon</span>
                <p className="mt-1 text-[11px] text-[#667085]">Idempotent RLS ingestion</p>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                <span className="font-mono font-bold text-[#061125]">SciPy / Statsmodels</span>
                <p className="mt-1 text-[11px] text-[#667085]">Pinned fixed-horizon stats</p>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                <span className="font-mono font-bold text-[#061125]">Clerk / OIDC RBAC</span>
                <p className="mt-1 text-[11px] text-[#667085]">4-role workspace policy</p>
              </div>
            </div>

            <Link
              href="/integrations"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE] hover:underline"
            >
              Inspect integration matrix <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Bottom Conversion Banner */}
      <section className="mx-auto max-w-[1280px] px-5 pb-16 md:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-[#060F23] px-6 py-12 text-white shadow-xl md:px-12 md:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_90%_20%,rgba(2,105,215,0.35),transparent_70%)]"
          />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Ready to inspect the MetricHawk workspace?
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-[#CBD5E1] sm:text-base">
                Audit schema drift with HawkTrace, lock canonical metric contracts, verify SRM++ experiment preflight
                gates, and record evidence-backed decisions.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/app/intelligence"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0269D7] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#0269D7]/25 transition hover:bg-[#078CF2]"
              >
                <span>Open All-in-One Studio</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <span>Workspace overview</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
