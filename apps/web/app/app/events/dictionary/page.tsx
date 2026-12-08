"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, FileCode2, GitCompare, Lock, Search } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { SchemaLifecycleBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { computeSchemaStructuralDiff } from "@/lib/algorithms/engines";
import type { EventSchemaContract } from "@/lib/types";

export default function EventDictionaryPage() {
  const { schemas, role, transitionSchemaStatus } = useWorkspace();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(schemas[1]?.id ?? schemas[0]?.id ?? "");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schemas.filter(
      (s) =>
        !q ||
        s.event_name.toLowerCase().includes(q) ||
        s.display_name.toLowerCase().includes(q) ||
        s.owner.toLowerCase().includes(q)
    );
  }, [schemas, search]);

  const selected: EventSchemaContract | undefined =
    schemas.find((s) => s.id === selectedId) ?? filtered[0];

  const structuralDiff = useMemo(() => {
    if (!selected?.previousVersionProperties) return null;
    return computeSchemaStructuralDiff(selected);
  }, [selected]);

  const canApprove = role === "owner" || role === "admin";

  return (
    <WorkspaceShell>
      <PageHeader
        title="Event Dictionary & Schema Diff"
        engineTag="HawkTrace Diff"
        description="Canonical versioned event contracts with strict PII allow-lists, lifecycle governance, and breaking-change diff analysis."
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[260px] flex-1">
          <Search size={14} className="absolute left-3 top-2.5 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event_name, display name, or owner..."
            className="w-full rounded-lg border border-[#E4E7EC] bg-white py-2 pl-8 pr-3 text-xs text-[#101828]"
          />
        </div>
        <span className="text-xs text-[#667085]">{filtered.length} schema contract(s)</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <section className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Event Name</th>
                  <th className="px-4 py-3">Ver</th>
                  <th className="px-4 py-3">Lifecycle</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">7d Vol</th>
                  <th className="px-4 py-3 text-right">Invalid %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {filtered.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    className={`cursor-pointer transition ${
                      selected?.id === s.id ? "bg-[#EFF8FF]" : "hover:bg-[#F7F9FC]"
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-mono font-semibold text-[#061125]">{s.event_name}</p>
                      <p className="mt-0.5 text-[11px] text-[#667085]">{s.owner}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono">v{s.version}</td>
                    <td className="px-4 py-3.5">
                      <SchemaLifecycleBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[#475467]">{s.source}</td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                      {s.observedVolume7d.toLocaleString()}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-semibold tabular-nums ${
                        s.invalidRatePct > 0 ? "text-[#B42318]" : "text-[#15803D]"
                      }`}
                    >
                      {s.invalidRatePct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selected && (
          <section className="surface-card space-y-5 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E7EC] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileCode2 size={16} className="text-[#0753BE]" />
                  <h2 className="font-mono text-base font-bold text-[#061125]">
                    {selected.event_name} · v{selected.version}
                  </h2>
                </div>
                <p className="mt-1 text-xs leading-5 text-[#475467]">{selected.description}</p>
                <p className="mt-1.5 text-[11px] text-[#667085]">
                  Owner: <strong className="text-[#101828]">{selected.owner}</strong> · Change note: {selected.changeNote}
                </p>
              </div>
              <SchemaLifecycleBadge status={selected.status} />
            </div>

            {/* Lifecycle Governance Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {selected.status !== "approved" && (
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => transitionSchemaStatus(selected.id, "approved")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
                >
                  <CheckCircle2 size={13} />
                  {canApprove ? "Approve & freeze schema" : `Approval requires Owner/Admin (${role})`}
                </button>
              )}
              {selected.status === "approved" && (
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => transitionSchemaStatus(selected.id, "deprecated")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FFFAEB] px-3 py-1.5 text-xs font-semibold text-[#B54708] disabled:opacity-50"
                >
                  Deprecate version
                </button>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] text-[#667085]">
                <Lock size={12} /> Approved schemas are immutable
              </span>
            </div>

            {/* Allowed Properties Table */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#667085]">
                Allow-listed properties ({selected.properties.length}) · additionalProperties=false
              </h3>
              <div className="mt-2 overflow-x-auto rounded-lg border border-[#E4E7EC]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[10px] uppercase tracking-wider text-[#667085]">
                    <tr>
                      <th className="px-3 py-2">Property</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">PII Class</th>
                      <th className="px-3 py-2">Example</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {selected.properties.map((p) => (
                      <tr key={p.name}>
                        <td className="px-3 py-2 font-mono font-semibold text-[#061125]">
                          {p.name}
                          {p.required && <span className="ml-1 text-[#B42318]">*</span>}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#344054]">
                          {p.allowedValues ? `enum(${p.allowedValues.join("|")})` : p.type}
                        </td>
                        <td className="px-3 py-2">
                          <StatusPill label={p.piiClass} tone="info" />
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#667085]">{p.example}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Structural Version Diff */}
            {structuralDiff && (
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#061125]">
                  <GitCompare size={15} className="text-[#4740D9]" />
                  Structural Version Diff (v{selected.version - 1} → v{selected.version})
                </div>
                <div className="mt-2.5 space-y-2">
                  {structuralDiff.map((d) => (
                    <div key={d.property} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#061125]">{d.property}</span>
                        <p className="text-[11px] text-[#667085]">{d.detail}</p>
                      </div>
                      <StatusPill
                        label={d.breaking ? `BREAKING (${d.changeType})` : d.changeType}
                        tone={d.breaking ? "danger" : d.changeType === "UNCHANGED" ? "neutral" : "success"}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </WorkspaceShell>
  );
}
