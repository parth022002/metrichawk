"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { ChartFrame } from "@/components/ui/chart-frame";
import { PreflightStatusBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { runHawkGuardSRMPlus } from "@/lib/algorithms/engines";

export default function ExperimentPreflightPage() {
  const { experiments } = useWorkspace();
  const [selectedExpId, setSelectedExpId] = useState<string>(experiments[1]?.id ?? experiments[0]?.id ?? "");

  const experiment = experiments.find((e) => e.id === selectedExpId) ?? experiments[0];
  const srmResult = useMemo(() => (experiment ? runHawkGuardSRMPlus(experiment) : null), [experiment]);

  return (
    <WorkspaceShell>
      <PageHeader
        title="Experiment Preflight Gate"
        engineTag="HawkGuard-SRM++"
        description="Fail-closed integrity verification across schema contracts, immutable assignment, exposure contamination, stratified temporal SRM, and covariate balance."
        action={
          <div className="flex items-center gap-2">
            <select
              aria-label="Select experiment for preflight"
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
              href="/app/experiments/results"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0269D7]"
            >
              View results <ArrowRight size={13} />
            </Link>
          </div>
        }
      />

      {!experiment || !srmResult ? (
        <div className="surface-card p-8 text-center text-xs text-[#667085]">No experiments available to preflight.</div>
      ) : (
        <div className="space-y-6">
          {/* Persistent Fail-Closed Gate Banner */}
          <div
            className={`rounded-xl border p-5 ${
              srmResult.overallPreflight === "BLOCKED"
                ? "border-red-300 bg-[#FEF3F2] text-[#B42318]"
                : srmResult.overallPreflight === "WARNING"
                ? "border-amber-300 bg-[#FFFAEB] text-[#B54708]"
                : "border-emerald-300 bg-[#ECFDF3] text-[#15803D]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {srmResult.overallPreflight === "PASS" ? (
                  <ShieldCheck size={20} className="mt-0.5 shrink-0" />
                ) : (
                  <ShieldAlert size={20} className="mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold">
                      Preflight Status: {srmResult.overallPreflight}
                    </h2>
                    <PreflightStatusBadge status={srmResult.overallPreflight} />
                  </div>
                  <p className="mt-1 text-xs leading-5">
                    {srmResult.overallPreflight === "BLOCKED"
                      ? "Interpretation is blocked: one or more critical integrity gates failed. Do not declare a winner or ship a variant from this run."
                      : srmResult.overallPreflight === "WARNING"
                      ? "Valid with warnings: horizon or sample threshold is still open; treat observed estimates as provisional/underpowered."
                      : "All 6 integrity checks passed. Experiment is eligible for fixed-horizon outcome interpretation."}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold">{experiment.analysis_run_id}</span>
            </div>
          </div>

          {/* 6 Preflight Gate Cards */}
          <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {srmResult.preflightChecks.map((chk) => (
              <div key={chk.key} className="surface-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-[#061125]">{chk.name}</h3>
                    <PreflightStatusBadge status={chk.status} />
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#344054]">{chk.summary}</p>
                </div>
                <p className="mt-3 border-t border-[#E4E7EC] pt-2.5 text-[11px] text-[#667085]">
                  <strong className="text-[#101828]">Next step:</strong> {chk.remediation}
                </p>
              </div>
            ))}
          </section>

          {/* HawkGuard-SRM++ Stratified Temporal Chart & Covariate Balance */}
          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <ChartFrame
              title="HawkGuard-SRM++: Does daily treatment allocation stay balanced over time?"
              subtitle={`Aggregate p = ${srmResult.aggregatePValue} vs Stratified daily Holm-adjusted SRM (${srmResult.temporalDriftDetected ? "TEMPORAL SPIKE DETECTED" : "No daily drift"})`}
              scopeText={`Expected Treatment Share: ${experiment.variants[1].allocationPct}% · Bonferroni-Holm alpha = 0.01`}
              tableHeaders={["Date", "Control", "Treatment", "Observed Trt %", "Raw p", "Holm Adj p", "Note"]}
              tableRows={srmResult.stratumResults.map((s) => [
                s.date,
                s.controlAssigned,
                s.treatmentAssigned,
                `${s.observedTreatmentSharePct}%`,
                s.rawPValue,
                s.holmAdjustedPValue,
                s.note ?? (s.flagged ? "SRM Spike" : "OK"),
              ])}
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={srmResult.stratumResults} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#667085" }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E4E7EC", fontSize: "12px" }} />
                    <ReferenceLine y={experiment.variants[1].allocationPct} stroke="#060F23" strokeDasharray="4 4" />
                    <Bar dataKey="observedTreatmentSharePct" name="Treatment share (%)" fill="#0269D7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartFrame>

            <section className="surface-card p-5">
              <h2 className="text-sm font-bold text-[#061125]">Pre-assignment covariate balance (SMD)</h2>
              <p className="mt-1 text-xs text-[#667085]">
                Standardized Mean Difference |SMD| &gt; 0.10 indicates selection or routing bias before exposure.
              </p>
              <div className="mt-4 space-y-3">
                {experiment.covariates.map((cov) => {
                  const imbalanced = Math.abs(cov.smd) > 0.1;
                  return (
                    <div key={cov.trait} className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#061125]">{cov.trait}</span>
                        <StatusPill label={`SMD ${cov.smd.toFixed(3)}`} tone={imbalanced ? "danger" : "success"} />
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                        <div
                          className={`h-full ${imbalanced ? "bg-[#B42318]" : "bg-[#15803D]"}`}
                          style={{ width: `${Math.min(100, Math.abs(cov.smd) * 400)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
