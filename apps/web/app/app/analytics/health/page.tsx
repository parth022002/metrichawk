"use client";

import { useState } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { ChartFrame } from "@/components/ui/chart-frame";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { buildScopedCsv } from "@/lib/algorithms/engines";
import type { MetricContractRecord } from "@/lib/types";

const SEGMENT_BREAKDOWN = [
  { segment: "Organic Web (Desktop)", users: 2140, activationRate: 35.8, signupConv: 68.4, smallCell: false },
  { segment: "Mobile Web", users: 1120, activationRate: 26.2, signupConv: 58.1, smallCell: false },
  { segment: "Direct / Referral", users: 431, activationRate: 33.4, signupConv: 66.0, smallCell: false },
  { segment: "Team Tier Evaluators (Beta)", users: 24, activationRate: null, signupConv: null, smallCell: true },
];

export default function ProductHealthPage() {
  const { activeProduct, environment, dateRange, timezone, metrics, healthSeries, apiOnline, isEmptyMode, recordExport } =
    useWorkspace();
  const [inspectMetric, setInspectMetric] = useState<MetricContractRecord | null>(null);

  const approvedMetrics = metrics.filter((m) => m.status === "approved");

  const handleExport = () => {
    const csv = buildScopedCsv(
      ["Date", "7-day Activation Rate (%)", "Signup Conversion (%)", "Annotation"],
      healthSeries.map((pt) => [pt.date, pt.activationRate, pt.signupConversion, pt.annotation ?? ""]),
      {
        product: activeProduct.slug,
        environment,
        date_range: dateRange,
        timezone,
        metric_versions: "activation_7d@v3;signup_conversion@v2",
      }
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `metrichawk-product-health-${environment}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    recordExport("product_health_trends", "CSV", healthSeries.length, ["activation_7d@v3", "signup_conversion@v2"]);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Product Health"
        engineTag="Canonical KPIs"
        description="Governed KPI performance with explicit denominators, freshness timestamps, maturity rules, and non-causal release annotations."
      />

      {/* Health & Caveat Strip */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-[#FFFAEB] px-4 py-3 text-xs text-[#B54708]">
        <div className="flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>
            <strong>Data caveat:</strong> Recent cohort (Dec 04) is immature for 7-day activation and excluded rather than zero-filled. 32{" "}
            <code className="font-mono">first_analysis_completed</code> payloads missed <code className="font-mono">model_tier</code>.
          </span>
        </div>
        <StatusPill label={apiOnline ? "Observed" : "Synthetic sample"} tone={apiOnline ? "info" : "violet"} />
      </div>

      {/* KPI Row */}
      {isEmptyMode ? (
        <div className="surface-card mb-6 p-8 text-center text-xs text-[#667085]">
          No mature metrics available in empty QA state.
        </div>
      ) : (
        <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Approved product health KPIs">
          {approvedMetrics.map((m) => (
            <KpiCard key={m.id} metric={m} isSynthetic={!apiOnline} onInspectCalculation={setInspectMetric} />
          ))}
        </section>
      )}

      {/* Main Trend Chart */}
      <div className="mb-6">
        <ChartFrame
          title="How are 7-day activation and signup conversion trending across mature cohorts?"
          subtitle="Annotations indicate schema/experiment milestones only — annotations never imply causality"
          scopeText={`Product: ${activeProduct.slug} · Env: ${environment} · TZ: ${timezone} · activation_7d v3 & signup_conversion v2`}
          tableHeaders={["Cohort Date", "7-day Activation (%)", "Signup Conversion (%)", "Event Note"]}
          tableRows={healthSeries.map((pt) => [pt.date, pt.activationRate, pt.signupConversion, pt.annotation ?? "—"])}
          onExportCsv={isEmptyMode ? undefined : handleExport}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={healthSeries} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#667085" }} />
                <YAxis domain={[0, 80]} tick={{ fontSize: 11, fill: "#667085" }} unit="%" />
                <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E4E7EC", fontSize: "12px" }} />
                <ReferenceLine
                  x="Dec 02"
                  stroke="#4740D9"
                  strokeDasharray="4 4"
                  label={{ value: "Exp start", position: "top", fontSize: 10, fill: "#4740D9" }}
                />
                <Line
                  type="monotone"
                  dataKey="activationRate"
                  name="7-day activation (%)"
                  stroke="#0269D7"
                  strokeWidth={2.5}
                  connectNulls={false}
                  dot={{ r: 4, fill: "#0269D7" }}
                />
                <Line
                  type="monotone"
                  dataKey="signupConversion"
                  name="Signup conversion (%)"
                  stroke="#4740D9"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: "#4740D9" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
      </div>

      {/* Segment Comparison with Small-Cell Suppression */}
      <section className="surface-card overflow-hidden">
        <div className="border-b border-[#E4E7EC] px-5 py-4">
          <h2 className="text-sm font-bold text-[#061125]">Approved segment comparison (Small-cell protection enabled)</h2>
          <p className="mt-0.5 text-xs text-[#667085]">
            Segments with fewer than 30 eligible units are suppressed to prevent re-identification and unstable rate interpretation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              <tr>
                <th className="px-5 py-3">Segment</th>
                <th className="px-5 py-3 text-right">Eligible Users</th>
                <th className="px-5 py-3 text-right">7d Activation</th>
                <th className="px-5 py-3 text-right">Signup Conversion</th>
                <th className="px-5 py-3">Privacy & Sample State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {SEGMENT_BREAKDOWN.map((row) => (
                <tr key={row.segment} className="hover:bg-[#F7F9FC]">
                  <td className="px-5 py-3 font-semibold text-[#061125]">{row.segment}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{row.users.toLocaleString()}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">
                    {row.activationRate !== null ? `${row.activationRate}%` : "Suppressed (<30)"}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">
                    {row.signupConv !== null ? `${row.signupConv}%` : "Suppressed (<30)"}
                  </td>
                  <td className="px-5 py-3">
                    <StatusPill
                      label={row.smallCell ? "Small-cell suppressed" : "Eligible"}
                      tone={row.smallCell ? "warning" : "success"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Calculation Provenance Drawer */}
      {inspectMetric && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#060F23]/40 backdrop-blur-[1px]" role="dialog" aria-modal="true">
          <div className="h-full w-full max-w-md overflow-y-auto border-l border-[#E4E7EC] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#E4E7EC] pb-4">
              <div className="flex items-center gap-2">
                <HelpCircle size={18} className="text-[#0753BE]" />
                <h2 className="text-base font-bold text-[#061125]">How is {inspectMetric.name} calculated?</h2>
              </div>
              <button type="button" onClick={() => setInspectMetric(null)} className="rounded p-1 text-[#667085] hover:bg-[#F2F4F7]">
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <p className="font-semibold text-[#101828]">Canonical Contract</p>
                <p className="mt-0.5 font-mono text-[#0753BE]">{inspectMetric.slug} · v{inspectMetric.version}</p>
                <p className="mt-1 text-[#667085]">Owner: {inspectMetric.owner}</p>
              </div>
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <p className="font-semibold text-[#101828]">Numerator</p>
                <p className="mt-1 text-[#344054]">{inspectMetric.numerator_definition}</p>
              </div>
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <p className="font-semibold text-[#101828]">Denominator</p>
                <p className="mt-1 text-[#344054]">{inspectMetric.denominator_definition}</p>
              </div>
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <p className="font-semibold text-[#101828]">Exclusions & Maturity</p>
                <p className="mt-1 text-[#344054]">{inspectMetric.exclusions}</p>
                <p className="mt-1 text-[#667085]">{inspectMetric.maturity_policy}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-[#FFFAEB] p-3">
                <p className="font-semibold text-[#B54708]">Known Limitations</p>
                <p className="mt-1 text-[#344054]">{inspectMetric.known_limitations}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
