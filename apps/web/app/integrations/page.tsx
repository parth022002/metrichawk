import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Ban } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { StatusPill } from "@/components/ui/status-badge";

const MATRIX = [
  {
    name: "@metrichawk/sdk (TypeScript)",
    category: "Client & Server SDK",
    status: "Supported",
    tone: "success" as const,
    detail: "Explicit opt-in track(), identify(), setConsent(), flush(), and reset() with forbidden-key blocking, 30-min session management, and jittered retry backoff.",
  },
  {
    name: "HTTP Event Ingestion API",
    category: "REST Ingestion",
    status: "Supported",
    tone: "success" as const,
    detail: "Environment-scoped bearer ingestion keys, idempotent event_id deduplication, JSON Schema validation, and per-event batch receipts.",
  },
  {
    name: "Clerk / OIDC Identity Providers",
    category: "Authentication",
    status: "Supported",
    tone: "info" as const,
    detail: "Server-side JWT/JWKS signature verification paired with MetricHawk workspace RBAC (Owner, Admin, Analyst, Read-only).",
  },
  {
    name: "External Feature-Flag & Warehouse Connectors",
    category: "Ecosystem Connectors",
    status: "Roadmap",
    tone: "neutral" as const,
    detail: "Adapters for external feature-flag providers and cloud data warehouses. MetricHawk focuses on measurement assurance without replacing your rollout stack.",
  },
  {
    name: "DOM Autocapture & Session Replay",
    category: "Excluded by Policy",
    status: "Not Supported",
    tone: "danger" as const,
    detail: "Intentionally excluded to enforce privacy minimisation and prevent accidental capture of private user documents, form inputs, or credentials.",
  },
];

export default function IntegrationsPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Integrations & SDKs
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            Connect your web or server application cleanly with explicit, schema-validated event contracts.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/app/integrations" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Set up an integration <ArrowRight size={15} />
            </Link>
            <Link href="/docs" className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#061125]">
              Read SDK reference
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="surface-card overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
              <tr>
                <th className="px-5 py-3.5">Integration / Capability</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {MATRIX.map((row) => (
                <tr key={row.name} className="hover:bg-[#F7F9FC]">
                  <td className="px-5 py-4 font-semibold text-[#061125]">{row.name}</td>
                  <td className="px-5 py-4 text-[#475467]">{row.category}</td>
                  <td className="px-5 py-4">
                    <StatusPill
                      label={row.status}
                      tone={row.tone}
                      icon={row.tone === "success" ? CheckCircle2 : row.tone === "danger" ? Ban : Clock}
                    />
                  </td>
                  <td className="px-5 py-4 leading-5 text-[#344054]">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </MarketingShell>
  );
}
