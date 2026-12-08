"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FlaskConical,
  Globe,
  Layers3,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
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
import { ChartFrame } from "@/components/ui/chart-frame";
import { EventStatusBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { buildScopedCsv } from "@/lib/algorithms/engines";

export default function WorkspaceOverviewPage() {
  const {
    activeProduct,
    environment,
    dateRange,
    timezone,
    apiOnline,
    isEmptyMode,
    qualityIssues,
    schemas,
    metrics,
    healthSeries,
    experiments,
    auditLog,
    recordExport,
  } = useWorkspace();

  const openCriticalOrHigh = qualityIssues.filter(
    (q) => q.acknowledgement !== "resolved" && (q.severity === "Critical" || q.severity === "High")
  );
  const blockedExperiments = experiments.filter((e) => e.status === "blocked" || e.conclusion === "Blocked");
  const totalVolume7d = schemas.reduce((sum, s) => sum + s.observedVolume7d, 0);
  const missingPropCount = qualityIssues
    .filter((q) => q.status === "MISSING_PROPERTY" || q.status === "QUARANTINED")
    .reduce((sum, q) => sum + q.count, 0);
  const duplicateCount = qualityIssues.filter((q) => q.status === "DUPLICATE").reduce((sum, q) => sum + q.count, 0);
  const lateCount = qualityIssues.filter((q) => q.status === "LATE").reduce((sum, q) => sum + q.count, 0);

  const exportTrend = () => {
    const csv = buildScopedCsv(
      ["Date", "Accepted Events", "Valid Event Rate (%)", "Annotation"],
      healthSeries.map((pt) => [pt.date, pt.acceptedEvents, pt.validEventRate, pt.annotation ?? ""]),
      {
        product: activeProduct.slug,
        environment,
        date_range: dateRange,
        timezone,
        exported_at: new Date().toISOString(),
      }
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `metrichawk-overview-${environment}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    recordExport("workspace_overview_quality_trend", "CSV", healthSeries.length, ["event_quality@v1"]);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        eyebrow="Workspace Control Center"
        title="Workspace overview"
        engineTag="Start Here"
        description="Check data trust, run the All-in-One Studio in one click, and verify experiments before making product calls."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/app/intelligence"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0269D7]"
            >
              <Sparkles size={14} aria-hidden="true" />
              Open All-in-One Studio
            </Link>
            <Link
              href="/app/integrations"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#061125] hover:bg-[#F7F9FC]"
            >
              SDK &amp; Setup
              <ArrowUpRight size={14} />
            </Link>
          </div>
        }
      />

      {/* 3-Step Quickstart Strip (Makes MetricHawk obvious for everyone) */}
      <section className="mb-6 grid gap-3 md:grid-cols-3" aria-label="Quickstart workflow">
        <Link href="/app/intelligence?tab=webaudit" className="surface-card-interactive flex items-start gap-3 p-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FF] text-[#0753BE]">
            <Globe size={16} aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-[#0753BE]">Step 1 · Scan &amp; Setup</p>
            <p className="mt-0.5 text-xs font-bold text-[#061125]">Audit website or connect SDK</p>
            <p className="mt-0.5 text-[11px] text-[#667085]">Generate tracking schemas &amp; run a 1-click smoke test.</p>
          </div>
        </Link>

        <Link href="/app/intelligence?tab=quality_metrics" className="surface-card-interactive flex items-start gap-3 p-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF8FF] text-[#0753BE]">
            <Activity size={16} aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-[#0753BE]">Step 2 · Trust Data</p>
            <p className="mt-0.5 text-xs font-bold text-[#061125]">Inspect faults, drift &amp; KPIs</p>
            <p className="mt-0.5 text-[11px] text-[#667085]">Confirm schemas &amp; metric definitions match cleanly.</p>
          </div>
        </Link>

        <Link href="/app/intelligence?tab=unified" className="surface-card-interactive flex items-start gap-3 border-[#BFDBFE] bg-[#EFF8FF]/40 p-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0753BE] text-white">
            <Sparkles size={16} aria-hidden="true" />
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-[#0753BE]">Step 3 · Auto-Pilot</p>
            <p className="mt-0.5 text-xs font-bold text-[#061125]">Run ML, Experiments &amp; AI Brief</p>
            <p className="mt-0.5 text-[11px] text-[#667085]">Run all 5 engines in one click inside All-in-One Studio.</p>
          </div>
        </Link>
      </section>

      {/* Readiness Banner */}
      {isEmptyMode ? (
        <div className="mb-6 rounded-xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#061125]">No events received yet in {environment}</h2>
              <p className="mt-1 text-xs text-[#475467]">
                Send an approved test event via Integration Setup to verify your ingestion key and schema contract before viewing metrics.
              </p>
            </div>
            <Link
              href="/app/integrations"
              className="rounded-lg bg-[#0753BE] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0269D7]"
            >
              Send test event
            </Link>
          </div>
        </div>
      ) : (
        <div
          className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
            openCriticalOrHigh.length > 0 || blockedExperiments.length > 0
              ? "border-amber-200 bg-[#FFFAEB] text-[#B54708]"
              : "border-emerald-200 bg-[#ECFDF3] text-[#15803D]"
          }`}
        >
          <div className="flex items-start gap-3">
            {openCriticalOrHigh.length > 0 ? (
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            ) : (
              <ShieldCheck size={18} className="mt-0.5 shrink-0" />
            )}
            <div>
              <p className="text-xs font-bold">
                {openCriticalOrHigh.length > 0
                  ? `${openCriticalOrHigh.length} High/Critical instrumentation defect(s) & ${blockedExperiments.length} blocked experiment(s) require review`
                  : "Telemetry pipeline healthy — all required contracts passing"}
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                {apiOnline
                  ? "Connected to live telemetry and statistical inference engine."
                  : "Simulated workspace telemetry active — connect your ingestion endpoint in Integration setup to inspect live product events."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/app/events/quality"
              className="rounded-lg border border-current/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#061125] hover:bg-[#F7F9FC]"
            >
              Inspect defects
            </Link>
            <Link
              href="/app/experiments/preflight"
              className="rounded-lg bg-[#061125] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#071F42]"
            >
              Review preflight
            </Link>
          </div>
        </div>
      )}

      {/* 4 Component Quality Cards */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Component telemetry diagnostics">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475467]">Accepted volume ({dateRange})</span>
            <Activity size={16} className="text-[#0753BE]" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#061125] tabular-nums">{totalVolume7d.toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#667085]">
            {schemas.filter((s) => s.status === "approved").length} approved schemas active
          </p>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475467]">Rejected / Quarantined</span>
            <ShieldAlert size={16} className="text-[#B42318]" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#B42318] tabular-nums">{missingPropCount.toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#667085]">Missing required fields or blocked PII keys</p>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475467]">Idempotent duplicates</span>
            <Layers3 size={16} className="text-[#4740D9]" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#061125] tabular-nums">{duplicateCount.toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#667085]">Deduplicated via (environment_id, event_id)</p>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475467]">Late arrivals (&gt;24h)</span>
            <Clock size={16} className="text-[#B54708]" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#061125] tabular-nums">{lateCount.toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#667085]">
            {metrics.filter((m) => m.status === "approved").length} approved metric contracts
          </p>
        </div>
      </section>

      {/* Main Chart + Priority Issues */}
      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <ChartFrame
          title="Is schema compliance & ingestion volume stable over time?"
          subtitle="Daily accepted volume and valid event rate with schema deployment annotations"
          scopeText={`Product: ${activeProduct.slug} · Env: ${environment} · Range: ${dateRange} · TZ: ${timezone}`}
          tableHeaders={["Date", "Accepted events", "Valid event rate (%)", "Annotation"]}
          tableRows={healthSeries.map((p) => [p.date, p.acceptedEvents, p.validEventRate, p.annotation ?? "—"])}
          onExportCsv={isEmptyMode ? undefined : exportTrend}
        >
          {healthSeries.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-[#667085]">
              No series data available in empty QA state.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={healthSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#667085" }} />
                  <YAxis yAxisId="left" domain={[95, 100]} tick={{ fontSize: 11, fill: "#667085" }} unit="%" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#667085" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E4E7EC",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine
                    yAxisId="left"
                    x="Nov 28"
                    stroke="#4740D9"
                    strokeDasharray="4 4"
                    label={{ value: "Schema v2", position: "top", fontSize: 10, fill: "#4740D9" }}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="validEventRate"
                    name="Valid event rate (%)"
                    stroke="#0269D7"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#0269D7" }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="acceptedEvents"
                    name="Accepted events"
                    stroke="#667085"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartFrame>

        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-[#061125]">Priority quality attention list</h2>
              <p className="mt-0.5 text-xs text-[#667085]">Unresolved diagnostics ordered by impact</p>
            </div>
            <Link href="/app/events/quality" className="text-xs font-semibold text-[#0753BE] hover:underline">
              Open centre
            </Link>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {qualityIssues.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#667085]">
                No recorded quality issues. Reconcile host expected-action counts before asserting 100% coverage.
              </div>
            ) : (
              qualityIssues.slice(0, 5).map((item) => (
                <Link
                  key={item.id}
                  href="/app/events/quality"
                  className="block px-5 py-3.5 transition hover:bg-[#F7F9FC]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#061125]">{item.event_name}</span>
                    <EventStatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-[#475467]">{item.issueReason}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#667085] tabular-nums">
                    <span>
                      {item.count.toLocaleString()} hits · Owner: {item.owner}
                    </span>
                    <span>{item.acknowledgement}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Row: Experiments & Audit Activity */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <FlaskConical size={16} className="text-[#4740D9]" />
              <h2 className="text-sm font-bold text-[#061125]">Active & recent experiments</h2>
            </div>
            <Link href="/app/experiments/preflight" className="text-xs font-semibold text-[#0753BE] hover:underline">
              Preflight gate
            </Link>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {experiments.length === 0 ? (
              <div className="p-6 text-xs text-[#667085]">No experiments configured in this scope.</div>
            ) : (
              experiments.map((exp) => (
                <Link
                  key={exp.id}
                  href="/app/experiments/preflight"
                  className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#F7F9FC]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#061125]">{exp.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#667085]">
                      Primary: {exp.primary_metric_name} v{exp.primary_metric_version} · Day {exp.days_elapsed}/{exp.horizon_days}
                    </p>
                  </div>
                  <StatusPill
                    label={exp.conclusion}
                    tone={
                      exp.conclusion === "Valid"
                        ? "success"
                        : exp.conclusion === "Blocked"
                        ? "danger"
                        : "warning"
                    }
                  />
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Immutable audit timeline</h2>
            </div>
            <Link href="/app/governance" className="text-xs font-semibold text-[#0753BE] hover:underline">
              Full audit log
            </Link>
          </div>
          <div className="divide-y divide-[#E4E7EC]">
            {auditLog.length === 0 ? (
              <div className="p-6 text-xs text-[#667085]">No audit events in empty state.</div>
            ) : (
              auditLog.slice(0, 5).map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-[#101828]">{entry.action}</p>
                    <p className="mt-0.5 truncate text-[11px] text-[#667085]">
                      {entry.actor_user_id} ({entry.actor_role}) · {entry.target_type}:{entry.target_id}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#667085]">
                    {new Date(entry.occurred_at).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
