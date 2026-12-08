import Link from "next/link";
import { ArrowRight, Activity, BookOpenCheck, FlaskConical, ClipboardCheck, Sparkles } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";

const MODULES = [
  {
    href: "/platform/event-quality",
    tag: "HawkTrace",
    title: "Event Quality Centre & Dictionary",
    summary:
      "Compare observed traffic against immutable Draft → Review → Approved → Deprecated contracts. Surface missing properties, PII quarantines, duplicates, and late arrivals.",
    icon: Activity,
  },
  {
    href: "/platform/metric-registry",
    tag: "HawkMature-Horizon",
    title: "Metric Contract Registry & Analytics",
    summary:
      "Pin numerator, denominator, eligible population, exclusions, window, timezone, and right-censoring maturity across Product Health, Funnels, Cohorts, and Feature Adoption.",
    icon: BookOpenCheck,
  },
  {
    href: "/platform/experiment-integrity",
    tag: "HawkGuard-SRM++ & HawkGate-ITT",
    title: "Experiment Preflight & Results",
    summary:
      "Separate assignment from exposure, run stratified temporal SRM checks, quantify dilution with VIF diagnostics, compute CACE, and block invalid winner calls.",
    icon: FlaskConical,
  },
  {
    href: "/app/decisions",
    tag: "HawkVerify-AI",
    title: "Evidence-Linked Decision Records",
    summary:
      "Record ship, iterate, stop, continue, or inconclusive outcomes linked to exact analysis_run_id, metric versions, caveats, and verified executive briefs.",
    icon: ClipboardCheck,
  },
  {
    href: "/app/intelligence",
    tag: "ML + Marketing + Web Audit",
    title: "Predictive ML, Attribution & Public Web Auditor",
    summary:
      "Run SSRF-safe public site instrumentation audits (HawkAudit-Web), sBG cohort forecasts, L2 logistic propensity, Markov-Shapley attribution, and SRM-safe bandits.",
    icon: Sparkles,
  },
];

export default function PlatformPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="Platform Architecture"
        title="One connected measurement-assurance platform"
        description="MetricHawk links instrumentation quality, canonical metric governance, behavioural analysis, experiment preflight, and human-owned decision records into one traceable workflow."
        actions={[
          { href: "/app", label: "Open workspace", variant: "primary" },
          { href: "/security", label: "Security architecture", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 md:grid-cols-2">
          {MODULES.map((m, idx) => {
            const Icon = m.icon;
            const spanClass = idx === MODULES.length - 1 && MODULES.length % 2 === 1 ? "md:col-span-2" : "";
            return (
              <Link key={m.href} href={m.href} className={`surface-card-interactive flex flex-col justify-between p-7 ${spanClass}`}>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
                      <Icon size={20} aria-hidden="true" />
                    </div>
                    <span className="rounded-md border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0753BE]">
                      {m.tag}
                    </span>
                  </div>
                  <h2 className="mt-5 font-display text-lg font-bold text-[#061125]">{m.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">{m.summary}</p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                  Inspect module <ArrowRight size={13} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
