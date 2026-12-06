"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  GitBranch,
  Lock,
  Sparkles,
} from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { StatusPill } from "@/components/ui/status-badge";

const STAGES = [
  {
    id: "quality",
    step: "1. Event Quality",
    title: "Catch schema drift & PII before charts lie",
    description:
      "Explicit TypeScript SDK + server ingestion validates every hit against immutable schemas, quarantines prohibited PII keys, and traces blast radius via HawkTrace.",
    badge: "HawkTrace DAG",
    summary: [
      { label: "signup_completed · v1", status: "VALID (3,715 hits)", tone: "success" as const },
      { label: "first_analysis_completed · v2", status: "32 missing model_tier", tone: "danger" as const },
      { label: "file_upload_started · v1", status: "4 PII keys quarantined", tone: "danger" as const },
    ],
    footer: "Impact propagated automatically: activation_7d marked Provisional; exp_results_layout Blocked.",
  },
  {
    id: "metrics",
    step: "2. Metric Contract",
    title: "One canonical denominator across every surface",
    description:
      "Every KPI declares owner, numerator, denominator, eligible population, window, timezone, and right-censoring maturity policy. Zero silent denominator drift.",
    badge: "HawkMature-Horizon",
    summary: [
      { label: "activation_7d · v3", status: "1,204 / 3,715 (32.4%)", tone: "info" as const },
      { label: "Mature cohort cutoff", status: ">= 7d + 24h late grace", tone: "success" as const },
      { label: "Immature cohorts (<8d)", status: "Excluded (not zero-filled)", tone: "warning" as const },
    ],
    footer: "Reused identically in Product Health, Cohort Explorer, Experiment Analysis & CSV exports.",
  },
  {
    id: "preflight",
    step: "3. Experiment Preflight",
    title: "Block invalid experiments before winner claims",
    description:
      "Assignment and exposure stay separate. HawkGuard-SRM++ detects canceling daily drift and HawkGate-ITT quantifies pre-exposure dilution and dual-variant contamination.",
    badge: "HawkGuard-SRM++",
    summary: [
      { label: "Aggregate SRM (50/50)", status: "p = 0.855 (Looks balanced)", tone: "neutral" as const },
      { label: "Temporal Stratum SRM (Nov 27)", status: "BLOCKED (Holm p = 0.0001)", tone: "danger" as const },
      { label: "Cross-variant exposure", status: "1.68% contamination (>0.5%)", tone: "danger" as const },
    ],
    footer: "Result interpretation is fail-closed. No winner badge is ever displayed on contaminated runs.",
  },
  {
    id: "decisions",
    step: "4. Decision Record",
    title: "Accountable human decisions bound to evidence",
    description:
      "Save ship / iterate / stop / continue / inconclusive decisions referencing the exact analysis run ID, metric versions, caveats, approver, and follow-up date.",
    badge: "HawkVerify-AI",
    summary: [
      { label: "Analysis run ref", status: "run_01JEXP_ONB_094 · v3", tone: "info" as const },
      { label: "Numeric reconciliation", status: "100% numbers matched", tone: "success" as const },
      { label: "Decision owner & follow-up", status: "Human-signed · Dec 19", tone: "success" as const },
    ],
    footer: "AI drafts plain-language briefs from aggregate results only and never triggers production rollouts.",
  },
];

const PROPRIETARY_ENGINES = [
  {
    name: "HawkTrace",
    role: "Schema-Drift & Blast-Radius DAG",
    detail:
      "Maps every schema mismatch, missing property, or late arrival across Event → Metric Contract → Funnel → Experiment to auto-downgrade compromised downstream views.",
    href: "/platform/event-quality",
  },
  {
    name: "HawkGate-ITT",
    role: "Dilution & CACE Causal Diagnostics",
    detail:
      "Computes pre-exposure dilution, dual-variant contamination, Variance Inflation Factor (1/r²), and Complier Average Causal Effect (CACE) alongside Intention-to-Treat.",
    href: "/platform/experiment-integrity",
  },
  {
    name: "HawkGuard-SRM++",
    role: "Stratified Temporal SRM & Balance",
    detail:
      "Catches canceling day-by-day assignment bugs via Bonferroni-Holm corrected strata chi-square plus pre-assignment covariate Standardized Mean Difference (SMD).",
    href: "/platform/experiment-integrity",
  },
  {
    name: "HawkMature-Horizon",
    role: "Right-Censoring Cohort Engine",
    detail:
      "Separates Mature, Provisional (24h late grace open), and Right-Censored cohorts in exact-day and rolling retention matrices so incomplete cohorts never show false 0%.",
    href: "/platform/metric-registry",
  },
  {
    name: "HawkVerify-AI",
    role: "Deterministic Claim Reconciler",
    detail:
      "Verifies every numeric claim in AI explanations against immutable stored AnalysisRun fields and blocks winner/causal language whenever preflight fails.",
    href: "/platform/experiment-integrity",
  },
];

