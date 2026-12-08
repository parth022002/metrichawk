"use client";

import { useState } from "react";
import { LineChart as LineChartIcon, AlertTriangle } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { DataMaturityBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

export default function FeatureAdoptionPage() {
  const { adoptionRows, segments, isEmptyMode } = useWorkspace();
  const [denominatorBasis, setDenominatorBasis] = useState<"exposed" | "eligible">("exposed");

  return (
    <WorkspaceShell>
      <PageHeader
        title="Feature Adoption & Saved Segments"
        engineTag="Exposed vs Eligible"
        description="Measure meaningful feature usage without conflating eligible populations, exposed users, and active repeat usage."
        action={
          <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-white p-0.5 text-xs" role="group" aria-label="Adoption denominator basis">
            <button
              type="button"
              onClick={() => setDenominatorBasis("exposed")}
              className={`rounded-md px-3 py-1.5 font-semibold ${
                denominatorBasis === "exposed" ? "bg-[#0753BE] text-white" : "text-[#475467]"
              }`}
            >
              Denominator: Exposed users
            </button>
            <button
              type="button"
              onClick={() => setDenominatorBasis("eligible")}
              className={`rounded-md px-3 py-1.5 font-semibold ${
                denominatorBasis === "eligible" ? "bg-[#0753BE] text-white" : "text-[#475467]"
              }`}
            >
              Denominator: Eligible users
            </button>
          </div>
        }
      />

      <section className="surface-card mb-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
          <div className="flex items-center gap-2">
            <LineChartIcon size={16} className="text-[#0753BE]" />
            <h2 className="text-sm font-bold text-[#061125]">
              Adoption rate ({denominatorBasis === "exposed" ? "Meaningfully Active / Exposed" : "Meaningfully Active / Eligible"})
            </h2>
          </div>
          <span className="text-xs text-[#667085]">Explicit eligibility & exposure populations shown</span>
        </div>

        {isEmptyMode ? (
          <div className="p-8 text-center text-xs text-[#667085]">No adoption telemetry in empty QA state.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-5 py-3">Feature</th>
                  <th className="px-5 py-3 text-right">Eligible</th>
                  <th className="px-5 py-3 text-right">Exposed</th>
                  <th className="px-5 py-3 text-right">Meaningfully Active</th>
                  <th className="px-5 py-3 text-right">Adoption Rate ({denominatorBasis})</th>
                  <th className="px-5 py-3 text-right">Repeat Rate</th>
                  <th className="px-5 py-3">Maturity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {adoptionRows.map((row) => {
                  const denom = denominatorBasis === "exposed" ? row.exposedUsers : row.eligibleUsers;
                  const rate = Number(((row.meaningfullyActiveUsers / Math.max(1, denom)) * 100).toFixed(1));
                  return (
                    <tr key={row.featureKey} className="hover:bg-[#F7F9FC]">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#061125]">{row.featureName}</p>
                        <p className="font-mono text-[11px] text-[#667085]">
                          {row.featureKey} · {row.owner}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{row.eligibleUsers.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{row.exposedUsers.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-[#061125] tabular-nums">
                        {row.meaningfullyActiveUsers.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold text-[#0753BE] tabular-nums">
                        {rate}%
                        <span className="block font-normal text-[10px] text-[#667085]">
                          {row.meaningfullyActiveUsers.toLocaleString()} / {denom.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">{row.repeatUseRatePct}%</td>
                      <td className="px-5 py-3.5">
                        <DataMaturityBadge state={row.maturity} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="surface-card overflow-hidden">
        <div className="border-b border-[#E4E7EC] px-5 py-4">
          <h2 className="text-sm font-bold text-[#061125]">Saved Segments (Versioned & Tenant-Scoped)</h2>
          <p className="mt-0.5 text-xs text-[#667085]">Only approved non-PII dimensions permitted. Small-cell segments (&lt;30) carry privacy warnings.</p>
        </div>
        <div className="divide-y divide-[#E4E7EC]">
          {segments.map((seg) => (
            <div key={seg.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#061125]">{seg.name}</span>
                  <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 font-mono text-[10px]">v{seg.version}</span>
                </div>
                <p className="mt-1 text-xs text-[#475467]">{seg.filterSummary} · Owner: {seg.owner}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {seg.dimensions.map((d) => (
                    <span key={d} className="rounded border border-[#E4E7EC] bg-[#F7F9FC] px-2 py-0.5 font-mono text-[10px] text-[#344054]">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right">
                <p className="text-base font-bold text-[#061125] tabular-nums">{seg.memberCount.toLocaleString()} users</p>
                {seg.smallCellWarning ? (
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B54708]">
                    <AlertTriangle size={12} /> Small-cell privacy warning (&lt;30)
                  </span>
                ) : (
                  <StatusPill label="Safe sample size" tone="success" />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </WorkspaceShell>
  );
}
