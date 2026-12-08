"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EnvironmentBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

export default function IngestionKeysPage() {
  const { activeProduct, environment, keys, role, createIngestionKey, revokeIngestionKey } = useWorkspace();
  const [source, setSource] = useState<"browser_sdk" | "server_sdk" | "server_api">("browser_sdk");
  const [onceSecret, setOnceSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);

  const canManage = role === "owner" || role === "admin";

  const handleCreate = () => {
    const res = createIngestionKey(source);
    if (res) {
      setOnceSecret(res.rawKey);
      setCopied(false);
    }
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Ingestion keys"
        engineTag="Key Management"
        description="Environment-scoped, write-only credentials. Raw secrets are displayed once at creation and stored solely as keyed cryptographic hashes."
        action={
          <div className="flex items-center gap-2">
            <select
              aria-label="Key source type"
              value={source}
              onChange={(e) => setSource(e.target.value as "browser_sdk" | "server_sdk" | "server_api")}
              className="rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs font-medium text-[#344054]"
            >
              <option value="browser_sdk">Browser SDK</option>
              <option value="server_sdk">Server SDK</option>
              <option value="server_api">Server HTTP API</option>
            </select>
            <button
              type="button"
              onClick={handleCreate}
              disabled={!canManage}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} />
              {canManage ? `Create ${environment} key` : `Restricted (${role})`}
            </button>
          </div>
        }
      />

      {onceSecret && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-[#FFFAEB] p-5 text-[#B54708]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-bold text-[#101828]">Copy your ingestion key now — it will never be shown again</p>
                <p className="mt-1 text-xs text-[#475467]">
                  Bound strictly to <strong>{activeProduct.name}</strong> ({environment}) · ingestion-only scope.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOnceSecret(null)}
              className="text-xs font-semibold text-[#344054] hover:underline"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5">
            <code className="font-mono text-xs font-semibold text-[#061125] break-all">{onceSecret}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(onceSecret);
                setCopied(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#061125] px-3 py-1.5 text-xs font-semibold text-white"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy secret"}
            </button>
          </div>
        </div>
      )}

      <section className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
          <div className="flex items-center gap-2">
            <KeyRound size={16} className="text-[#0753BE]" />
            <h2 className="text-sm font-bold text-[#061125]">Key metadata register</h2>
          </div>
          <span className="text-xs text-[#667085]">{keys.length} key(s)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              <tr>
                <th className="px-5 py-3">Key Prefix</th>
                <th className="px-5 py-3">Environment</th>
                <th className="px-5 py-3">Source</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3">Last Rotated / Revoked</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {keys.map((k) => (
                <tr key={k.id} className="hover:bg-[#F7F9FC]">
                  <td className="px-5 py-3.5 font-mono font-semibold text-[#061125]">{k.key_prefix}••••••••</td>
                  <td className="px-5 py-3.5">
                    <EnvironmentBadge kind={k.environment_kind} />
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[#344054]">{k.source}</td>
                  <td className="px-5 py-3.5">
                    <StatusPill label={k.status === "active" ? "Active" : "Revoked"} tone={k.status === "active" ? "success" : "danger"} />
                  </td>
                  <td className="px-5 py-3.5 text-[#475467] tabular-nums">{new Date(k.created_at).toLocaleDateString()}</td>
                  <td className="px-5 py-3.5 text-[#475467] tabular-nums">
                    {k.revoked_at
                      ? `Revoked ${new Date(k.revoked_at).toLocaleDateString()}`
                      : k.last_rotated_at
                      ? `Rotated ${new Date(k.last_rotated_at).toLocaleDateString()}`
                      : "Never rotated"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {k.status === "active" && canManage ? (
                      <button
                        type="button"
                        onClick={() => setRevokeTarget(k.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-[#FEF3F2] px-2.5 py-1 text-[11px] font-semibold text-[#B42318] hover:bg-red-100"
                      >
                        <Trash2 size={12} />
                        Revoke
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#98A2B3]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={revokeTarget !== null}
        title="Revoke ingestion key"
        description="This ingestion key will immediately stop accepting events and return 401 INVALID_INGESTION_KEY."
        impactSummary="Any client or server emitter still using this secret will drop telemetry until rotated."
        confirmLabel="Revoke key immediately"
        destructive
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) revokeIngestionKey(revokeTarget);
          setRevokeTarget(null);
        }}
      />
    </WorkspaceShell>
  );
}
