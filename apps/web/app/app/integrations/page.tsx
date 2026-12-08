"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Code2, Copy, Play, ShieldAlert, AlertTriangle } from "lucide-react";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";

const INSTALL_SNIPPET = `npm install @metrichawk/sdk

import { MetricHawkClient } from "@metrichawk/sdk";

const client = new MetricHawkClient({
  ingestionUrl: "https://api.metrichawk.local",
  writeKey: "YOUR_ENVIRONMENT_SCOPED_WRITE_KEY",
});

client.setConsent({ analytics: true });
await client.track("first_analysis_completed", {
  analysis_type: "funnel_audit",
  status: "completed",
  duration_bucket: "30_60s",
  model_tier: "standard",
}, 2);
await client.flush();`;

export default function IntegrationsSetupPage() {
  const { activeProduct, environment, keys, simulateSmokeTest } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const [smokeResult, setSmokeResult] = useState<{
    status: "accepted" | "duplicate" | "rejected";
    code: string;
    message: string;
  } | null>(null);
  const [smokePassed, setSmokePassed] = useState(false);

  const activeEnvKeys = keys.filter((k) => k.environment_kind === environment && k.status === "active");

  const runTest = (scenario: "valid" | "duplicate" | "missing_property" | "pii_blocked" | "unknown_event") => {
    const res = simulateSmokeTest(scenario);
    setSmokeResult(res);
    if (res.status === "accepted") setSmokePassed(true);
  };

  return (
    <WorkspaceShell>
      <PageHeader
        title="Integration setup & smoke test"
        engineTag="SDK & Smoke Test"
        description="Connect your host product explicitly via @metrichawk/sdk or server HTTP ingestion, then verify live schema validation before marking connected."
        action={
          <StatusPill
            label={smokePassed ? "Smoke test verified" : "Awaiting verified smoke test"}
            tone={smokePassed ? "success" : "warning"}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Steps & SDK Code */}
        <div className="space-y-6">
          <section className="surface-card p-5">
            <h2 className="text-sm font-bold text-[#061125]">5-step host onboarding checklist</h2>
            <ol className="mt-4 space-y-3 text-xs">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] font-bold text-[#0753BE]">1</span>
                <div>
                  <p className="font-semibold text-[#061125]">Confirm scope: {activeProduct.name} / {environment}</p>
                  <p className="text-[#667085]">Ingestion keys never allow cross-environment writes.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] font-bold text-[#0753BE]">2</span>
                <div>
                  <p className="font-semibold text-[#061125]">
                    Provision an environment-scoped ingestion key ({activeEnvKeys.length} active)
                  </p>
                  <Link href="/app/keys" className="font-semibold text-[#0753BE] hover:underline">
                    Manage ingestion keys →
                  </Link>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] font-bold text-[#0753BE]">3</span>
                <div>
                  <p className="font-semibold text-[#061125]">Approve event schemas in Event Dictionary</p>
                  <p className="text-[#667085]">Only explicit allow-listed schemas are accepted in staging/production.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] font-bold text-[#0753BE]">4</span>
                <div>
                  <p className="font-semibold text-[#061125]">Install typed SDK with fail-closed consent</p>
                  <p className="text-[#667085]">Do not enable DOM autocapture or send raw user documents.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF8FF] font-bold text-[#0753BE]">5</span>
                <div>
                  <p className="font-semibold text-[#061125]">Verify smoke test receipt & inspect Event Quality Centre</p>
                </div>
              </li>
            </ol>
          </section>

          <section className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#061125]">
                <Code2 size={15} className="text-[#0753BE]" />
                @metrichawk/sdk snippet
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(INSTALL_SNIPPET);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] px-2.5 py-1 text-xs font-medium text-[#344054] hover:bg-[#F7F9FC]"
              >
                {copied ? <Check size={12} className="text-[#15803D]" /> : <Copy size={12} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto bg-[#060F23] p-4 font-mono text-[11px] leading-5 text-[#F2F4F7]">
              <code>{INSTALL_SNIPPET}</code>
            </pre>
          </section>
        </div>

        {/* Interactive Smoke Test Console */}
        <section className="surface-card flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#061125]">Interactive Smoke-Test Console</h2>
              <StatusPill label="Deterministic Sandbox" tone="violet" />
            </div>
            <p className="mt-1.5 text-xs leading-5 text-[#475467]">
              Fire simulated ingestion batches against the validation & PII quarantine rules. Rejected or duplicate
              events immediately log into the Event Quality Centre and Audit Trail.
            </p>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => runTest("valid")}
                className="flex w-full items-center justify-between rounded-lg border border-emerald-200 bg-[#ECFDF3] px-4 py-2.5 text-left text-xs font-semibold text-[#15803D] hover:bg-emerald-100/70"
              >
                <span>1. Send valid event (first_analysis_completed v2)</span>
                <Play size={14} />
              </button>

              <button
                type="button"
                onClick={() => runTest("duplicate")}
                className="flex w-full items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-4 py-2.5 text-left text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7]"
              >
                <span>2. Replay identical event_id (idempotent retry)</span>
                <Play size={14} />
              </button>

              <button
                type="button"
                onClick={() => runTest("missing_property")}
                className="flex w-full items-center justify-between rounded-lg border border-amber-200 bg-[#FFFAEB] px-4 py-2.5 text-left text-xs font-semibold text-[#B54708] hover:bg-amber-100/60"
              >
                <span>3. Omit required field model_tier (422 Missing Property)</span>
                <Play size={14} />
              </button>

              <button
                type="button"
                onClick={() => runTest("pii_blocked")}
                className="flex w-full items-center justify-between rounded-lg border border-red-200 bg-[#FEF3F2] px-4 py-2.5 text-left text-xs font-semibold text-[#B42318] hover:bg-red-100/60"
              >
                <span>4. Inject forbidden PII key (Quarantine & Redact)</span>
                <Play size={14} />
              </button>

              <button
                type="button"
                onClick={() => runTest("unknown_event")}
                className="flex w-full items-center justify-between rounded-lg border border-[#E4E7EC] bg-white px-4 py-2.5 text-left text-xs font-semibold text-[#344054] hover:bg-[#F7F9FC]"
              >
                <span>5. Send unapproved event name (422 Unknown Schema)</span>
                <Play size={14} />
              </button>
            </div>

            {smokeResult && (
              <div
                className={`mt-5 rounded-xl border p-4 text-xs ${
                  smokeResult.status === "accepted"
                    ? "border-emerald-200 bg-[#ECFDF3] text-[#15803D]"
                    : smokeResult.status === "duplicate"
                    ? "border-blue-200 bg-[#EFF8FF] text-[#175CD3]"
                    : "border-red-200 bg-[#FEF3F2] text-[#B42318]"
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {smokeResult.status === "accepted" ? (
                    <CheckCircle2 size={15} />
                  ) : smokeResult.status === "duplicate" ? (
                    <AlertTriangle size={15} />
                  ) : (
                    <ShieldAlert size={15} />
                  )}
                  <span className="font-mono uppercase">
                    {smokeResult.status} · {smokeResult.code}
                  </span>
                </div>
                <p className="mt-1.5 leading-5">{smokeResult.message}</p>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#E4E7EC] pt-4 text-xs">
            <span className="text-[#667085]">Inspect live results in Event Quality Centre</span>
            <Link href="/app/events/quality" className="font-semibold text-[#0753BE] hover:underline">
              Open diagnostics →
            </Link>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
