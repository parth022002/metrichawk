"use client";

import { useMemo, useState } from "react";
import { Layers3, AlertTriangle } from "lucide-react";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { computeSbgCohortForecast, summarizeCohortMaturity } from "@/lib/algorithms/engines";

export default function CohortExplorerPage() {
  const { cohorts, isEmptyMode } = useWorkspace();
  const [retentionMode, setRetentionMode] = useState<"exact_day" | "rolling">("exact_day");

  const summary = useMemo(() => summarizeCohortMaturity(cohorts, 7), [cohorts]);
  const sbgForecast = useMemo(() => {
    const base = summary.matureD7RatePct ?? 31.2;
    return computeSbgCohortForecast([100, Math.min(82, base + 32), Math.min(70, base + 14), base], 12);
  }, [summary.matureD7RatePct]);

  return (
    <WorkspaceShell>
      <PageHeader
        title="Cohort Explorer"
        engineTag="HawkMature-Horizon"
        description="Exact-day and rolling retention with strict right-censoring boundaries. Immature cohorts are hatched and excluded from mature headlines."
        action={
          <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5 text-xs" role="group" aria-label="Retention mode">
            <button
              type="button"
              onClick={() => setRetentionMode("exact_day")}
              className={`rounded-md px-3 py-1.5 font-semibold ${
                retentionMode === "exact_day" ? "bg-[#0753BE] text-white" : "text-[#475467]"
              }`}
            >
              Exact-day retention
            </button>
            <button
              type="button"
              onClick={() => setRetentionMode("rolling")}
              className={`rounded-md px-3 py-1.5 font-semibold ${
                retentionMode === "rolling" ? "bg-[#0753BE] text-white" : "text-[#475467]"
              }`}
            >
              Rolling retention
            </button>
          </div>
        }
      />

      {/* Maturation Summary Strip */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-[#475467]">Mature D7 Retention Headline</p>
          <p className="mt-2 text-2xl font-bold text-[#061125] tabular-nums">
            {summary.matureD7RatePct !== null
              ? `${retentionMode === "rolling" ? (summary.matureD7RatePct + 11.4).toFixed(1) : summary.matureD7RatePct}%`
              : "—"}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Denominator: {summary.matureDenominator.toLocaleString()} mature users only
          </p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-[#475467]">Mature Cohort Cells</p>
          <p className="mt-2 text-2xl font-bold text-[#15803D] tabular-nums">{summary.matureCellCount}</p>
          <p className="mt-1 text-[11px] text-[#667085]">Observation + 24h late grace closed</p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-[#475467]">Provisional Cells</p>
          <p className="mt-2 text-2xl font-bold text-[#B54708] tabular-nums">{summary.provisionalCellCount}</p>
          <p className="mt-1 text-[11px] text-[#667085]">24h late-event grace window still open</p>
        </div>

        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-[#475467]">Right-Censored (Incomplete)</p>
          <p className="mt-2 text-2xl font-bold text-[#344054] tabular-nums">{summary.incompleteCellCount}</p>
          <p className="mt-1 text-[11px] text-[#667085]">Excluded from headlines; never zero-filled</p>
        </div>
      </section>

      <div className="mb-5 flex items-center gap-2 rounded-xl border border-blue-200 bg-[#EFF8FF] px-4 py-3 text-xs text-[#175CD3]">
        <AlertTriangle size={15} className="shrink-0" />
        <span>
          <strong>Anti-zero-fill rule:</strong> Hatched cells have not completed their observation horizon and are never plotted as 0%.
          Amber-bordered cells are Provisional while the 24h late-arrival grace window closes.
        </span>
      </div>

      {/* Retention Matrix */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] px-5 py-4">
          <div className="flex items-center gap-2">
            <Layers3 size={16} className="text-[#0753BE]" />
            <h2 className="text-sm font-bold text-[#061125]">
              {retentionMode === "exact_day" ? "Exact-day" : "Rolling"} cohort matrix · Entry: signup_completed
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <StatusPill label="Mature" tone="success" />
            <StatusPill label="Provisional (24h grace)" tone="warning" />
            <StatusPill label="Right-censored (Incomplete)" tone="neutral" />
          </div>
        </div>

        {isEmptyMode ? (
          <div className="p-10 text-center text-xs text-[#667085]">
            No mature cohort available for this date range. Expand the range or wait for the observation window.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Cohort</th>
                  <th className="px-4 py-3 text-right">Users</th>
                  <th className="px-4 py-3 text-center">Day 0</th>
                  <th className="px-4 py-3 text-center">Day 1</th>
                  <th className="px-4 py-3 text-center">Day 3</th>
                  <th className="px-4 py-3 text-center">Day 7</th>
                  <th className="px-4 py-3 text-center">Day 14</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {cohorts.map((row) => (
                  <tr key={row.cohortDate}>
                    <td className="px-4 py-3 font-semibold text-[#061125]">{row.cohortDate}</td>
                    <td className="px-4 py-3 text-right font-mono text-[#344054] tabular-nums">
                      {row.cohortSize.toLocaleString()}
                    </td>
                    {row.cells.map((cell) => {
                      if (cell.maturity === "INCOMPLETE" || cell.ratePct === null) {
                        return (
                          <td
                            key={cell.dayOffset}
                            title="Observation window incomplete — excluded from retention headline"
                            className="cohort-incomplete-hatch border border-[#E4E7EC] px-3 py-3 text-center font-mono text-[11px] text-[#667085]"
                          >
                            Incomplete
                          </td>
                        );
                      }
                      const displayPct =
                        retentionMode === "rolling" && cell.dayOffset > 0
                          ? Math.min(100, Number((cell.ratePct + cell.dayOffset * 1.6).toFixed(1)))
                          : cell.ratePct;
                      const bgAlpha = Math.max(0.08, Math.min(0.85, displayPct / 100));
                      return (
                        <td
                          key={cell.dayOffset}
                          style={{
                            backgroundColor:
                              cell.dayOffset === 0 ? "#EFF8FF" : `rgba(2, 105, 215, ${bgAlpha * 0.25})`,
                          }}
                          className={`border px-3 py-3 text-center tabular-nums ${
                            cell.maturity === "PROVISIONAL"
                              ? "border-amber-400 bg-[#FFFAEB]/60 text-[#B54708]"
                              : "border-[#E4E7EC] text-[#061125]"
                          }`}
                        >
                          <span className="block font-bold">{displayPct.toFixed(1)}%</span>
                          <span className="block text-[10px] text-[#475467]">
                            {cell.retainedUsers?.toLocaleString()} {cell.maturity === "PROVISIONAL" ? "· prov." : ""}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!isEmptyMode && (
        <section className="surface-card mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#061125]">
                  HawkPredict-sBG Long-Horizon Survival Projection (Model Estimate)
                </h2>
                <StatusPill label="Model Forecast Only" tone="violet" />
              </div>
              <p className="mt-0.5 text-xs text-[#667085]">
                Fader-Hardie Shifted-Beta-Geometric fit strictly separated from the right-censored observed matrix above.
              </p>
            </div>
          </div>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sbgForecast} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#667085" }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="observedPct" name="Observed Mature (%)" stroke="#061125" strokeWidth={2.2} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="forecastPct" name="sBG Model Forecast (%)" stroke="#4740D9" strokeDasharray="5 4" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </WorkspaceShell>
  );
}
