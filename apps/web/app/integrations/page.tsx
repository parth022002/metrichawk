import { CheckCircle2, Clock, Ban } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";
import { StatusPill } from "@/components/ui/status-badge";

const MATRIX = [
  {
    name: "@metrichawk/sdk (TypeScript)",
    category: "Client & Server SDK",
    status: "Supported",
    tone: "success" as const,
    detail:
      "Explicit opt-in track(), identify(), setConsent(), flush(), and reset() with forbidden-key blocking, 30-min session management, and jittered retry backoff.",
  },
  {
    name: "HTTP Event Ingestion API",
    category: "REST Ingestion",
    status: "Supported",
    tone: "success" as const,
    detail:
      "Environment-scoped bearer ingestion keys, idempotent event_id deduplication, JSON Schema validation, and per-event batch receipts.",
  },
  {
    name: "Clerk / OIDC Identity Providers",
    category: "Authentication",
    status: "Supported",
    tone: "info" as const,
    detail:
      "Server-side JWT/JWKS signature verification paired with MetricHawk workspace RBAC (Owner, Admin, Analyst, Read-only) and MFA gates.",
  },
  {
    name: "External Feature-Flag & Warehouse Connectors",
    category: "Ecosystem Connectors",
    status: "Roadmap",
    tone: "neutral" as const,
    detail:
      "Adapters for external feature-flag providers and cloud data warehouses. MetricHawk focuses on measurement assurance without replacing your rollout stack.",
  },
  {
    name: "DOM Autocapture & Session Replay",
    category: "Excluded by Policy",
    status: "Not Supported",
    tone: "danger" as const,
    detail:
      "Intentionally excluded to enforce privacy minimisation and prevent accidental capture of private user documents, form inputs, or credentials.",
  },
];

export default function IntegrationsPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="SDK & Ecosystem"
        title="Integrations & Explicit SDK Contracts"
        description="Connect your web or server application cleanly with typed tracking, environment-scoped write keys, and verifiable ingestion receipts."
        actions={[
          { href: "/app/integrations", label: "Set up an integration", variant: "primary" },
          { href: "/docs", label: "Read SDK reference", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] font-mono text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="px-6 py-4">Integration / Capability</th>
                  <th className="px-6 py-4">Category</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {MATRIX.map((row) => (
                  <tr key={row.name} className="transition hover:bg-[#F7F9FC]">
                    <td className="px-6 py-5 font-semibold text-[#061125]">{row.name}</td>
                    <td className="px-6 py-5 text-xs font-medium text-[#475467]">{row.category}</td>
                    <td className="px-6 py-5">
                      <StatusPill
                        label={row.status}
                        tone={row.tone}
                        icon={row.tone === "success" ? CheckCircle2 : row.tone === "danger" ? Ban : Clock}
                      />
                    </td>
                    <td className="px-6 py-5 text-xs leading-6 text-[#344054]">{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