export default function MarketingHomePage() {
  const [activeStage, setActiveStage] = useState(0);
  const current = STAGES[activeStage];

  return (
    <MarketingShell>
      {/* Hero */}
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8 md:py-20">
          <div className="grid items-start gap-10 lg:grid-cols-[1.08fr_1fr]">
            <div>
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-1 text-xs font-semibold text-[#061125]">
                <span>Product Intelligence Platform</span>
                <span className="text-[#98A2B3]">·</span>
                <span className="text-[#0753BE]">Product Analytics & Experiment Integrity</span>
              </div>

              <h1 className="mt-5 text-[36px] font-bold leading-[44px] tracking-tight text-[#061125] sm:text-[44px] sm:leading-[52px]">
                Measure What Matters. Trust What You Learn.
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-7 text-[#344054]">
                MetricHawk is the measurement-assurance and experiment-governance layer for product teams.
                Validate explicit event tracking, lock versioned metric contracts, block flawed experiments
                before interpretation, and record evidence-backed human decisions.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/app"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0269D7]"
                >
                  Open interactive workspace
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-5 py-3 text-sm font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                >
                  <Code2 size={16} aria-hidden="true" />
                  Developer docs & SDK
                </Link>
              </div>

              <div className="mt-8 grid gap-3 border-t border-[#E4E7EC] pt-6 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold text-[#061125]">Zero opaque scores</p>
                  <p className="mt-1 text-xs leading-5 text-[#667085]">
                    Inspect exact schema, duplicate, late, and denominator diagnostics.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#061125]">Fail-closed preflight</p>
                  <p className="mt-1 text-xs leading-5 text-[#667085]">
                    SRM, exposure leakage, or immature cohorts block premature winner calls.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#061125]">Privacy by design</p>
                  <p className="mt-1 text-xs leading-5 text-[#667085]">
                    No autocapture, no session replay, no raw documents or direct PII.
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive 4-stage Assurance Inspector */}
            <div className="surface-raised overflow-hidden border-[#D0D5DD]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] bg-[#060F23] px-4 py-3 text-white">
                <span className="text-xs font-semibold">Signature Assurance Workflow</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-[#E4E7EC]">
                  INTERACTIVE PREVIEW
                </span>
              </div>

              <div className="grid grid-cols-2 border-b border-[#E4E7EC] bg-[#F7F9FC] sm:grid-cols-4">
                {STAGES.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={`border-b-2 px-3 py-2.5 text-left text-[11px] font-semibold transition ${
                      activeStage === idx
                        ? "border-[#0269D7] bg-white text-[#0753BE]"
                        : "border-transparent text-[#667085] hover:text-[#101828]"
                    }`}
                  >
                    {st.step}
                  </button>
                ))}
              </div>

              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#061125]">{current.title}</h2>
                  <StatusPill label={current.badge} tone="violet" />
                </div>
                <p className="mt-2 text-xs leading-5 text-[#475467]">{current.description}</p>

                <div className="mt-4 space-y-2">
                  {current.summary.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2.5"
                    >
                      <span className="font-mono text-xs font-medium text-[#101828]">{row.label}</span>
                      <StatusPill label={row.status} tone={row.tone} />
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-blue-100 bg-[#EFF8FF] px-3.5 py-2.5 text-xs text-[#175CD3]">
                  <span>{current.footer}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why MetricHawk vs Generic Chart Dashboards */}
      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="max-w-3xl">
          <h2 className="text-[28px] font-bold leading-9 tracking-tight text-[#061125]">
            Most analytics tools show confident charts over broken instrumentation
          </h2>
          <p className="mt-2.5 text-sm leading-6 text-[#475467]">
            Funnels and retention curves are table stakes. MetricHawk focuses on the assurance layer that decides
            whether your team can actually trust what a dashboard or experiment reports.
          </p>
        </div>

        <div className="mt-8 overflow-x-auto surface-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-xs font-semibold uppercase tracking-wider text-[#667085]">
              <tr>
                <th className="px-5 py-3.5">Failure Mode</th>
                <th className="px-5 py-3.5">Typical Analytics Suite</th>
                <th className="px-5 py-3.5">MetricHawk Assurance Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-xs leading-5">
              <tr>
                <td className="px-5 py-4 font-semibold text-[#061125]">Silent schema drift</td>
                <td className="px-5 py-4 text-[#475467]">Missing property drops funnel steps quietly to 0% without alerting impacted KPIs.</td>
                <td className="px-5 py-4 text-[#101828]">
                  <strong>HawkTrace DAG</strong> catches missing/type-mismatched properties and flags downstream Metric Contracts & Experiments immediately.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-[#061125]">Denominator drift</td>
                <td className="px-5 py-4 text-[#475467]">Dashboards use all signups while feature pages use exposed users, causing conflicting numbers.</td>
                <td className="px-5 py-4 text-[#101828]">
                  <strong>Metric Contract Registry</strong> pins owner, numerator, denominator, eligibility, and version across every view and export.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-[#061125]">Immature cohort crash</td>
                <td className="px-5 py-4 text-[#475467]">Users who signed up 2 days ago appear as 0% Day-7 retention.</td>
                <td className="px-5 py-4 text-[#101828]">
                  <strong>HawkMature-Horizon</strong> separates Mature, Provisional (24h grace), and Right-Censored cohorts visually and mathematically.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-[#061125]">Canceling SRM & dilution</td>
                <td className="px-5 py-4 text-[#475467]">Overall 50/50 split hides a 3-day SDK bug; unexposed users dilute ITT power.</td>
                <td className="px-5 py-4 text-[#101828]">
                  <strong>HawkGuard-SRM++ & HawkGate-ITT</strong> run stratified daily SRM checks, separate assignment from exposure, and compute CACE diagnostics.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-4 font-semibold text-[#061125]">AI numeric hallucinations</td>
                <td className="px-5 py-4 text-[#475467]">Chat summaries invent rounded percentages or declare winners from underpowered runs.</td>
                <td className="px-5 py-4 text-[#101828]">
                  <strong>HawkVerify-AI</strong> operates read-only over aggregate runs, reconciles every number to result IDs, and requires human sign-off.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Proprietary Engines */}
      <section className="border-y border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="text-[28px] font-bold leading-9 tracking-tight text-[#061125]">
                Five deterministic engines built for measurement integrity
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#475467]">
                Every engine runs transparently over inspectable schemas, contracts, and statistical runs—try all five interactively inside the workspace.
              </p>
            </div>
            <Link href="/platform" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0753BE] hover:underline">
              Explore platform architecture <ArrowRight size={15} />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PROPRIETARY_ENGINES.map((engine) => (
              <Link
                key={engine.name}
                href={engine.href}
                className="surface-card flex flex-col justify-between p-5 transition hover:border-[#0269D7]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0753BE]">{engine.name}</span>
                    <Sparkles size={14} className="text-[#4740D9]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#061125]">{engine.role}</h3>
                  <p className="mt-2 text-xs leading-5 text-[#475467]">{engine.detail}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE]">
                  Read specification <ArrowRight size={13} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Security & Integration Boundary */}
      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#061125]">
              <Lock size={18} className="text-[#0753BE]" />
              Strict Privacy & Security Boundary
            </div>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              MetricHawk is a telemetry assurance layer, not a repository for private host documents. Direct PII,
              private files, form inputs, prompts, and passwords are blocked at SDK and API ingestion layers.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-[#344054]">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[#15803D]" /> Environment-scoped ingestion-only keys (hashed with server pepper)
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[#15803D]" /> Workspace/product/environment isolation enforced server-side
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-[#15803D]" /> India DPDP Act & CERT-In architectural alignment (legal review gated before pilot)
              </li>
            </ul>
            <Link href="/security" className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE] hover:underline">
              Review Security & Privacy Standard <ArrowRight size={13} />
            </Link>
          </div>

          <div className="surface-card p-6">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#061125]">
              <GitBranch size={18} className="text-[#4740D9]" />
              Transparent Scope & Confirmed Integrations
            </div>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              We publish exact MVP capabilities without inflating scope. Production feature-flag rollout, autocapture,
              and session replay remain deliberately out of scope.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="font-semibold text-[#061125]">@metrichawk/sdk</span>
                <p className="mt-0.5 text-[11px] text-[#667085]">Typed TS · Explicit opt-in</p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="font-semibold text-[#061125]">FastAPI + Neon Postgres</span>
                <p className="mt-0.5 text-[11px] text-[#667085]">Idempotent batch ingestion</p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="font-semibold text-[#061125]">SciPy / Statsmodels</span>
                <p className="mt-0.5 text-[11px] text-[#667085]">Pinned fixed-horizon stats</p>
              </div>
              <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="font-semibold text-[#061125]">Clerk / OIDC RBAC</span>
                <p className="mt-0.5 text-[11px] text-[#667085]">4-role workspace policy</p>
              </div>
            </div>
            <Link href="/integrations" className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE] hover:underline">
              Inspect integration matrix <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-[#E4E7EC] bg-[#060F23] text-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-6 px-5 py-12 md:flex-row md:items-center md:px-8">
          <div>
            <h2 className="text-2xl font-bold">Inspect the complete MetricHawk workspace</h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#98A2B3]">
              Test Event Quality diagnostics, Metric Contracts, Cohort right-censoring, SRM++ preflight blocking, and HawkVerify-AI decision briefs in the interactive workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0269D7] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#078CF2]"
            >
              Launch workspace <ArrowRight size={15} />
            </Link>
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-lg border border-[#253957] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#071F42]"
            >
              Read API & SDK docs
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
