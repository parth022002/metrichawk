import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { StatusPill } from "@/components/ui/status-badge";

const TIERS = [
  {
    name: "Developer",
    price: "Free",
    cadence: "For evaluation & local instrumentation",
    cta: "Start in workspace",
    href: "/app",
    highlighted: false,
    features: [
      "1 workspace & 1 connected product",
      "Development & Staging environments",
      "Typed TypeScript SDK & Schema Registry",
      "Event Quality Centre & HawkTrace blast-radius diagnostics",
      "Canonical Metric Registry & Cohort Explorer",
    ],
  },
  {
    name: "Growth",
    price: "Early Access",
    cadence: "For product teams running governed experiments",
    cta: "Request pilot access",
    href: "/sign-in",
    highlighted: true,
    features: [
      "Production environment isolation & key rotation",
      "HawkGuard-SRM++ stratified temporal SRM checks",
      "HawkGate-ITT dilution & CACE statistical suite",
      "HawkVerify-AI evidence-reconciled decision briefs",
      "Role-based access control (Owner, Admin, Analyst, Read-only)",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    cadence: "For regulated teams & dedicated regional hosting",
    cta: "Review security controls",
    href: "/security",
    highlighted: false,
    features: [
      "Dedicated Neon PostgreSQL & regional log pinning",
      "SSO / OIDC with mandatory Owner/Admin MFA",
      "DPDP & GDPR data-principal erasure workflows",
      "DPA, subprocessor review & custom retention policies",
      "Priority incident response & onboarding support",
    ],
  },
];

export default function PricingPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Transparent plans built around measurement integrity
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-[#475467]">
            Start validating schemas and metric contracts immediately. Upgrade when your team is ready for production
            experimentation, SSO, and dedicated regional governance.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.name}
              className={`surface-card flex flex-col justify-between p-6 ${
                tier.highlighted ? "border-[#0269D7] ring-1 ring-[#0269D7]/20" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#061125]">{tier.name}</h2>
                  {tier.highlighted && <StatusPill label="Recommended" tone="info" />}
                </div>
                <p className="mt-3 text-3xl font-bold text-[#061125]">{tier.price}</p>
                <p className="mt-1 text-xs text-[#667085]">{tier.cadence}</p>

                <ul className="mt-6 space-y-2.5 text-xs text-[#344054]">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#15803D]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={tier.href}
                className={`mt-7 inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold ${
                  tier.highlighted
                    ? "bg-[#0753BE] text-white hover:bg-[#0269D7]"
                    : "border border-[#E4E7EC] bg-white text-[#061125] hover:bg-[#F7F9FC]"
                }`}
              >
                {tier.cta}
                <ArrowRight size={14} />
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E4E7EC] bg-white p-5 text-xs text-[#475467]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={18} className="text-[#0753BE]" />
            <span>
              Commercial Growth & Enterprise onboarding includes tailored volume limits and privacy review before production telemetry begins.
            </span>
          </div>
          <Link href="/docs" className="font-semibold text-[#0753BE] hover:underline">
            Read SDK documentation →
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
