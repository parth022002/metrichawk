"use client";

import { CheckCircle2, Lock, Users } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

const MEMBERS = [
  { id: "usr_owner_parth", name: "Parth (Founder / Owner)", role: "owner", mfa: true, lastActive: "Active now" },
  { id: "usr_admin_sec", name: "Security & Infra Lead", role: "admin", mfa: true, lastActive: "2 hours ago" },
  { id: "usr_analyst_verma", name: "S. Verma (Product Analyst)", role: "analyst", mfa: true, lastActive: "35 mins ago" },
  { id: "usr_pm_mehta", name: "A. Mehta (Product Manager)", role: "analyst", mfa: false, lastActive: "1 day ago" },
  { id: "usr_exec_review", name: "Executive Stakeholder", role: "read_only", mfa: false, lastActive: "3 days ago" },
];

const PERMISSION_MATRIX = [
  { action: "View overview, product health, funnels & cohorts", owner: true, admin: true, analyst: true, read_only: true },
  { action: "Draft metric contracts & experiment plans", owner: true, admin: true, analyst: true, read_only: false },
  { action: "Save human-owned decision records", owner: true, admin: true, analyst: true, read_only: false },
  { action: "Approve / freeze event schemas & metric contracts", owner: true, admin: true, analyst: false, read_only: false },
  { action: "Create, rotate, or revoke ingestion keys", owner: true, admin: true, analyst: false, read_only: false },
  { action: "Manage products, environments & deletion jobs", owner: true, admin: true, analyst: false, read_only: false },
  { action: "Transfer workspace ownership or delete workspace", owner: true, admin: false, analyst: false, read_only: false },
];

export default function TeamPage() {
  const { role } = useWorkspace();

  return (
    <WorkspaceShell>
      <PageHeader
        title="Team & role-based access"
        engineTag="RBAC Governance"
        description="MetricHawk owns workspace RBAC regardless of identity provider. UI gating aids clarity; backend middleware enforces every boundary."
        action={<StatusPill label={`Simulating role: ${role}`} tone="info" />}
      />

      <div className="space-y-6">
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Workspace members</h2>
            </div>
            <span className="text-xs text-[#667085]">MFA required for Owner & Admin in production</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Workspace Role</th>
                  <th className="px-5 py-3">MFA Status</th>
                  <th className="px-5 py-3">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {MEMBERS.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F7F9FC]">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#061125]">{m.name}</p>
                      <p className="font-mono text-[11px] text-[#667085]">{m.id}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded bg-[#F2F4F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#344054]">
                        {m.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusPill label={m.mfa ? "MFA Enabled" : "Pending MFA"} tone={m.mfa ? "success" : "warning"} />
                    </td>
                    <td className="px-5 py-3.5 text-[#475467]">{m.lastActive}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="surface-card overflow-hidden">
          <div className="border-b border-[#E4E7EC] px-5 py-4">
            <h2 className="text-sm font-bold text-[#061125]">Authoritative RBAC permission matrix</h2>
            <p className="mt-0.5 text-xs text-[#667085]">Switch the Role Simulator in the sidebar bottom panel to verify UI controls across roles.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-5 py-3">Capability</th>
                  <th className="px-5 py-3">Owner</th>
                  <th className="px-5 py-3">Admin</th>
                  <th className="px-5 py-3">Analyst</th>
                  <th className="px-5 py-3">Read-only</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {PERMISSION_MATRIX.map((row) => (
                  <tr key={row.action} className="hover:bg-[#F7F9FC]">
                    <td className="px-5 py-3 font-medium text-[#101828]">{row.action}</td>
                    {(["owner", "admin", "analyst", "read_only"] as const).map((r) => (
                      <td key={r} className="px-5 py-3">
                        {row[r] ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                            <CheckCircle2 size={13} /> Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#667085]">
                            <Lock size={12} /> Denied
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
