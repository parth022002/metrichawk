"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

type StageKey = "quality" | "contract" | "preflight" | "decision";

const STAGES: Array<{
  key: StageKey;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { key: "quality", label: "Event Quality", shortLabel: "1. Quality", icon: Activity },
  { key: "contract", label: "Metric Contract", shortLabel: "2. Contract", icon: BookOpenCheck },
  { key: "preflight", label: "Preflight Gate", shortLabel: "3. Preflight", icon: FlaskConical },
  { key: "decision", label: "Decision Brief", shortLabel: "4. Decision", icon: ClipboardCheck },
];

const COHORT_BARS = [
  { label: "D-14", value: 46.2, state: "Mature" as const },
  { label: "D-10", value: 44.8, state: "Mature" as const },
  { label: "D-6", value: 45.9, state: "Mature" as const },
  { label: "D-3", value: 44.1, state: "Mature" as const },
  { label: "D-2", value: 38.4, state: "Provisional" as const },
  { label: "D-1", value: 19.0, state: "Censored" as const },
];

const DAILY_SPLIT = [
  { day: "D1", ctrl: 50.2, trt: 49.8, anomaly: false },
  { day: "D2", ctrl: 49.6, trt: 50.4, anomaly: false },
  { day: "D3", ctrl: 50.5, trt: 49.5, anomaly: false },
  { day: "D4", ctrl: 62.4, trt: 37.6, anomaly: true },
  { day: "D5", ctrl: 61.1, trt: 38.9, anomaly: true },
  { day: "D6", ctrl: 39.2, trt: 60.8, anomaly: true },
  { day: "D7", ctrl: 50.1, trt: 49.9, anomaly: false },
];

