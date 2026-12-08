"use client";

import { useMemo, useState } from "react";
import { GitBranch, HelpCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { ChartFrame } from "@/components/ui/chart-frame";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { buildScopedCsv } from "@/lib/algorithms/engines";

export default function FunnelBuilderPage() {
  const { activeProduct, environment, dateRange, timezone, funnelSteps, isEmptyMode, recordExport } = useWorkspace();
  const [sequenceMode, setSequenceMode] = useState<"ordered" | "any_order">("ordered");
  const [conversionWindow, setConversionWindow] = useState<"24h" | "7d">("7d");
  const [occurrence, setOccurrence] = useState<"first" | "any">("first");

  const computedSteps = useMemo(() => {
    const baseFactor = sequenceMode === "any_order" ? 1.04 : 1.0;
    const windowFactor = conversionWindow === "24h" ? 0.88 : 1.0;
    return funnelSteps.map((step, idx) => {
      const adjustedUsers =
        idx === 0 ? step.users : Math.min(funnelSteps[0].users, Math.round(step.users * baseFactor * windowFactor));
      const prevUsers =
        idx === 0
          ? adjustedUsers
          : Math.min(funnelSteps[0].users, Math.round(funnelSteps[idx - 1].users * baseFactor * windowFactor));
      const stepConv = idx === 0 ? 100 : Number(((adjustedUsers / Math.max(1, prevUsers)) * 100).toFixed(1));
      const overallConv = Number(((adjustedUsers / Math.max(1, funnelSteps[0].users)) * 100).toFixed(1));
      const dropOff = idx === 0 ? 0 : Math.max(0, prevUsers - adjustedUsers);
      return {
        ...step,
        adjustedUsers,
        stepConv,
        overallConv,
        dropOff,
      };
    });
  }, [conversionWindow, funnelSteps, sequenceMode]);

  const exportCsv = () => {
    const csv = buildScopedCsv(
      ["Step", "Event", "Unique Users", "Step Conversion (%)", "Overall Conversion (%)", "Drop-off Users", "Median Time (s)"],
      computedSteps.map((s, i) => [
        `${i + 1}. ${s.label}`,
        s.event_name,
        s.adjustedUsers,
        s.stepConv,
        s.overallConv,
        s.dropOff,
        s.medianSecondsFromPrev ?? "—",
      ]),
      {
        product: activeProduct.slug,
        environment,
        sequence_mode: sequenceMode,
        conversion_window: conversionWindow,
        occurrence,
        timezone,
      }
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `metrichawk-funnel-${environment}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    recordExport("funnel_builder_analysis", "CSV", computedSteps.length, ["onboarding_funnel@v1"]);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Funnel Builder"
        engineTag="Ordered Sequence"
        description="Inspect step-to-step conversion, drop-off counts, and time-to-convert using approved event schemas only."
        action={<StatusPill label={`Run hash: fnl_${sequenceMode}_${conversionWindow}`} tone="info" />}
      />

      {/* Builder Controls */}
      <section className="surface-card mb-6 p-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <label htmlFor="funnel-seq" className="block text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Sequence order
            </label>
            <select
              id="funnel-seq"
              value={sequenceMode}
              onChange={(e) => setSequenceMode(e.target.value as "ordered" | "any_order")}
              className="mt-1 rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 font-medium"
            >
              <option value="ordered">Strictly ordered steps</option>
              <option value="any_order">Any-order completion</option>
            </select>
          </div>
          <div>
            <label htmlFor="funnel-win" className="block text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Conversion window
            </label>
            <select
              id="funnel-win"
              value={conversionWindow}
              onChange={(e) => setConversionWindow(e.target.value as "24h" | "7d")}
              className="mt-1 rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 font-medium"
            >
              <option value="7d">7 days</option>
              <option value="24h">24 hours</option>
            </select>
          </div>
          <div>
            <label htmlFor="funnel-occ" className="block text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              Re-entry rule
            </label>
            <select
              id="funnel-occ"
              value={occurrence}
              onChange={(e) => setOccurrence(e.target.value as "first" | "any")}
              className="mt-1 rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 font-medium"
            >
              <option value="first">First eligible occurrence per user</option>
              <option value="any">Any qualifying sequence</option>
            </select>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <ChartFrame
          title="Where do eligible signups drop off before reaching first value?"
          subtitle={`Unique user counts across 5 approved events (${sequenceMode.replace("_", " ")}, ${conversionWindow} window)`}
          scopeText={`Product: ${activeProduct.slug} · Env: ${environment} · Range: ${dateRange} · TZ: ${timezone}`}
          tableHeaders={["Step", "Event Name", "Unique Users", "Step Conv %", "Overall %", "Drop-off"]}
          tableRows={computedSteps.map((s, idx) => [
            `${idx + 1}. ${s.label}`,
            s.event_name,
            s.adjustedUsers,
            s.stepConv,
            s.overallConv,
            s.dropOff,
          ])}
          onExportCsv={isEmptyMode ? undefined : exportCsv}
        >
          {isEmptyMode ? (
            <div className="flex h-64 items-center justify-center text-xs text-[#667085]">
              No funnel events in empty QA mode.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={computedSteps} layout="vertical" margin={{ top: 5, right: 24, left: 20, bottom: 5 }}>
                  <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "#667085" }} />
                  <YAxis dataKey="label" type="category" width={150} tick={{ fontSize: 11, fill: "#101828" }} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E4E7EC", fontSize: "12px" }} />
                  <Bar dataKey="adjustedUsers" name="Unique users" fill="#0269D7" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartFrame>

        <section className="surface-card p-5">
          <div className="flex items-center gap-2 border-b border-[#E4E7EC] pb-3">
            <GitBranch size={16} className="text-[#0753BE]" />
            <h2 className="text-sm font-bold text-[#061125]">Step-by-step drop-off & calculation</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {computedSteps.map((step, i) => (
              <div key={step.id} className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#061125]">
                    {i + 1}. {step.label}
                  </span>
                  <span className="font-bold text-[#0753BE] tabular-nums">{step.overallConv}% overall</span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[#667085]">
                  {step.event_name}
                  {step.propertyFilter ? ` (${step.propertyFilter})` : ""}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#344054] tabular-nums">
                  <span>{step.adjustedUsers.toLocaleString()} users</span>
                  {i > 0 && (
                    <span className="text-[#B42318]">
                      −{step.dropOff.toLocaleString()} dropped ({step.stepConv}% step)
                    </span>
                  )}
                  {step.medianSecondsFromPrev && <span>Median: {step.medianSecondsFromPrev}s</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-lg border border-blue-200 bg-[#EFF8FF] p-3 text-[11px] leading-5 text-[#175CD3]">
            <p className="flex items-center gap-1.5 font-semibold">
              <HelpCircle size={13} /> How is this calculated?
            </p>
            <p className="mt-1">
              Deduplicates on canonical <code className="font-mono">user_id</code> linked via explicit{" "}
              <code className="font-mono">identify()</code>. Note: Step 4 (<code className="font-mono">first_analysis_completed</code>) carries a{" "}
              <code className="font-mono">Valid with warnings</code> badge due to 32 events missing <code className="font-mono">model_tier</code>.
            </p>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
