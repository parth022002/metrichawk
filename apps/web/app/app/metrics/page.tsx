"use client";

import { useState } from "react";
import { BookOpenCheck, CheckCircle2, GitBranch, HelpCircle, Plus, X } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { AnalyticalQualityBadge, DataMaturityBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import type { MetricContractRecord } from "@/lib/types";

export default function MetricRegistryPage() {
  const { metrics, role, addMetricContract, approveMetricContract } = useWorkspace();
  const [selected, setSelected] = useState<MetricContractRecord | null>(metrics[0] ?? null);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [owner, setOwner] = useState("");
  const [question, setQuestion] = useState("");
  const [numerator, setNumerator] = useState("");
  const [denominator, setDenominator] = useState("");
  const [eligibility, setEligibility] = useState("Adult non-internal users in active environment");
  const [windowSpec, setWindowSpec] = useState("7 days");
  const [requiredEvents, setRequiredEvents] = useState("signup_completed, first_analysis_completed");
  const [limitations, setLimitations] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const canDraft = role !== "read_only";
  const canApprove = role === "owner" || role === "admin";

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !/^[a-z0-9_]+$/.test(slug.trim()) || !owner.trim() || !question.trim() || !numerator.trim() || !denominator.trim() || !limitations.trim()) {
      setFormError("All contract fields (including owner, numerator, denominator, and known limitations) are mandatory.");
      return;
    }
    addMetricContract({
      slug: slug.trim(),
      name: name.trim(),
      category: "Activation",
      owner: owner.trim(),
      business_question: question.trim(),
      unit: "%",
      unit_of_analysis: "user",
      numerator_definition: numerator.trim(),
      denominator_definition: denominator.trim(),
      eligible_population: eligibility.trim(),
      exclusions: "Internal QA and synthetic smoke accounts",
      window_spec: windowSpec.trim(),
      timezone_policy: "UTC persisted; workspace display timezone",
      maturity_policy: "Observation window + 24h late grace",
      required_events: requiredEvents.split(",").map((s) => s.trim()).filter(Boolean),
      known_limitations: limitations.trim(),
    });
    setShowCreate(false);
    setName("");
    setSlug("");
    setQuestion("");
    setNumerator("");
    setDenominator("");
    setLimitations("");
    setFormError(null);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Metric Contract Registry"
        engineTag="Canonical Contracts"
        description="One canonical, versioned definition per KPI—reused identically across Product Health, Funnels, Cohorts, Experiments, and Exports."
        action={
          <button
            type="button"
            disabled={!canDraft}
            onClick={() => setShowCreate((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
          >
            <Plus size={14} />
            New metric contract
          </button>
        }
      />

      {showCreate && (
        <section className="surface-card mb-6 p-5">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
            <h2 className="text-sm font-bold text-[#061125]">Draft 11-field Metric Contract</h2>
            <button type="button" onClick={() => setShowCreate(false)} className="text-[#667085]">
              <X size={16} />
            </button>
          </div>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Metric name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Roadmap creation rate" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Machine slug (snake_case) *</label>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="roadmap_creation_rate" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Named owner *</label>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Product Lead" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Required events (comma-separated) *</label>
              <input value={requiredEvents} onChange={(e) => setRequiredEvents(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono text-xs" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#344054]">Business question *</label>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What decision does this KPI answer?" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Numerator definition *</label>
              <textarea rows={2} value={numerator} onChange={(e) => setNumerator(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Denominator & eligibility *</label>
              <textarea rows={2} value={denominator} onChange={(e) => setDenominator(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Eligible population</label>
              <input value={eligibility} onChange={(e) => setEligibility(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#344054]">Observation window</label>
              <input value={windowSpec} onChange={(e) => setWindowSpec(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#344054]">Known limitations & caveats *</label>
              <input value={limitations} onChange={(e) => setLimitations(e.target.value)} placeholder="Explicit blind spots, late-arrival rules, or eligibility caveats" className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 text-xs" />
            </div>
            {formError && <p className="md:col-span-2 text-xs font-semibold text-[#B42318]">{formError}</p>}
            <div className="md:col-span-2 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-[#E4E7EC] px-3.5 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white">
                Save draft contract
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <BookOpenCheck size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Canonical KPI contracts ({metrics.length})</h2>
            </div>
            <span className="text-xs text-[#667085]">Governance status ≠ Data maturity</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Metric</th>
                  <th className="px-4 py-3">Ver</th>
                  <th className="px-4 py-3">Governance</th>
                  <th className="px-4 py-3">Quality</th>
                  <th className="px-4 py-3 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {metrics.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelected(m)}
                    className={`cursor-pointer transition ${selected?.id === m.id ? "bg-[#EFF8FF]" : "hover:bg-[#F7F9FC]"}`}
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#061125]">{m.name}</p>
                      <p className="font-mono text-[11px] text-[#667085]">
                        {m.slug} · {m.owner}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono">v{m.version}</td>
                    <td className="px-4 py-3.5">
                      <StatusPill
                        label={m.status}
                        tone={m.status === "approved" ? "success" : m.status === "draft" ? "neutral" : "warning"}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <AnalyticalQualityBadge state={m.quality} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#061125] tabular-nums">
                      {m.current_value !== null ? `${m.current_value}${m.unit === "%" ? "%" : ` ${m.unit}`}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selected && (
          <aside className="surface-card space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E4E7EC] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <HelpCircle size={16} className="text-[#0753BE]" />
                  <h2 className="text-base font-bold text-[#061125]">
                    {selected.name} · v{selected.version}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#475467]">{selected.business_question}</p>
              </div>
              <DataMaturityBadge state={selected.maturity} />
            </div>

            {selected.status === "draft" && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-[#EFF8FF] p-3 text-xs text-[#175CD3]">
                <span>Draft contracts cannot be selected as an Experiment primary metric.</span>
                <button
                  type="button"
                  disabled={!canApprove}
                  onClick={() => {
                    approveMetricContract(selected.id);
                    setSelected({ ...selected, status: "approved" });
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#0753BE] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                >
                  <CheckCircle2 size={13} />
                  {canApprove ? "Approve v1" : "Owner/Admin only"}
                </button>
              </div>
            )}

            <dl className="space-y-2.5 text-xs">
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <dt className="font-semibold text-[#101828]">Numerator ({selected.unit_of_analysis}s)</dt>
                <dd className="mt-0.5 text-[#344054]">{selected.numerator_definition}</dd>
              </div>
              <div className="rounded-lg bg-[#F7F9FC] p-3">
                <dt className="font-semibold text-[#101828]">Denominator & Eligibility</dt>
                <dd className="mt-0.5 text-[#344054]">{selected.denominator_definition}</dd>
                <dd className="mt-1 text-[11px] text-[#667085]">Exclusions: {selected.exclusions}</dd>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E4E7EC] p-3">
                  <dt className="font-semibold text-[#101828]">Window & Timezone</dt>
                  <dd className="mt-0.5 text-[#475467]">{selected.window_spec}</dd>
                  <dd className="mt-0.5 text-[11px] text-[#667085]">{selected.timezone_policy}</dd>
                </div>
                <div className="rounded-lg border border-[#E4E7EC] p-3">
                  <dt className="font-semibold text-[#101828]">Maturity Policy</dt>
                  <dd className="mt-0.5 text-[#475467]">{selected.maturity_policy}</dd>
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-[#FFFAEB] p-3">
                <dt className="font-semibold text-[#B54708]">Known Limitations</dt>
                <dd className="mt-0.5 text-[#344054]">{selected.known_limitations}</dd>
              </div>
            </dl>

            <div className="border-t border-[#E4E7EC] pt-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-[#061125]">
                <GitBranch size={14} className="text-[#4740D9]" />
                Contract Lineage & Reuse
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.required_events.map((ev) => (
                  <span key={ev} className="rounded bg-[#F2F4F7] px-2 py-0.5 font-mono text-[11px] text-[#344054]">
                    event:{ev}
                  </span>
                ))}
                {selected.used_in_surfaces.map((surf) => (
                  <span key={surf} className="rounded bg-[#EFF8FF] px-2 py-0.5 text-[11px] font-medium text-[#175CD3]">
                    {surf}
                  </span>
                ))}
                {selected.used_in_experiments.map((expId) => (
                  <span key={expId} className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-[#392AA2]">
                    {expId}
                  </span>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </WorkspaceShell>
  );
}