export function HeroAssuranceWorkbench() {
  const [activeStage, setActiveStage] = useState<StageKey>("quality");
  const [estimandView, setEstimandView] = useState<"itt" | "cace">("cace");

  return (
    <div className="surface-dark-console overflow-hidden text-white">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#050C1B] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]/80" />
          </div>
          <div className="h-3.5 w-px bg-white/15" aria-hidden="true" />
          <span className="font-mono text-[11px] text-[#CBD5E1]">
            acme-cloud <span className="text-[#64748B]">/</span> production <span className="text-[#64748B]">·</span> UTC
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#078CF2]/30 bg-[#078CF2]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#60A5FA]">
          <ShieldCheck size={11} aria-hidden="true" />
          Deterministic Assurance
        </span>
      </div>

      {/* Stage selector */}
      <div
        role="tablist"
        aria-label="MetricHawk assurance workflow stages"
        className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#071126] p-2 sm:grid-cols-4"
      >
        {STAGES.map((stage) => {
          const Icon = stage.icon;
          const active = activeStage === stage.key;
          return (
            <button
              key={stage.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveStage(stage.key)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[#0269D7] text-white shadow-sm shadow-[#0269D7]/40"
                  : "text-[#94A3B8] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={13} aria-hidden="true" />
              <span className="truncate">{stage.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Active stage body */}
      <div className="min-h-[340px] p-4 sm:p-5">
        {activeStage === "quality" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
                  HawkTrace Schema &amp; PII Guard
                </p>
                <h3 className="mt-0.5 text-base font-bold text-white">
                  Catch drift &amp; trace blast radius before dashboards lie
                </h3>
              </div>
              <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                1 Drift · 1 Quarantined
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block truncate font-mono text-xs font-semibold text-white">
                    signup_completed <span className="text-[#64748B]">· v1</span>
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">All required properties validated</span>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  VALID · 2,715
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/[0.08] px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block truncate font-mono text-xs font-semibold text-white">
                    first_analysis_completed <span className="text-amber-300">· v2</span>
                  </span>
                  <span className="text-[11px] text-amber-200/80">Missing property: model_tier (web SDK 1.4.2)</span>
                </div>
                <span className="shrink-0 rounded-full border border-amber-400/35 bg-amber-500/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                  23 DRIFT
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-red-400/30 bg-red-500/[0.08] px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block truncate font-mono text-xs font-semibold text-white">
                    file_upload_started <span className="text-red-300">· v1</span>
                  </span>
                  <span className="text-[11px] text-red-200/80">Blocked forbidden key email at ingestion edge</span>
                </div>
                <span className="shrink-0 rounded-full border border-red-400/35 bg-red-500/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-red-200">
                  4 QUARANTINED
                </span>
              </div>
            </div>

            {/* HawkTrace Blast-Radius SVG DAG */}
            <div className="rounded-xl border border-white/10 bg-[#050C1B] p-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-mono text-[#94A3B8]">
                <span>DOWNSTREAM BLAST RADIUS (HAWKTRACE DAG)</span>
                <span className="text-[#F59E0B]">2 downstream objects flagged</span>
              </div>
              <svg viewBox="0 0 560 76" className="w-full h-auto" role="img" aria-label="HawkTrace downstream impact graph">
                <path d="M 162 38 C 195 38, 195 20, 224 20" stroke="#F59E0B" strokeWidth="1.75" fill="none" strokeDasharray="4 3" />
                <path d="M 162 38 C 195 38, 195 56, 224 56" stroke="#EF4444" strokeWidth="1.75" fill="none" />
                <path d="M 382 20 L 414 38" stroke="#60A5FA" strokeWidth="1.5" fill="none" />
                <path d="M 382 56 L 414 38" stroke="#EF4444" strokeWidth="1.5" fill="none" />

                <rect x="6" y="18" width="156" height="40" rx="8" fill="#1E1B18" stroke="#F59E0B" strokeWidth="1.2" />
                <text x="16" y="34" fill="#FDE68A" fontSize="9.5" fontFamily="monospace" fontWeight="700">first_analysis_completed</text>
                <text x="16" y="49" fill="#CBD5E1" fontSize="8.5" fontFamily="sans-serif">23 schema mismatches</text>

                <rect x="224" y="4" width="158" height="31" rx="7" fill="#0B1934" stroke="#F59E0B" strokeOpacity="0.65" />
                <text x="234" y="23" fill="#E2E8F0" fontSize="9.5" fontFamily="monospace">activation_rate_v2</text>

                <rect x="224" y="41" width="158" height="31" rx="7" fill="#2A1115" stroke="#EF4444" strokeOpacity="0.7" />
                <text x="234" y="60" fill="#FCA5A5" fontSize="9.5" fontFamily="monospace">exp_onboarding_v3</text>

                <rect x="414" y="17" width="140" height="42" rx="8" fill="#0D2246" stroke="#38BDF8" strokeWidth="1.2" />
                <text x="424" y="34" fill="#7DD3FC" fontSize="9" fontFamily="monospace" fontWeight="700">PREFLIGHT HOLD</text>
                <text x="424" y="49" fill="#CBD5E1" fontSize="8.5" fontFamily="sans-serif">Fix required before winner</text>
              </svg>
            </div>
          </div>
        )}

        {activeStage === "contract" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
                  Metric Contract Registry + HawkMature-Horizon
                </p>
                <h3 className="mt-0.5 text-base font-bold text-white">
                  Pin denominators and isolate right-censored cohorts
                </h3>
              </div>
              <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                v2.1 · LOCKED
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">Numerator</span>
                <span className="mt-0.5 block truncate font-mono text-[11px] font-semibold text-white">
                  first_analysis_v2
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">Denominator</span>
                <span className="mt-0.5 block truncate font-mono text-[11px] font-semibold text-white">
                  eligible_signups
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[#94A3B8]">Horizon / Grace</span>
                <span className="mt-0.5 block truncate font-mono text-[11px] font-semibold text-white">
                  168h · 24h grace
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#050C1B] p-3.5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-[#CBD5E1]">7-DAY ACTIVATION MATURITY CURVE</span>
                <div className="flex items-center gap-3 text-[10px]">
                  <span className="inline-flex items-center gap-1 text-[#60A5FA]">
                    <span className="h-2 w-2 rounded-sm bg-[#0269D7]" /> Mature
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" /> Provisional
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                    <span className="h-2 w-2 rounded-sm border border-[#94A3B8] bg-[#334155]" /> Censored
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 480 120" className="w-full h-auto" role="img" aria-label="Cohort maturity bar chart separating mature, provisional, and right-censored cohorts">
                <defs>
                  <pattern id="censoredHatchHero" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                    <rect width="6" height="6" fill="#1E293B" />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#64748B" strokeWidth="2" />
                  </pattern>
                </defs>
                <line x1="20" y1="92" x2="465" y2="92" stroke="#334155" strokeWidth="1" />
                {COHORT_BARS.map((bar, idx) => {
                  const x = 36 + idx * 72;
                  const h = Math.max(12, Math.round((bar.value / 55) * 74));
                  const y = 92 - h;
                  const fill =
                    bar.state === "Mature"
                      ? "#0269D7"
                      : bar.state === "Provisional"
                        ? "#D97706"
                        : "url(#censoredHatchHero)";
                  const stroke =
                    bar.state === "Mature"
                      ? "#38BDF8"
                      : bar.state === "Provisional"
                        ? "#FBBF24"
                        : "#64748B";
                  return (
                    <g key={bar.label}>
                      <rect x={x} y={y} width="44" height={h} rx="5" fill={fill} stroke={stroke} strokeWidth="1" />
                      <text x={x + 22} y={y - 5} textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontFamily="monospace">
                        {bar.value}%
                      </text>
                      <text x={x + 22} y="108" textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontFamily="monospace">
                        {bar.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {activeStage === "preflight" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
                  HawkGuard-SRM++ &amp; HawkGate-ITT
                </p>
                <h3 className="mt-0.5 text-base font-bold text-white">
                  Onboarding Guided Flow v3 · Preflight Gate
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-red-400/35 bg-red-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-red-200">
                <ShieldAlert size={11} aria-hidden="true" />
                WINNER CALL BLOCKED
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-red-400/30 bg-red-500/[0.08] p-2.5">
                <span className="block text-[10px] text-red-200/80">Stratified SRM p</span>
                <span className="mt-0.5 block font-mono text-sm font-bold text-red-200 tabular-nums">0.0004</span>
              </div>
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.08] p-2.5">
                <span className="block text-[10px] text-amber-200/80">Exposure Share</span>
                <span className="mt-0.5 block font-mono text-sm font-bold text-amber-200 tabular-nums">72.1%</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <span className="block text-[10px] text-[#94A3B8]">Variance Inflation</span>
                <span className="mt-0.5 block font-mono text-sm font-bold text-white tabular-nums">2.1x VIF</span>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#050C1B] p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[#94A3B8]">
                  DAILY ASSIGNMENT SPLIT (50.0 / 50.0 AGGREGATE HIDES D4–D6 ANOMALY)
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {DAILY_SPLIT.map((d) => (
                  <div key={d.day} className="space-y-1 text-center">
                    <div
                      className={`h-14 w-full overflow-hidden rounded-md border ${
                        d.anomaly ? "border-red-400/70" : "border-white/10"
                      } flex flex-col`}
                    >
                      <div style={{ height: `${d.ctrl}%` }} className="bg-[#1E3A8A]" />
                      <div style={{ height: `${d.trt}%` }} className={d.anomaly ? "bg-[#EF4444]" : "bg-[#078CF2]"} />
                    </div>
                    <span className={`block font-mono text-[10px] ${d.anomaly ? "font-bold text-red-300" : "text-[#94A3B8]"}`}>
                      {d.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="text-xs">
                <span className="text-[#94A3B8]">Estimated Lift ({estimandView.toUpperCase()}): </span>
                <span className="font-mono font-bold text-[#60A5FA]">
                  {estimandView === "itt" ? "+0.6 pp (Diluted across 27.9% unexposed)" : "+1.4 pp (Complier CACE)"}
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-white/15 bg-[#050C1B] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEstimandView("itt")}
                  className={`rounded-md px-2 py-0.5 font-mono font-semibold ${
                    estimandView === "itt" ? "bg-[#0269D7] text-white" : "text-[#94A3B8]"
                  }`}
                >
                  ITT
                </button>
                <button
                  type="button"
                  onClick={() => setEstimandView("cace")}
                  className={`rounded-md px-2 py-0.5 font-mono font-semibold ${
                    estimandView === "cace" ? "bg-[#0269D7] text-white" : "text-[#94A3B8]"
                  }`}
                >
                  CACE
                </button>
              </div>
            </div>
          </div>
        )}

        {activeStage === "decision" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#60A5FA]">
                  HawkVerify-AI Reconciled Decision Record
                </p>
                <h3 className="mt-0.5 text-base font-bold text-white">
                  Read-only AI synthesis grounded to exact run IDs
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                <CheckCircle2 size={11} aria-hidden="true" />
                4/4 Claims Verified
              </span>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#050C1B] p-4 text-xs leading-6 text-[#E2E8F0]">
              <p>
                Guided Onboarding Flow v3 showed{" "}
                <span className="rounded bg-[#0269D7]/30 px-1.5 py-0.5 font-mono text-[11px] text-[#7DD3FC]">
                  +1.4 pp CACE [run_9f41e#cace]
                </span>{" "}
                among exposed compliers (72.1% exposure coverage), while overall ITT registered{" "}
                <span className="rounded bg-[#0269D7]/30 px-1.5 py-0.5 font-mono text-[11px] text-[#7DD3FC]">
                  +0.6 pp [run_9f41e#itt]
                </span>
                . Stratified temporal SRM detected allocation skew on Days 4–6 (
                <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[11px] text-red-200">
                  p = 0.0004 [srm_pp#d4]
                </span>
                ), automatically suppressing causal winner promotion.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={16} className="text-amber-300" aria-hidden="true" />
                <div>
                  <span className="block text-xs font-bold text-white">Human Verdict: ITERATE</span>
                  <span className="block text-[11px] text-[#94A3B8]">
                    Signed off by Product Lead · Linked to run_9f41e · Schema v2
                  </span>
                </div>
              </div>
              <Link
                href="/app/decisions"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#60A5FA] hover:text-white"
              >
                Inspect ledger <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Bottom status footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#050C1B] px-4 py-2.5 text-[11px] text-[#94A3B8]">
        <span>Simulated telemetry stream · Zero PII stored</span>
        <Link href="/app" className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:text-white">
          Open full interactive workspace <ArrowRight size={12} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
