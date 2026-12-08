import { Ban, Database, KeyRound, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";

const CONTROLS = [
  {
    icon: Ban,
    title: "Strict Telemetry Minimisation",
    detail:
      "MetricHawk never collects private documents, form content, emails, phone numbers, names, private prompts, passwords, or raw user text. Prefer enums, booleans, numeric buckets, and pseudonymous IDs.",
  },
  {
    icon: KeyRound,
    title: "Environment-Scoped Ingestion Keys",
    detail:
      "Keys are ingestion-only, bound to one workspace/product/environment/source, displayed once at creation, stored solely as keyed cryptographic hashes, and support immediate revocation.",
  },
  {
    icon: Database,
    title: "Tenant & Environment Isolation",
    detail:
      "Every API route, background worker job, export, and AI adapter call resolves workspace membership server-side and separates Development, Staging, and Production telemetry via PostgreSQL RLS.",
  },
  {
    icon: Sparkles,
    title: "Read-Only Grounded AI Boundary",
    detail:
      "AI adapters receive authorized aggregate result objects only—never raw events or direct identifiers—and cannot execute arbitrary SQL, invent KPIs, or autonomously ship variants.",
  },
  {
    icon: Lock,
    title: "DPDP Act & CERT-In Alignment",
    detail:
      "Designed for explicit host consent hooks (fail closed on unknown), durable erasure jobs across raw/derived/cached stores, and UTC-persisted timestamps. Formal legal review precedes external pilot.",
  },
  {
    icon: ShieldCheck,
    title: "Immutable Audit & Human Sign-Off",
    detail:
      "Schema approvals, key rotations, retention changes, and decision records write append-only audit logs with actor, timestamp, and safe metadata.",
  },
];

export default function SecurityPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="Privacy & Access Control"
        title="Security, Privacy & Safety Standard"
        description="MetricHawk enforces privacy-by-design and strict tenant boundaries across ingestion, analysis, and AI explanation. No unearned compliance certifications are claimed on this baseline."
        actions={[
          { href: "/app/governance", label: "Inspect Governance Console", variant: "primary" },
          { href: "/docs", label: "Read API Security Contract", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {CONTROLS.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="surface-card-interactive p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
                  <Icon size={19} aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-display text-base font-bold text-[#061125]">{c.title}</h2>
                <p className="mt-2 text-sm leading-6 text-[#475467]">{c.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
