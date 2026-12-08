"use client";

import { useState } from "react";
import { Download, FileClock, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EnvironmentBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

type GovernanceTab = "audit" | "retention" | "privacy" | "exports";

export default function GovernancePage() {
  const { auditLog, retentionJobs, exportHistory, role, requestRetentionErasure } = useWorkspace();
  const [tab, setTab] = useState<GovernanceTab>("audit");
  const [erasureScope, setErasureScope] = useState("user:anon_demo_123");
  const [reasonCode, setReasonCode] = useState("DPDP_ERASURE_REQUEST");
  const [confirmErasureOpen, setConfirmErasureOpen] = useState(false);

  const canAdmin = role === "owner" || role === "admin";

  return (
    <WorkspaceShell>
      <PageHeader
        title="Governance, Audit & Privacy"
        engineTag="Privacy & Retention"
        description="Immutable audit log, durable deletion & retention workflows, DPDP/CERT-In privacy controls, and formula-sanitized export history."
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[#E4E7EC] pb-3">
        {(
          [
            ["audit", "Immutable Audit Log"],
            ["retention", "Retention & Erasure Jobs"],
            ["privacy", "Privacy & Security Controls"],
            ["exports", "Export History"],
          ] as Array<[GovernanceTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === id ? "bg-[#0753BE] text-white" : "bg-white text-[#344054] border border-[#E4E7EC] hover:bg-[#F7F9FC]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "audit" && (
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <FileClock size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Immutable governance & security audit trail</h2>
            </div>
            <span className="text-xs text-[#667085]">{auditLog.length} recorded events</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-5 py-3">Timestamp (UTC)</th>
                  <th className="px-5 py-3">Actor & Role</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Target</th>
                  <th className="px-5 py-3">Safe Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {auditLog.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F7F9FC]">
                    <td className="px-5 py-3 font-mono text-[11px] text-[#475467]">{a.occurred_at}</td>
                    <td className="px-5 py-3">
                      <span className="font-mono font-semibold text-[#061125]">{a.actor_user_id}</span>
                      <span className="ml-1.5 rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[10px]">{a.actor_role}</span>
                    </td>
                    <td className="px-5 py-3 font-mono font-semibold text-[#0753BE]">{a.action}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#344054]">
                      {a.target_type}:{a.target_id}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#667085]">
                      {JSON.stringify(a.safe_metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "retention" && (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-[#061125]">Submit durable erasure request</h2>
            <p className="mt-1 text-xs leading-5 text-[#475467]">
              Enumerates raw events, identity links, derived runs, caches, and exports without retaining deleted PII.
            </p>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#344054]">Pseudonymous subject / scope</label>
                <input
                  value={erasureScope}
                  onChange={(e) => setErasureScope(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Legal / policy reason code</label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 font-mono"
                >
                  <option value="DPDP_ERASURE_REQUEST">DPDP_ERASURE_REQUEST</option>
                  <option value="CONSENT_WITHDRAWN">CONSENT_WITHDRAWN</option>
                  <option value="INTERNAL_QA_PURGE">INTERNAL_QA_PURGE</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!canAdmin}
                onClick={() => setConfirmErasureOpen(true)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#B42318] px-4 py-2 font-semibold text-white hover:bg-[#912018] disabled:opacity-50"
              >
                <Trash2 size={14} />
                {canAdmin ? "Queue erasure job" : `Owner/Admin required (${role})`}
              </button>
            </div>
          </section>

          <section className="surface-card overflow-hidden">
            <div className="border-b border-[#E4E7EC] px-5 py-4">
              <h2 className="text-sm font-bold text-[#061125]">Retention & deletion job log</h2>
            </div>
            <div className="divide-y divide-[#E4E7EC]">
              {retentionJobs.map((job) => (
                <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                  <div>
                    <p className="font-mono font-semibold text-[#061125]">{job.scope}</p>
                    <p className="mt-0.5 text-[11px] text-[#667085]">
                      Class: {job.data_class} · Reason: {job.reason_code} · By {job.requested_by}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusPill
                      label={job.status.replaceAll("_", " ")}
                      tone={job.status === "completed" ? "success" : "warning"}
                    />
                    {job.records_affected !== null && (
                      <p className="mt-1 text-[11px] text-[#667085] tabular-nums">{job.records_affected} rows purged</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === "privacy" && (
        <section className="surface-card divide-y divide-[#E4E7EC]">
          {[
            {
              title: "Data Minimisation & PII Quarantine",
              detail: "SDK blocks email, phone, name, password, token, and document_text. API schema validator enforces additionalProperties=false.",
              badge: "Enforced in MVP",
              tone: "success" as const,
            },
            {
              title: "Fail-Closed Consent Posture (DPDP Act 2023)",
              detail: "Unknown or withdrawn consent disables tracking immediately. MetricHawk does not act as a Consent Manager.",
              badge: "Legal review open",
              tone: "warning" as const,
            },
            {
              title: "PostgreSQL Tenant Isolation & RLS",
              detail: "Workspace membership is enforced server-side across every API query, background job, export, and AI call.",
              badge: "Enforced",
              tone: "success" as const,
            },
            {
              title: "Regional Log Residency & Retention Policy",
              detail: "Configure workspace retention windows and regional log storage aligned with your compliance requirements.",
              badge: "Configurable",
              tone: "info" as const,
            },
          ].map((c) => (
            <div key={c.title} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="max-w-2xl">
                <p className="flex items-center gap-2 text-xs font-bold text-[#061125]">
                  <ShieldCheck size={15} className="text-[#0753BE]" />
                  {c.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-[#475467]">{c.detail}</p>
              </div>
              <StatusPill label={c.badge} tone={c.tone} />
            </div>
          ))}
        </section>
      )}

      {tab === "exports" && (
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <Download size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Export history (CSV formula-injection neutralized)</h2>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-[#667085]">
              <Lock size={12} /> Scope & metric versions embedded
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-5 py-3">Report</th>
                  <th className="px-5 py-3">Environment</th>
                  <th className="px-5 py-3">Metric Versions</th>
                  <th className="px-5 py-3 text-right">Rows</th>
                  <th className="px-5 py-3">Exported By</th>
                  <th className="px-5 py-3">Safety</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {exportHistory.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#F7F9FC]">
                    <td className="px-5 py-3">
                      <p className="font-mono font-semibold text-[#061125]">{ex.report_name}</p>
                      <p className="font-mono text-[10px] text-[#667085]">{ex.filters_hash}</p>
                    </td>
                    <td className="px-5 py-3">
                      <EnvironmentBadge kind={ex.environment} />
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#344054]">{ex.metric_versions.join(", ")}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{ex.row_count}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-[#475467]">{ex.exported_by}</td>
                    <td className="px-5 py-3">
                      <StatusPill label="Formula-safe CSV" tone="success" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmErasureOpen}
        title="Confirm durable erasure job"
        description={`Queue deletion across raw events, identity links, derived runs, and caches for ${erasureScope}.`}
        impactSummary="Action is irreversible and logged immutably to audit_events."
        confirmLabel="Execute erasure"
        destructive
        onCancel={() => setConfirmErasureOpen(false)}
        onConfirm={() => {
          requestRetentionErasure(erasureScope, "raw_events", reasonCode);
          setConfirmErasureOpen(false);
        }}
      />
    </WorkspaceShell>
  );
}
