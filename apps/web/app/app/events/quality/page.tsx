"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, GitBranch, Search, ShieldAlert, X } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { EventStatusBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { computeHawkDriftPSI, runHawkTraceBlastRadius } from "@/lib/algorithms/engines";
import type { AlertSeverity, EventQualityStatus, QualityDiagnosticRow } from "@/lib/types";

const DRIFT_PROFILES: Array<{
  id: string;
  eventName: string;
  propertyName: string;
  baseline: Record<string, number>;
  observed: Record<string, number>;
}> = [
  {
    id: "model_tier",
    eventName: "first_analysis_completed",
    propertyName: "model_tier",
    baseline: { standard: 720, pro: 230, enterprise: 50 },
    observed: { standard: 190, pro: 765, enterprise: 45 },
  },
  {
    id: "duration_bucket",
    eventName: "analysis_results_viewed",
    propertyName: "duration_bucket",
    baseline: { under_10s: 340, "10_30s": 410, "30_60s": 180, over_60s: 70 },
    observed: { under_10s: 328, "10_30s": 405, "30_60s": 192, over_60s: 75 },
  },
  {
    id: "platform",
    eventName: "signup_completed",
    propertyName: "platform",
    baseline: { web: 640, mobile_web: 290, api: 70 },
    observed: { web: 470, mobile_web: 460, api: 70 },
  },
];

