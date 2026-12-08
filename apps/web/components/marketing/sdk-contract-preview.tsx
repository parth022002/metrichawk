"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

const TS_SNIPPET = `import { MetricHawkClient } from "@metrichawk/sdk";

const metrichawk = new MetricHawkClient({
  ingestionUrl: process.env.NEXT_PUBLIC_API_BASE_URL!,
  writeKey: process.env.NEXT_PUBLIC_METRICHAWK_WRITE_KEY!,
  platform: "web",
});

// Fail-closed until host consent is granted
metrichawk.setConsent({ analytics: true });
metrichawk.identify("usr_7d6b2a");

// Validated against approved v2 schema before ingestion
await metrichawk.track("first_analysis_completed", {
  model_tier: "pro",
  duration_bucket: "30_60s",
  chart_type: "cohort_retention",
}, 2);`;

const CONTRACT_SNIPPET = `{
  "slug": "activation_7d",
  "version": 1,
  "owner": "growth-engineering",
  "numerator": "COUNT_DISTINCT(first_analysis_completed.user_id)",
  "denominator": "COUNT_DISTINCT(signup_completed.user_id)",
  "eligibility": "account_type != 'internal_qa'",
  "window": "168h",
  "censoring_grace": "24h",
  "srm_gate_required": true
}`;

export function SdkContractPreview() {
  const [tab, setTab] = useState<"sdk" | "contract">("sdk");
  const [copied, setCopied] = useState(false);

  const activeCode = tab === "sdk" ? TS_SNIPPET : CONTRACT_SNIPPET;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="surface-dark-console overflow-hidden text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#050C1B] px-4 py-2.5">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Code example selector">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sdk"}
            onClick={() => setTab("sdk")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
              tab === "sdk" ? "bg-[#0269D7] text-white" : "text-[#94A3B8] hover:text-white"
            }`}
          >
            <Terminal size={12} aria-hidden="true" />
            @metrichawk/sdk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "contract"}
            onClick={() => setTab("contract")}
            className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
              tab === "contract" ? "bg-[#0269D7] text-white" : "text-[#94A3B8] hover:text-white"
            }`}
          >
            metric-contract.json
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[11px] font-medium text-[#CBD5E1] transition hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>

      <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-[#E2E8F0]">
        <code>{activeCode}</code>
      </pre>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#050C1B] px-4 py-2.5 font-mono text-[11px]">
        <span className="text-emerald-300">
          HTTP 202 Accepted · schema: v2 · pii_scrubbed: 0 · idempotency: verified
        </span>
        <span className="text-[#64748B]">FastAPI + Neon Postgres RLS</span>
      </div>
    </div>
  );
}
