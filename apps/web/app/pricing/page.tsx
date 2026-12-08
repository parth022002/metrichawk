import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";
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
    cta: "Get started",
    href: "/sign-up",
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
      <MarketingPageHero
        eyebrow="Plans & Licensing"
        title="Transparent plans built around measurement integrity"
        description="Start validating schemas and metric contracts immediately. Upgrade when your team is ready for production experimentation, SSO, and dedicated regional governance."
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {TIERS.map((tier) => (
            <div
              key={tier.name}
              className={`surface-card flex flex-col justify-between p-7 ${
                tier.highlighted ? "border-[#0269D7] ring-1 ring-[#0269D7]/25" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#061125]">{tier.name}</h2>
                  {tier.highlighted && <StatusPill label="Recommended" tone="info" />}
                </div>
                <p className="mt-3 font-display text-3xl font-bold text-[#061125]">{tier.price}</p>
                <p className="mt-1 text-xs text-[#667085]">{tier.cadence}</p>

                <ul className="mt-6 space-y-3 text-sm text-[#344054]">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <CheckCircle2 size={15} className="mt-1 shrink-0 text-[#15803D]" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={tier.href}
                className={`mt-8 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-semibold transition ${
                  tier.highlighted
                    ? "bg-[#0753BE] text-white hover:bg-[#0269D7]"
                    : "border border-[#E4E7EC] bg-white text-[#061125] hover:bg-[#F7F9FC]"
                }`}
              >
                <span>{tier.cta}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-6 text-sm text-[#475467]">
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="shrink-0 text-[#0753BE]" aria-hidden="true" />
            <span>
              Commercial Growth &amp; Enterprise onboarding includes tailored volume limits and privacy review before production telemetry begins.
            </span>
          </div>
          <Link href="/docs" className="font-semibold text-[#0753BE] hover:underline">
            Read SDK documentation →
          </Link>
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
