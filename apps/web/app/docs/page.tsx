"use client";

import { useState } from "react";
import { Check, Copy, Code2 } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";

const SDK_SNIPPET = `import { MetricHawkClient } from "@metrichawk/sdk";

const metrichawk = new MetricHawkClient({
  ingestionUrl: process.env.NEXT_PUBLIC_API_BASE_URL!,
  writeKey: process.env.NEXT_PUBLIC_METRICHAWK_WRITE_KEY!,
  platform: "web",
  batchSize: 20,
  maxRetries: 8,
});

// Fail-closed: collection stays disabled until host consent is granted
metrichawk.setConsent({ analytics: true });

// Link pseudonymous host user ID (never email, phone, or raw name)
metrichawk.identify("usr_7d6b2a");

await metrichawk.track("analysis_results_viewed", {
  analysis_type: "funnel_audit",
  result_category: "actionable",
}, 1);

await metrichawk.flush();`;

const ENVELOPE_SNIPPET = `{
  "events": [
    {
      "event_id": "8f4d0f3e-4ac8-4b99-a99e-4b3e45b1b850",
      "event_name": "first_analysis_completed",
      "event_version": 2,
      "occurred_at": "2026-12-05T10:20:00Z",
      "anonymous_id": "anon_8f4d0f3e",
      "user_id": "usr_7d6b2a",
      "session_id": "ses_31a2c9",
      "event_properties": {
        "analysis_type": "funnel_audit",
        "status": "completed",
        "duration_bucket": "30_60s",
        "model_tier": "standard"
      },
      "context": { "sdk_version": "0.2.0", "platform": "web" },
      "consent": { "analytics": true }
    }
  ]
}`;

export default function DocsPage() {
  const [copied, setCopied] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="Developer Reference"
        title="MetricHawk Developer Documentation"
        description={
          <>
            Reference specification for{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm text-[#7DD3FC]">
              @metrichawk/sdk
            </code>
            , the canonical event envelope, ingestion API contracts, and deterministic retry rules.
          </>
        }
        actions={[
          { href: "/app/integrations", label: "Generate ingestion key", variant: "primary" },
          { href: "/integrations", label: "Integration matrix", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] space-y-8 px-5 py-12 md:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#061125]">
                <Code2 size={16} className="text-[#0753BE]" />
                TypeScript SDK Quick Start
              </div>
              <button
                type="button"
                onClick={() => copyText("sdk", SDK_SNIPPET)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] px-2.5 py-1 text-xs font-medium text-[#344054] hover:bg-[#F7F9FC]"
              >
                {copied === "sdk" ? <Check size={13} className="text-[#15803D]" /> : <Copy size={13} />}
                {copied === "sdk" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto bg-[#060F23] p-5 font-mono text-xs leading-6 text-[#F2F4F7]">
              <code>{SDK_SNIPPET}</code>
            </pre>
          </div>

          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-5 py-3.5">
              <span className="text-sm font-bold text-[#061125]">Canonical Event Envelope (JSON)</span>
              <button
                type="button"
                onClick={() => copyText("env", ENVELOPE_SNIPPET)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] px-2.5 py-1 text-xs font-medium text-[#344054] hover:bg-[#F7F9FC]"
              >
                {copied === "env" ? <Check size={13} className="text-[#15803D]" /> : <Copy size={13} />}
                {copied === "env" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto bg-[#060F23] p-5 font-mono text-xs leading-6 text-[#F2F4F7]">
              <code>{ENVELOPE_SNIPPET}</code>
            </pre>
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="border-b border-[#E4E7EC] px-6 py-4">
            <h2 className="font-display text-base font-bold text-[#061125]">API Error Codes &amp; SDK Retry Policy</h2>
            <p className="mt-1 text-xs text-[#667085]">
              Retry defaults: 500 ms base, exponential growth capped at 30 seconds, ±20% jitter, max 8 attempts / 15 minutes in volatile browser memory.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-6 py-3.5">HTTP / Code</th>
                  <th className="px-6 py-3.5">Meaning</th>
                  <th className="px-6 py-3.5">Client / SDK Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-[#344054]">
                <tr>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#B42318]">400 INVALID_ENVELOPE</td>
                  <td className="px-6 py-3.5">Malformed or missing required envelope fields.</td>
                  <td className="px-6 py-3.5">Do not retry unchanged; fix payload structure.</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#B42318]">401 INVALID_INGESTION_KEY</td>
                  <td className="px-6 py-3.5">Key invalid, revoked, or mismatched environment.</td>
                  <td className="px-6 py-3.5">Do not retry; verify environment key scope.</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#B54708]">413 PAYLOAD_TOO_LARGE</td>
                  <td className="px-6 py-3.5">Exceeds 100 events, 256 KB request, or 16 KB/event cap.</td>
                  <td className="px-6 py-3.5">Split batch; do not retry unchanged.</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#B42318]">422 SCHEMA_VALIDATION_FAILED</td>
                  <td className="px-6 py-3.5">Missing required property, type conflict, or forbidden PII key.</td>
                  <td className="px-6 py-3.5">Inspect Event Quality Centre; repair emitter or contract.</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#175CD3]">429 RATE_LIMITED</td>
                  <td className="px-6 py-3.5">Per-key or shared Redis rate quota reached.</td>
                  <td className="px-6 py-3.5">Respect Retry-After header; keep identical event_id.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