export default function EventQualityCentrePage() {
  const {
    qualityIssues,
    schemas,
    metrics,
    experiments,
    role,
    acknowledgeQualityIssue,
    isEmptyMode,
  } = useWorkspace();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EventQualityStatus | "ALL">("ALL");
  const [severityFilter, setSeverityFilter] = useState<AlertSeverity | "ALL">("ALL");
  const [selectedIssue, setSelectedIssue] = useState<QualityDiagnosticRow | null>(null);
  const [selectedDriftId, setSelectedDriftId] = useState<string>(DRIFT_PROFILES[0].id);

  const activeDrift = useMemo(() => {
    const profile = DRIFT_PROFILES.find((p) => p.id === selectedDriftId) ?? DRIFT_PROFILES[0];
    return computeHawkDriftPSI(profile.eventName, profile.propertyName, profile.baseline, profile.observed);
  }, [selectedDriftId]);

  const filtered = useMemo(() => {
    return qualityIssues.filter((q) => {
      if (statusFilter !== "ALL" && q.status !== statusFilter) return false;
      if (severityFilter !== "ALL" && q.severity !== severityFilter) return false;
      if (search.trim()) {
        const term = search.trim().toLowerCase();
        return (
          q.event_name.toLowerCase().includes(term) ||
          q.issueReason.toLowerCase().includes(term) ||
          q.owner.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [qualityIssues, search, severityFilter, statusFilter]);

  const blastRadius = useMemo(() => {
    if (!selectedIssue) return null;
    return runHawkTraceBlastRadius(selectedIssue.event_name, qualityIssues, schemas, metrics, experiments);
  }, [experiments, metrics, qualityIssues, schemas, selectedIssue]);

  const counts = useMemo(() => {
    return {
      missingOrInvalid: qualityIssues
        .filter((i) => i.status === "MISSING_PROPERTY" || i.status === "INVALID" || i.status === "QUARANTINED")
        .reduce((a, b) => a + b.count, 0),
      unexpected: qualityIssues.filter((i) => i.status === "UNEXPECTED").reduce((a, b) => a + b.count, 0),
      late: qualityIssues.filter((i) => i.status === "LATE").reduce((a, b) => a + b.count, 0),
      duplicate: qualityIssues.filter((i) => i.status === "DUPLICATE").reduce((a, b) => a + b.count, 0),
    };
  }, [qualityIssues]);

  const activeFiltersCount = (statusFilter !== "ALL" ? 1 : 0) + (severityFilter !== "ALL" ? 1 : 0) + (search.trim() ? 1 : 0);

  return (
    <WorkspaceShell>
      <PageHeader
        title="Event Quality Centre"
        engineTag="HawkTrace + HawkDrift-PSI"
        description="Inspect component schema compliance, semantic property distribution drift, PII quarantines, duplicates, late arrivals, and HawkTrace downstream blast radius."
        action={
          <Link
            href="/app/integrations"
            className="rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7]"
          >
            Run smoke test
          </Link>
        }
      />

      {/* Component Diagnostics Strip (Zero opaque score) */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Quality summary strip">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "MISSING_PROPERTY" ? "ALL" : "MISSING_PROPERTY")}
          className="surface-card p-4 text-left transition hover:border-[#B42318]"
        >
          <p className="text-xs font-semibold text-[#475467]">Invalid / Missing / PII Blocked</p>
          <p className="mt-2 text-2xl font-bold text-[#B42318] tabular-nums">{counts.missingOrInvalid.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-[#667085]">Click to filter missing-property faults</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "UNEXPECTED" ? "ALL" : "UNEXPECTED")}
          className="surface-card p-4 text-left transition hover:border-[#B54708]"
        >
          <p className="text-xs font-semibold text-[#475467]">Unexpected events</p>
          <p className="mt-2 text-2xl font-bold text-[#B54708] tabular-nums">{counts.unexpected.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-[#667085]">Requires explicit review — never auto-approved</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "LATE" ? "ALL" : "LATE")}
          className="surface-card p-4 text-left transition hover:border-[#0269D7]"
        >
          <p className="text-xs font-semibold text-[#475467]">Late arrivals (&gt;24h)</p>
          <p className="mt-2 text-2xl font-bold text-[#061125] tabular-nums">{counts.late.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-[#667085]">Marks downstream cohorts Provisional</p>
        </button>

        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-[#475467]">Coverage denominator</p>
          <p className="mt-2 text-base font-bold text-[#061125]">Reconciliation pending</p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Connect expected-action count source to calculate drop rate; {counts.duplicate} duplicates deduplicated
          </p>
        </div>
      </section>

      {/* Filter Bar + Chips */}
      <section className="surface-card mb-6 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="absolute left-3 top-2.5 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by event_name, reason, or owner..."
              className="w-full rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] py-2 pl-8 pr-3 text-xs text-[#101828]"
            />
          </div>

          <select
            aria-label="Filter by issue status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as EventQualityStatus | "ALL")}
            className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs text-[#344054]"
          >
            <option value="ALL">All statuses</option>
            <option value="MISSING_PROPERTY">Missing property</option>
            <option value="QUARANTINED">Quarantined (PII)</option>
            <option value="UNEXPECTED">Unexpected</option>
            <option value="LATE">Late arrival</option>
            <option value="OUT_OF_DATE">Out of date</option>
            <option value="DUPLICATE">Duplicate</option>
          </select>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as AlertSeverity | "ALL")}
            className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs text-[#344054]"
          >
            <option value="ALL">All severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {activeFiltersCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E4E7EC] pt-3">
            <span className="text-[11px] font-semibold text-[#667085]">Active filters:</span>
            {statusFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#175CD3]"
              >
                status={statusFilter} <X size={11} />
              </button>
            )}
            {severityFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setSeverityFilter("ALL")}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#175CD3]"
              >
                severity={severityFilter} <X size={11} />
              </button>
            )}
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#175CD3]"
              >
                query=&ldquo;{search.trim()}&rdquo; <X size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setSeverityFilter("ALL");
                setSearch("");
              }}
              className="text-[11px] font-semibold text-[#0753BE] hover:underline"
            >
              Clear all
            </button>
          </div>
        )}
      </section>

      {/* Main Split: Diagnostic Table + HawkTrace Blast Radius Drawer */}
      <div className={`grid gap-6 ${selectedIssue ? "xl:grid-cols-[1.35fr_1fr]" : ""}`}>
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-[#061125]">Event quality diagnostics</h2>
              <p className="mt-0.5 text-xs text-[#667085]">
                Showing {filtered.length} of {qualityIssues.length} diagnostic groups · click any row to trace blast radius
              </p>
            </div>
          </div>

          {isEmptyMode || filtered.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle2 size={24} className="mx-auto text-[#667085]" />
              <p className="mt-2 text-sm font-semibold text-[#061125]">
                {isEmptyMode ? "No events received yet" : "No matching diagnostics"}
              </p>
              <p className="mt-1 text-xs text-[#667085]">
                {isEmptyMode
                  ? "Send a test event to validate your integration. Absence of issues does not confirm complete coverage."
                  : "Adjust active filters or clear search to view all diagnostics."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <tr>
                    <th className="px-4 py-3">Event & Version</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3 text-right">Hits</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filtered.map((row) => {
                    const active = selectedIssue?.id === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedIssue(row)}
                        className={`cursor-pointer transition ${active ? "bg-[#EFF8FF]" : "hover:bg-[#F7F9FC]"}`}
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-mono font-semibold text-[#061125]">{row.event_name}</p>
                          <p className="mt-0.5 text-[11px] text-[#667085]">
                            {row.contract_version ? `Schema v${row.contract_version}` : "No contract"} ·{" "}
                            <span className="truncate">{row.issueReason}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <EventStatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusPill
                            label={row.severity}
                            tone={
                              row.severity === "Critical" || row.severity === "High"
                                ? "danger"
                                : row.severity === "Medium"
                                ? "warning"
                                : "neutral"
                            }
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#061125] tabular-nums">
                          {row.count.toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-[#475467]">{row.source}</td>
                        <td className="px-4 py-3.5 text-[#344054]">{row.owner}</td>
                        <td className="px-4 py-3.5">
                          <span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[11px] font-medium capitalize text-[#344054]">
                            {row.acknowledgement}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedIssue && blastRadius && (
          <aside className="surface-card h-fit p-5" aria-label="Diagnostic and HawkTrace blast radius detail">
            <div className="flex items-start justify-between gap-2 border-b border-[#E4E7EC] pb-4">
              <div>
                <p className="font-mono text-sm font-bold text-[#061125]">{selectedIssue.event_name}</p>
                <p className="mt-1 text-xs text-[#667085]">
                  First seen {new Date(selectedIssue.firstSeenAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                aria-label="Close diagnostic panel"
                className="rounded p-1 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <p className="font-semibold text-[#101828]">Expected rule vs redacted observation</p>
                <div className="mt-1.5 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3 font-mono text-[11px] text-[#344054]">
                  <p className="text-[#15803D]">Expected: {selectedIssue.expectedRule}</p>
                  <p className="mt-1.5 text-[#B42318]">Observed: {selectedIssue.observedShape}</p>
                </div>
              </div>

              <div>
                <p className="font-semibold text-[#101828]">Recommended remediation</p>
                <p className="mt-1 leading-5 text-[#475467]">{selectedIssue.remediation}</p>
              </div>

              {/* Proprietary HawkTrace Blast-Radius Panel */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#392AA2]">
                    <GitBranch size={14} /> HawkTrace Blast-Radius DAG
                  </span>
                  <StatusPill
                    label={blastRadius.recommendedGateAction.replaceAll("_", " ")}
                    tone={
                      blastRadius.recommendedGateAction === "BLOCK_DOWNSTREAM"
                        ? "danger"
                        : blastRadius.recommendedGateAction === "MARK_PROVISIONAL"
                        ? "warning"
                        : "info"
                    }
                  />
                </div>
                <p className="mt-2 text-xs leading-5 text-[#344054]">{blastRadius.summary}</p>

                <div className="mt-3 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475467]">
                    Impacted Metric Contracts ({blastRadius.impactedMetrics.length})
                  </p>
                  {blastRadius.impactedMetrics.length === 0 ? (
                    <p className="text-[11px] text-[#667085]">No approved metric contracts depend on this event.</p>
                  ) : (
                    blastRadius.impactedMetrics.map((m) => (
                      <div key={m.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-[#E4E7EC]">
                        <span className="font-medium text-[#061125]">{m.name}</span>
                        <span className="font-mono text-[11px] text-[#667085]">v{m.version}</span>
                      </div>
                    ))
                  )}

                  <p className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#475467]">
                    Impacted Experiments ({blastRadius.impactedExperiments.length})
                  </p>
                  {blastRadius.impactedExperiments.length === 0 ? (
                    <p className="text-[11px] text-[#667085]">No active experiments depend on this event.</p>
                  ) : (
                    blastRadius.impactedExperiments.map((ex) => (
                      <div key={ex.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-[#E4E7EC]">
                        <span className="truncate font-medium text-[#061125]">{ex.name}</span>
                        <StatusPill label={ex.conclusion} tone={ex.conclusion === "Blocked" ? "danger" : "warning"} />
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#E4E7EC] pt-3">
                <button
                  type="button"
                  disabled={role === "read_only"}
                  onClick={() => {
                    acknowledgeQualityIssue(selectedIssue.id, "acknowledged");
                    setSelectedIssue({ ...selectedIssue, acknowledgement: "acknowledged" });
                  }}
                  className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#061125] hover:bg-[#F7F9FC] disabled:opacity-50"
                >
                  Acknowledge
                </button>
                <button
                  type="button"
                  disabled={role === "read_only"}
                  onClick={() => {
                    acknowledgeQualityIssue(selectedIssue.id, "verifying");
                    setSelectedIssue({ ...selectedIssue, acknowledgement: "verifying" });
                  }}
                  className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0753BE] hover:bg-[#EFF8FF] disabled:opacity-50"
                >
                  Start 60m verification
                </button>
                <button
                  type="button"
                  disabled={role === "read_only"}
                  onClick={() => {
                    acknowledgeQualityIssue(selectedIssue.id, "resolved");
                    setSelectedIssue({ ...selectedIssue, acknowledgement: "resolved" });
                  }}
                  className="rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Mark verified resolved
                </button>
              </div>
              {role === "read_only" && (
                <p className="flex items-center gap-1.5 text-[11px] text-[#B54708]">
                  <ShieldAlert size={12} /> Read-only role cannot mutate issue state.
                </p>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* HawkDrift-PSI Semantic Distribution Sentinel */}
      {!isEmptyMode && (
        <section className="surface-card mt-6 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E7EC] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#061125]">
                  HawkDrift-PSI — Semantic Enum &amp; Bucket Distribution Sentinel
                </h2>
                <StatusPill
                  label={`${activeDrift.status.replaceAll("_", " ")} · PSI ${activeDrift.psi}`}
                  tone={
                    activeDrift.status === "SIGNIFICANT_DRIFT"
                      ? "danger"
                      : activeDrift.status === "MODERATE_SHIFT"
                      ? "warning"
                      : "success"
                  }
                />
                <StatusPill label={`JSD ${activeDrift.jsDivergenceBits} bits`} tone="info" />
              </div>
              <p className="mt-1 text-xs text-[#667085]">
                Detects categorical shifts inside 100% schema-valid traffic without touching free-text or PII. Action:{" "}
                <span className="font-mono font-semibold text-[#061125]">{activeDrift.recommendedGateAction}</span>
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DRIFT_PROFILES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedDriftId(p.id)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition ${
                    selectedDriftId === p.id
                      ? "bg-[#0753BE] text-white"
                      : "border border-[#E4E7EC] bg-[#F7F9FC] text-[#344054] hover:bg-white"
                  }`}
                >
                  {p.eventName}.{p.propertyName}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {activeDrift.categories.map((cat) => (
              <div key={cat.category} className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#061125]">{cat.category}</span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      Math.abs(cat.deltaPp) >= 15
                        ? "text-[#B42318]"
                        : Math.abs(cat.deltaPp) >= 5
                        ? "text-[#B54708]"
                        : "text-[#15803D]"
                    }`}
                  >
                    {cat.deltaPp >= 0 ? "+" : ""}
                    {cat.deltaPp} pp
                  </span>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-[#667085]">
                      <span>Baseline</span>
                      <span className="font-mono">{cat.baselinePct}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                      <div className="h-full rounded-full bg-[#94A3B8]" style={{ width: `${cat.baselinePct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[#061125]">
                      <span>Current</span>
                      <span className="font-mono font-semibold">{cat.observedPct}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                      <div className="h-full rounded-full bg-[#0269D7]" style={{ width: `${cat.observedPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </WorkspaceShell>
  );
}
