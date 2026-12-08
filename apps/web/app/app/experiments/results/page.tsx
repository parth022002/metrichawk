"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { PreflightStatusBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import {
  computeHawkGateITT,
  computeHawkPeekSequential,
  computeHawkVarianceCUPED,
  runHawkGuardSRMPlus,
} from "@/lib/algorithms/engines";

export default function ExperimentResultsPage() {
  const { experiments } = useWorkspace();
  const [selectedExpId, setSelectedExpId] = useState<string>(experiments[0]?.id ?? "");
  const [cupedRho, setCupedRho] = useState<number>(0.68);
  const [cupedSmd, setCupedSmd] = useState<number>(0.02);

  const experiment = experiments.find((e) => e.id === selectedExpId) ?? experiments[0];
  const srm = useMemo(() => (experiment ? runHawkGuardSRMPlus(experiment) : null), [experiment]);
  const itt = useMemo(() => (experiment ? computeHawkGateITT(experiment) : null), [experiment]);
  const cuped = useMemo(
    () => (itt ? computeHawkVarianceCUPED(itt, cupedRho, cupedSmd) : null),
    [itt, cupedRho, cupedSmd]
  );
  const sequential = useMemo(() => {
    if (!experiment || !itt) return null;
    const baseRate = Math.max(0.05, itt.ittControlRatePct / 100);
    const trtRate = Math.max(0.05, itt.ittTreatmentRatePct / 100);
    const cTot = experiment.variants[0]?.assigned ?? 3000;
    const tTot = experiment.variants[1]?.assigned ?? 3000;
    const fractions = [0.2, 0.4, 0.6, 0.8, 1.0];
    return computeHawkPeekSequential(
      fractions.map((f, idx) => ({
        label: `Day ${Math.max(1, Math.round(experiment.days_elapsed * f)) || idx + 1}`,
        controlN: Math.max(20, Math.round(cTot * f)),
        treatmentN: Math.max(20, Math.round(tTot * f)),
        controlConv: Math.round(cTot * f * baseRate),
        treatmentConv: Math.round(tTot * f * trtRate),
      })),
      Math.max(cTot, tTot),
      experiment.alpha
    );
  }, [experiment, itt]);

  const isBlocked = srm?.overallPreflight === "BLOCKED";

  return (
    <WorkspaceShell>
      <PageHeader
        title="Experiment Results & Causal Diagnostics"
        engineTag="HawkGate-ITT + HawkVariance-CUPED"
        description="Fixed-horizon frequentist outcome with 95% confidence intervals, pre-exposure dilution diagnostics, CACE comparison, and safety-gated CUPED variance reduction."
        action={
          <div className="flex items-center gap-2">
            <select
              aria-label="Select experiment results"
              value={experiment?.id ?? ""}
              onChange={(e) => setSelectedExpId(e.target.value)}
              className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs font-semibold text-[#061125]"
            >
              {experiments.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
            <Link
              href="/app/decisions"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0269D7]"
            >
              Record decision <ArrowRight size={13} />
            </Link>
          </div>
        }
      />

      {!experiment || !srm || !itt ? (
        <div className="surface-card p-8 text-center text-xs text-[#667085]">No experiment results available.</div>
      ) : (
        <div className="space-y-6">
          {/* Health-First Banner */}
          <div
            className={`rounded-xl border p-4 text-xs ${
              isBlocked
                ? "border-red-300 bg-[#FEF3F2] text-[#B42318]"
                : experiment.conclusion === "Underpowered"
                ? "border-amber-300 bg-[#FFFAEB] text-[#B54708]"
                : "border-emerald-300 bg-[#ECFDF3] text-[#15803D]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {isBlocked ? <ShieldAlert size={17} /> : <ShieldCheck size={17} />}
                <span>
                  {isBlocked
                    ? "INTERPRETATION BLOCKED: Preflight gate failed — observed numbers are quarantined from decision-making."
                    : experiment.conclusion === "Underpowered"
                    ? `UNDERPOWERED / INCONCLUSIVE: Day ${experiment.days_elapsed} of ${experiment.horizon_days}. Do not interpret as "no effect".`
                    : `VALID FIXED-HORIZON RESULT: Day ${experiment.days_elapsed} of ${experiment.horizon_days} · Preflight PASS.`}
                </span>
              </div>
              <PreflightStatusBadge status={srm.overallPreflight} />
            </div>
          </div>

          {/* Primary Metric & Interval Card */}
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E4E7EC] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#061125]">
                    Primary metric: {experiment.primary_metric_name} (v{experiment.primary_metric_version})
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] text-[#667085]">
                    Method: Two-proportion difference (ITT) · alpha={experiment.alpha} · 95% CI · {experiment.analysis_run_id}
                  </p>
                </div>
                <StatusPill
                  label={isBlocked ? "Quarantined (Blocked)" : experiment.conclusion}
                  tone={isBlocked ? "danger" : experiment.conclusion === "Valid" ? "success" : "warning"}
                />
              </div>

              <div className={`mt-5 ${isBlocked ? "opacity-50" : ""}`}>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg bg-[#F7F9FC] p-3.5">
                    <p className="text-xs text-[#667085]">Control rate (ITT)</p>
                    <p className="mt-1 text-xl font-bold text-[#061125] tabular-nums">{itt.ittControlRatePct}%</p>
                    <p className="mt-0.5 text-[11px] text-[#667085] tabular-nums">
                      {experiment.variants[0].outcomes.toLocaleString()} / {itt.controlAssigned.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F7F9FC] p-3.5">
                    <p className="text-xs text-[#667085]">Treatment rate (ITT)</p>
                    <p className="mt-1 text-xl font-bold text-[#0269D7] tabular-nums">{itt.ittTreatmentRatePct}%</p>
                    <p className="mt-0.5 text-[11px] text-[#667085] tabular-nums">
                      {experiment.variants[1].outcomes.toLocaleString()} / {itt.treatmentAssigned.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#EFF8FF] p-3.5">
                    <p className="text-xs text-[#175CD3]">Absolute effect (95% CI)</p>
                    <p className="mt-1 text-xl font-bold text-[#061125] tabular-nums">
                      {itt.ittAbsoluteLiftPp >= 0 ? "+" : ""}
                      {itt.ittAbsoluteLiftPp} pp
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#175CD3] tabular-nums">
                      [{itt.ittCi95LowPp} pp, {itt.ittCi95HighPp} pp] · p={itt.ittPValue}
                    </p>
                  </div>
                </div>

                {/* Precision Interval Bar */}
                <div className="mt-5 rounded-lg border border-[#E4E7EC] p-4">
                  <div className="flex items-center justify-between text-[11px] text-[#667085]">
                    <span>−5 pp</span>
                    <span className="font-semibold text-[#061125]">0 (Null)</span>
                    <span>+5 pp</span>
                    <span>+10 pp</span>
                  </div>
                  <div className="relative mt-2 h-6 rounded bg-[#F2F4F7]">
                    {/* Zero line at 33.3% of [-5, 10] range */}
                    <div className="absolute inset-y-0 left-[33.3%] w-0.5 bg-[#061125]" />
                    {(() => {
                      const toPct = (v: number) => Math.max(0, Math.min(100, ((v + 5) / 15) * 100));
                      const left = toPct(itt.ittCi95LowPp);
                      const right = toPct(itt.ittCi95HighPp);
                      const mid = toPct(itt.ittAbsoluteLiftPp);
                      return (
                        <>
                          <div
                            className={`absolute top-2 h-2 rounded-full ${isBlocked ? "bg-[#B42318]" : "bg-[#0269D7]"}`}
                            style={{ left: `${left}%`, width: `${Math.max(2, right - left)}%` }}
                          />
                          <div
                            className="absolute top-1 h-4 w-1.5 -translate-x-1/2 rounded bg-[#061125]"
                            style={{ left: `${mid}%` }}
                          />
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </section>

            {/* HawkGate-ITT Causal Dilution & CACE */}
            <section className="surface-card p-5">
              <h2 className="text-sm font-bold text-[#061125]">HawkGate-ITT Exposure & Dilution</h2>
              <p className="mt-1 text-xs text-[#667085]">
                Assignment and exposure are stored separately. Evaluates pre-exposure dilution, dual exposure, and CACE.
              </p>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                  <dt className="text-[#475467]">Control dilution (unexposed)</dt>
                  <dd className="font-mono font-semibold text-[#061125] tabular-nums">{itt.controlDilutionPct}%</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                  <dt className="text-[#475467]">Treatment dilution (unexposed)</dt>
                  <dd className="font-mono font-semibold text-[#061125] tabular-nums">{itt.treatmentDilutionPct}%</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                  <dt className="text-[#475467]">Cross-variant contamination</dt>
                  <dd className={`font-mono font-bold tabular-nums ${itt.contaminationBlocked ? "text-[#B42318]" : "text-[#15803D]"}`}>
                    {itt.contaminationRatePct}% {itt.contaminationBlocked ? "(BLOCKED >0.5%)" : "(Safe)"}
                  </dd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                  <dt className="text-[#475467]">Variance Inflation Factor (VIF)</dt>
                  <dd className="font-mono font-semibold text-[#4740D9] tabular-nums">{itt.varianceInflationFactor}×</dd>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2.5">
                  <dt className="font-semibold text-[#392AA2]">Diagnostic CACE (among compliers)</dt>
                  <dd className="font-mono font-bold text-[#392AA2] tabular-nums">
                    {itt.caceLiftPp !== null ? `${itt.caceLiftPp >= 0 ? "+" : ""}${itt.caceLiftPp} pp` : "Suppressed (Contaminated)"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* HawkVariance-CUPED Safety-Gated Variance Reduction */}
          {cuped && (
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E7EC] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#061125]">
                      HawkVariance-CUPED — Pre-Exposure Variance Reduction &amp; Safety Gate
                    </h2>
                    <StatusPill
                      label={isBlocked ? "Suppressed (Preflight Blocked)" : cuped.status.replaceAll("_", " ")}
                      tone={isBlocked || !cuped.cupedApplied ? "warning" : "success"}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#667085]">
                    Adjusts post-assignment variance strictly via pre-exposure covariates (theta* = Cov(Y,X)/Var(X)). Fails closed when covariate |SMD| &gt; 0.10 or correlation |rho| &lt; 0.05.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#475467]">Pre/Post |rho|: {cupedRho.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0}
                      max={0.85}
                      step={0.05}
                      value={cupedRho}
                      onChange={(e) => setCupedRho(Number(e.target.value))}
                      className="h-1.5 w-24 accent-[#0269D7]"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#475467]">Covariate |SMD|: {cupedSmd.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0}
                      max={0.18}
                      step={0.02}
                      value={cupedSmd}
                      onChange={(e) => setCupedSmd(Number(e.target.value))}
                      className="h-1.5 w-24 accent-[#4740D9]"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#667085]">Variance reduction</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0753BE] tabular-nums">
                    {isBlocked ? "0.0%" : `${cuped.varianceReductionPct}%`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">SE: {cuped.unadjustedSePp} → {isBlocked ? cuped.unadjustedSePp : cuped.cupedSePp} pp</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#667085]">Effective N multiplier</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#061125] tabular-nums">
                    {isBlocked ? "1.00×" : `${cuped.effectiveSampleMultiplier}×`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">Equivalent sample-size speed gain</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#667085]">Unadjusted 95% CI</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[#061125] tabular-nums">
                    [{cuped.unadjustedCi95LowPp}, {cuped.unadjustedCi95HighPp}] pp
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">p = {itt.ittPValue}</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#667085]">CUPED-Adjusted 95% CI</p>
                  <p className="mt-1 font-mono text-sm font-bold text-[#4740D9] tabular-nums">
                    {isBlocked
                      ? "Quarantined"
                      : `[${cuped.cupedCi95LowPp}, ${cuped.cupedCi95HighPp}] pp`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">
                    {isBlocked
                      ? "Blocked by SRM++"
                      : cuped.cupedPValue < 0.0001
                      ? "p < 0.0001"
                      : `p = ${cuped.cupedPValue}`}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Variant Funnel & Guardrails */}
          {sequential && (
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E7EC] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#061125]">
                      HawkPeek-Alpha — Always-Valid Sequential Monitor (mSPRT + Lan-DeMets OBF)
                    </h2>
                    <StatusPill
                      label={
                        isBlocked
                          ? "Suppressed (SRM++)"
                          : sequential.earlyStopRecommended
                          ? `Boundary Crossed · av-p ${sequential.latestAlwaysValidP < 0.0001 ? "< 0.0001" : sequential.latestAlwaysValidP}`
                          : `Monitoring · av-p ${sequential.latestAlwaysValidP}`
                      }
                      tone={isBlocked ? "danger" : sequential.earlyStopRecommended ? "success" : "info"}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#667085]">
                    Tracks continuous peeking supermartingale bounds without inflating Type-I error. Fixed-horizon completion remains authoritative unless harm/efficacy boundary triggers.
                  </p>
                </div>
              </div>

              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sequential.checkpoints} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#667085" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#667085" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line type="monotone" dataKey="observedZ" name="Observed |Z|" stroke="#0269D7" strokeWidth={2.5} dot={{ r: 3.5 }} />
                    <Line type="monotone" dataKey="obfZBoundary" name="OBF Alpha-Spending Boundary" stroke="#B42318" strokeDasharray="5 4" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Variant Funnel & Guardrails */}
          <section className="surface-card overflow-hidden">
            <div className="border-b border-[#E4E7EC] px-5 py-4">
              <h2 className="text-sm font-bold text-[#061125]">Safety Guardrails & Variant Counts</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <tr>
                    <th className="px-5 py-3">Guardrail Metric</th>
                    <th className="px-5 py-3 text-right">Control</th>
                    <th className="px-5 py-3 text-right">Treatment</th>
                    <th className="px-5 py-3">Delta Assessment</th>
                    <th className="px-5 py-3">Gate Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {experiment.guardrails.map((g) => (
                    <tr key={g.metricName}>
                      <td className="px-5 py-3 font-semibold text-[#061125]">{g.metricName}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{g.controlVal}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{g.treatmentVal}</td>
                      <td className="px-5 py-3 text-[#344054]">{g.deltaLabel}</td>
                      <td className="px-5 py-3">
                        <PreflightStatusBadge status={g.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
