"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, ShieldAlert, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { compileHawkVerifyAI, computeHawkGateITT, runHawkGuardSRMPlus } from "@/lib/algorithms/engines";
import type { DecisionAction } from "@/lib/types";

export default function DecisionRecordsPage() {
  const { experiments, decisions, role, saveDecisionRecord } = useWorkspace();
  const [selectedExpId, setSelectedExpId] = useState(experiments[0]?.id ?? "");
  const [decisionAction, setDecisionAction] = useState<DecisionAction>("ship");
  const [ownerId, setOwnerId] = useState("usr_pm_mehta");
  const [followUpDate, setFollowUpDate] = useState("2026-12-20");
  const [expectedOutcome, setExpectedOutcome] = useState("");
  const [humanReviewed, setHumanReviewed] = useState(false);

  const experiment = experiments.find((e) => e.id === selectedExpId) ?? experiments[0];
  const srm = useMemo(() => (experiment ? runHawkGuardSRMPlus(experiment) : null), [experiment]);
  const itt = useMemo(() => (experiment ? computeHawkGateITT(experiment) : null), [experiment]);

  const initialDraft = useMemo(() => {
    if (!experiment || !itt || !srm) return "";
    if (srm.overallPreflight === "BLOCKED") {
      return `Interpretation for ${experiment.name} is blocked because HawkGuard-SRM++ detected temporal SRM and ${itt.contaminationRatePct}% cross-variant contamination. Recommend stopping and fixing instrumentation before relaunch.`;
    }
    return `For ${experiment.name}, ITT 7-day activation moved from ${itt.ittControlRatePct}% (${itt.controlAssigned} assigned) to ${itt.ittTreatmentRatePct}% (${itt.treatmentAssigned} assigned), an absolute change of ${itt.ittAbsoluteLiftPp} pp (95% CI [${itt.ittCi95LowPp}, ${itt.ittCi95HighPp}], p=${itt.ittPValue}).`;
  }, [experiment, itt, srm]);

  const [draftText, setDraftText] = useState(initialDraft);

  const verification = useMemo(() => {
    if (!experiment || !itt || !srm) return null;
    return compileHawkVerifyAI(draftText || initialDraft, experiment, itt, srm.overallPreflight);
  }, [draftText, experiment, initialDraft, itt, srm]);

  const canSave = role !== "read_only" && humanReviewed && Boolean(verification?.overallVerified);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!experiment || !canSave) return;
    saveDecisionRecord({
      experiment_id: experiment.id,
      decision: decisionAction,
      rationale: draftText || initialDraft,
      expected_outcome: expectedOutcome.trim() || "Monitor post-decision cohorts over 14 days.",
      caveats: [
        `Linked to ${experiment.analysis_run_id} (metric v${experiment.primary_metric_version})`,
        `Verified by HawkVerify-AI numeric reconciler`,
      ],
      owner_user_id: ownerId,
      follow_up_at: followUpDate,
    });
    setHumanReviewed(false);
    setExpectedOutcome("");
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Decision Records"
        engineTag="HawkVerify-AI"
        description="Append-only human decisions tied to exact analysis run IDs, metric versions, caveats, and deterministic AI claim verification."
      />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        {/* Left: AI Brief Compiler & Decision Form */}
        <section className="surface-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-4">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[#4740D9]" />
              <h2 className="text-sm font-bold text-[#061125]">HawkVerify-AI Decision Brief Composer</h2>
            </div>
            <StatusPill label="Read-only over aggregate runs" tone="violet" />
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Experiment & Run</label>
                <select
                  value={experiment?.id ?? ""}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedExpId(nextId);
                    const nextExp = experiments.find((x) => x.id === nextId);
                    if (nextExp) {
                      const nextItt = computeHawkGateITT(nextExp);
                      const nextSrm = runHawkGuardSRMPlus(nextExp);
                      setDraftText(
                        nextSrm.overallPreflight === "BLOCKED"
                          ? `Interpretation for ${nextExp.name} is blocked because HawkGuard-SRM++ detected temporal SRM and ${nextItt.contaminationRatePct}% cross-variant contamination. Recommend stopping and fixing instrumentation.`
                          : `For ${nextExp.name}, ITT rate moved from ${nextItt.ittControlRatePct}% (${nextItt.controlAssigned} assigned) to ${nextItt.ittTreatmentRatePct}% (${nextItt.treatmentAssigned} assigned), a lift of ${nextItt.ittAbsoluteLiftPp} pp (95% CI [${nextItt.ittCi95LowPp}, ${nextItt.ittCi95HighPp}], p=${nextItt.ittPValue}).`
                      );
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 font-medium"
                >
                  {experiments.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.analysis_run_id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Decision Vocabulary</label>
                <select
                  value={decisionAction}
                  onChange={(e) => setDecisionAction(e.target.value as DecisionAction)}
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 font-semibold uppercase"
                >
                  <option value="ship">ship</option>
                  <option value="iterate">iterate</option>
                  <option value="stop">stop</option>
                  <option value="continue">continue</option>
                  <option value="inconclusive">inconclusive</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#344054]">Rationale / AI-assisted draft (editable)</label>
                <button
                  type="button"
                  onClick={() => setDraftText((prev) => `${prev} Claiming 99.4% statistically significant winner!`)}
                  className="text-[11px] font-semibold text-[#B42318] hover:underline"
                >
                  Test hallucination guard
                </button>
              </div>
              <textarea
                rows={4}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] p-3 text-xs leading-5 text-[#101828]"
              />
            </div>

            {/* Real-time Claim Graph Verification */}
            {verification && (
              <div
                className={`rounded-xl border p-3.5 ${
                  verification.overallVerified
                    ? "border-emerald-200 bg-[#ECFDF3]"
                    : "border-red-300 bg-[#FEF3F2]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#061125]">
                    {verification.overallVerified ? (
                      <CheckCircle2 size={14} className="text-[#15803D]" />
                    ) : (
                      <ShieldAlert size={14} className="text-[#B42318]" />
                    )}
                    HawkVerify-AI Claim Graph ({verification.claims.length} sentence(s))
                  </span>
                  <StatusPill
                    label={verification.overallVerified ? "100% Reconciled" : "Blocked Claim(s)"}
                    tone={verification.overallVerified ? "success" : "danger"}
                  />
                </div>
                <div className="mt-2.5 space-y-2">
                  {verification.claims.map((c) => (
                    <div key={c.id} className="rounded-lg border border-[#E4E7EC] bg-white p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#667085]">{c.sourceTag}</span>
                        <StatusPill label={c.status} tone={c.status === "VERIFIED" ? "success" : "danger"} />
                      </div>
                      <p className="mt-1 text-[#101828]">{c.statement}</p>
                      {c.unmatchedNumbers.length > 0 && (
                        <p className="mt-1 font-semibold text-[#B42318]">
                          Unmatched / fabricated number(s): {c.unmatchedNumbers.join(", ")}
                        </p>
                      )}
                      {c.prohibitedLanguageFound.length > 0 && (
                        <p className="mt-1 font-semibold text-[#B42318]">
                          Prohibited winner/causal phrase: {c.prohibitedLanguageFound.join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Follow-up owner</label>
                <input value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Follow-up review date</label>
                <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#344054]">Expected post-decision outcome</label>
                <input value={expectedOutcome} onChange={(e) => setExpectedOutcome(e.target.value)} placeholder="Metric and observation window to verify post-launch..." className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2" />
              </div>
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3">
              <input
                type="checkbox"
                checked={humanReviewed}
                onChange={(e) => setHumanReviewed(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-[11px] leading-4 text-[#344054]">
                I confirm I have inspected the preflight checks, caveats, and linked analysis run ID. MetricHawk never ships variants autonomously.
              </span>
            </label>

            <button
              type="submit"
              disabled={!canSave}
              className="w-full rounded-lg bg-[#0753BE] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {role === "read_only"
                ? "Read-only role cannot save decisions"
                : !verification?.overallVerified
                ? "Resolve blocked claims before saving"
                : "Sign & save evidence-linked decision"}
            </button>
          </form>
        </section>

        {/* Right: Append-Only Decision History */}
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck size={16} className="text-[#0753BE]" />
              <h2 className="text-sm font-bold text-[#061125]">Saved decision records ({decisions.length})</h2>
            </div>
            <span className="text-xs text-[#667085]">Append-only history</span>
          </div>

          <div className="divide-y divide-[#E4E7EC]">
            {decisions.map((rec) => (
              <article key={rec.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill
                      label={rec.decision.toUpperCase()}
                      tone={rec.decision === "ship" ? "success" : rec.decision === "stop" ? "danger" : "warning"}
                    />
                    <span className="text-xs font-bold text-[#061125]">{rec.experiment_name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#667085]">rev {rec.revision}</span>
                </div>

                <p className="mt-2.5 text-xs leading-5 text-[#344054]">{rec.rationale}</p>

                <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px] text-[#475467]">
                  <span className="rounded bg-[#F2F4F7] px-2 py-0.5">{rec.analysis_run_id}</span>
                  <span className="rounded bg-[#F2F4F7] px-2 py-0.5">metric v{rec.metric_version}</span>
                  <span className="rounded bg-[#F2F4F7] px-2 py-0.5">{rec.filters_hash}</span>
                </div>

                <p className="mt-2.5 text-[11px] text-[#667085]">
                  Approver: <strong>{rec.approver_user_id}</strong> · Follow-up owner: <strong>{rec.owner_user_id}</strong> · Due {rec.follow_up_at}
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
