import Link from "next/link";
import { ArrowRight, Ban, Database, KeyRound, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";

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
      "Every API route, background worker job, export, and AI adapter call resolves workspace membership server-side and separates Development, Staging, and Production telemetry.",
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
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Security, Privacy & Safety Standard
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            MetricHawk enforces privacy-by-design and strict tenant boundaries across ingestion, analysis, and AI explanation.
            No unearned compliance certifications are claimed on this development baseline.
          </p>
          <div className="mt-6">
            <Link href="/app/governance" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Inspect Governance Console <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CONTROLS.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="surface-card p-6">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF8FF] text-[#0753BE]">
                  <Icon size={18} />
                </div>
                <h2 className="mt-4 text-base font-bold text-[#061125]">{c.title}</h2>
                <p className="mt-2 text-xs leading-5 text-[#475467]">{c.detail}</p>
              </div>
            );
          })}
        </div>
      </section>
    </MarketingShell>
  );
}
