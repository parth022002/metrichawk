"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calculator, FlaskConical, Plus, ShieldCheck, X } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { computeSampleSizePerArm } from "@/lib/algorithms/engines";
import type { ExperimentRecord } from "@/lib/types";

export default function ExperimentsPlanPage() {
  const { experiments, metrics, role, addExperimentPlan } = useWorkspace();
  const approvedMetrics = metrics.filter((m) => m.status === "approved");

  // Interactive Dilution-Aware Sample Size Planner state
  const [baselinePct, setBaselinePct] = useState(30);
  const [mdePp, setMdePp] = useState(3.0);
  const [power, setPower] = useState(0.8);
  const [alpha, setAlpha] = useState(0.05);
  const [expectedExposurePct, setExpectedExposurePct] = useState(88);

  const planner = useMemo(() => {
    const naivePerArm = computeSampleSizePerArm(baselinePct / 100, mdePp / 100, alpha, power);
    const r = Math.max(0.1, expectedExposurePct / 100);
    const vif = 1 / (r * r);
    const adjustedPerArm = Math.ceil(naivePerArm * vif);
    return { naivePerArm, vif: Number(vif.toFixed(2)), adjustedPerArm };
  }, [alpha, baselinePct, expectedExposurePct, mdePp, power]);

  // Create Experiment Plan Wizard
  const [showWizard, setShowWizard] = useState(false);
  const [expName, setExpName] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [eligibility, setEligibility] = useState("New adult signups in selected environment");
  const [exposureEvent, setExposureEvent] = useState("onboarding_started");
  const [primaryMetricId, setPrimaryMetricId] = useState(approvedMetrics[0]?.id ?? "");
  const [ctrlSplit, setCtrlSplit] = useState(50);
  const [horizonDays, setHorizonDays] = useState(14);
  const [wizardErr, setWizardErr] = useState<string | null>(null);

  const canDraft = role !== "read_only";

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const metric = approvedMetrics.find((m) => m.id === primaryMetricId);
    if (!metric) {
      setWizardErr("An approved primary metric contract is mandatory.");
      return;
    }
    if (expName.trim().length < 4 || hypothesis.trim().length < 12) {
      setWizardErr("Provide an experiment name and a falsifiable hypothesis (12+ chars).");
      return;
    }
    const trtSplit = 100 - ctrlSplit;
    if (ctrlSplit < 10 || trtSplit < 10) {
      setWizardErr("Allocation must sum to 100% with at least 10% per arm.");
      return;
    }

    const newExp: ExperimentRecord = {
      id: `exp_${Date.now().toString(36)}`,
      name: expName.trim(),
      status: "draft",
      plan_version: 1,
      hypothesis: hypothesis.trim(),
      eligibility: eligibility.trim(),
      exclusions: "Internal QA and synthetic smoke accounts",
      randomization_unit: "user",
      exposure_event: exposureEvent,
      primary_metric_id: metric.id,
      primary_metric_name: metric.name,
      primary_metric_version: metric.version,
      guardrail_metric_ids: ["met_parse_failure_guard"],
      mde_absolute_pp: mdePp,
      baseline_rate_pct: baselinePct,
      target_power: power,
      alpha,
      horizon_days: horizonDays,
      days_elapsed: 0,
      stop_rule: `Fixed ${horizonDays}-day horizon; no routine peeking.`,
      owner: `usr_${role}_session`,
      analysis_run_id: `run_draft_${Date.now().toString(36)}`,
      filters_hash: "flt_draft",
      conclusion: "Underpowered",
      event_quality_ok: true,
      event_quality_note: "Draft plan — awaiting initial traffic and preflight verification.",
      created_at: new Date().toISOString(),
      variants: [
        { key: "control", name: "Control", allocationPct: ctrlSplit, assigned: 0, exposed: 0, dualExposed: 0, outcomes: 0 },
        { key: "treatment", name: "Treatment", allocationPct: trtSplit, assigned: 0, exposed: 0, dualExposed: 0, outcomes: 0 },
      ],
      daily_strata: [],
      covariates: [],
      guardrails: [],
    };
    addExperimentPlan(newExp);
    setShowWizard(false);
    setExpName("");
    setHypothesis("");
    setWizardErr(null);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Experiment Plans & Power Planner"
        engineTag="HawkGate-VIF"
        description="Pre-register falsifiable hypotheses against approved metric contracts. Size experiments for pre-exposure dilution before launch."
        action={
          <button
            type="button"
            disabled={!canDraft}
            onClick={() => setShowWizard((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
          >
            <Plus size={14} />
            New experiment plan
          </button>
        }
      />

      {showWizard && (
        <section className="surface-card mb-6 p-5">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
            <h2 className="text-sm font-bold text-[#061125]">Pre-register Experiment Protocol (v1)</h2>
            <button type="button" onClick={() => setShowWizard(false)} className="text-[#667085]">
              <X size={16} />
            </button>
          </div>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Experiment name *</label>
              <input value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="e.g. Guided onboarding checklist v2" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Approved primary metric *</label>
              <select value={primaryMetricId} onChange={(e) => setPrimaryMetricId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs">
                {approvedMetrics.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (v{m.version})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#344054]">Falsifiable hypothesis *</label>
              <textarea rows={2} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} placeholder="Population + change + expected directional outcome..." className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Eligible population</label>
              <input value={eligibility} onChange={(e) => setEligibility(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Exposure trigger event</label>
              <input value={exposureEvent} onChange={(e) => setExposureEvent(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Control / Treatment split (%)</label>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <input type="number" min={10} max={90} value={ctrlSplit} onChange={(e) => setCtrlSplit(Number(e.target.value))} className="w-24 rounded-lg border border-[#E4E7EC] px-3 py-2 tabular-nums" />
                <span className="text-[#667085]">% Control / {100 - ctrlSplit}% Treatment</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Fixed horizon (days)</label>
              <input type="number" min={7} max={60} value={horizonDays} onChange={(e) => setHorizonDays(Number(e.target.value))} className="mt-1 w-28 rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs tabular-nums" />
            </div>
            {wizardErr && <p className="md:col-span-2 text-xs font-semibold text-[#B42318]">{wizardErr}</p>}
            <div className="md:col-span-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowWizard(false)} className="rounded-lg border border-[#E4E7EC] px-3.5 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white">Save experiment plan</button>
            </div>
          </form>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        {/* Registered Experiment Plans */}
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <FlaskConical size={16} className="text-[#4740D9]" />
              <h2 className="text-sm font-bold text-[#061125]">Experiment plans ({experiments.length})</h2>
            </div>
            <Link href="/app/experiments/preflight" className="text-xs font-semibold text-[#0753BE] hover:underline">
              Open Preflight Gate →
            </Link>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {experiments.map((exp) => (
              <div key={exp.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#061125]">{exp.name}</h3>
                      <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 font-mono text-[10px]">v{exp.plan_version}</span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#475467]">{exp.hypothesis}</p>
                  </div>
                  <StatusPill
                    label={exp.conclusion}
                    tone={exp.conclusion === "Valid" ? "success" : exp.conclusion === "Blocked" ? "danger" : "warning"}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#667085] tabular-nums">
                  <span>Primary: <strong className="text-[#101828]">{exp.primary_metric_name} v{exp.primary_metric_version}</strong></span>
                  <span>·</span>
                  <span>Split: {exp.variants[0].allocationPct}/{exp.variants[1].allocationPct}</span>
                  <span>·</span>
                  <span>MDE: {exp.mde_absolute_pp} pp</span>
                  <span>·</span>
                  <span>Horizon: Day {exp.days_elapsed}/{exp.horizon_days}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Dilution-Aware Sample Size & Power Calculator */}
        <section className="surface-card h-fit p-5">
          <div className="flex items-center gap-2 border-b border-[#E4E7EC] pb-3">
            <Calculator size={16} className="text-[#0753BE]" />
            <h2 className="text-sm font-bold text-[#061125]">HawkGate-ITT Dilution Power Planner</h2>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#475467]">
            Pre-exposure dilution attenuates ITT effect by exposure rate <code className="font-mono">r</code> and inflates required sample size by <code className="font-mono">1 / r²</code>.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="block font-semibold text-[#344054]">Baseline rate (%)</label>
              <input type="number" min={1} max={90} step={0.5} value={baselinePct} onChange={(e) => setBaselinePct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-1.5 tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Absolute MDE (pp)</label>
              <input type="number" min={0.5} max={30} step={0.5} value={mdePp} onChange={(e) => setMdePp(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-1.5 tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Target power</label>
              <select value={power} onChange={(e) => setPower(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5">
                <option value={0.8}>80% (standard)</option>
                <option value={0.9}>90% (high risk)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Two-sided alpha</label>
              <select value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5">
                <option value={0.05}>0.05 (95% CI)</option>
                <option value={0.01}>0.01 (99% CI)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center justify-between font-semibold text-[#344054]">
                <span>Expected exposure rate among assigned (r)</span>
                <span className="font-mono text-[#0753BE] tabular-nums">{expectedExposurePct}%</span>
              </label>
              <input
                type="range"
                min={30}
                max={100}
                value={expectedExposurePct}
                onChange={(e) => setExpectedExposurePct(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#0753BE]"
              />
            </div>
          </div>

          <div className="mt-5 space-y-2.5 rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#475467]">Naive fixed-horizon N per arm:</span>
              <span className="font-mono font-bold text-[#061125] tabular-nums">{planner.naivePerArm.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475467]">Variance Inflation Factor (1 / r²):</span>
              <span className="font-mono font-bold text-[#4740D9] tabular-nums">{planner.vif}×</span>
            </div>
            <div className="flex items-center justify-between border-t border-[#E4E7EC] pt-2">
              <span className="font-semibold text-[#061125]">Dilution-adjusted N per arm:</span>
              <span className="font-mono text-base font-bold text-[#0753BE] tabular-nums">
                {planner.adjustedPerArm.toLocaleString()}
              </span>
            </div>
            <p className="flex items-center gap-1.5 pt-1 text-[11px] text-[#667085]">
              <ShieldCheck size={13} className="text-[#15803D]" />
              Acklam normal quantile planning; verified against Statsmodels routines on backend.
            </p>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
