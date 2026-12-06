import Link from "next/link";
import { ArrowRight, Activity, BookOpenCheck, FlaskConical, ClipboardCheck, ShieldCheck } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";

const MODULES = [
  {
    href: "/platform/event-quality",
    title: "Event Quality Centre & Dictionary",
    summary: "Compare observed traffic against immutable Draft → Review → Approved → Deprecated contracts. Surface missing properties, PII quarantines, duplicates, and late arrivals.",
    icon: Activity,
  },
  {
    href: "/platform/metric-registry",
    title: "Metric Contract Registry & Analytics",
    summary: "Pin numerator, denominator, eligible population, exclusions, window, timezone, and right-censoring maturity across Product Health, Funnels, Cohorts, and Feature Adoption.",
    icon: BookOpenCheck,
  },
  {
    href: "/platform/experiment-integrity",
    title: "Experiment Preflight & Results",
    summary: "Separate assignment from exposure, run stratified temporal SRM checks (HawkGuard-SRM++), quantify dilution (HawkGate-ITT), and block invalid winner calls.",
    icon: FlaskConical,
  },
  {
    href: "/app/decisions",
    title: "Evidence-Linked Decision Records",
    summary: "Record ship, iterate, stop, continue, or inconclusive outcomes linked to exact analysis_run_id, metric versions, caveats, and verified HawkVerify-AI briefs.",
    icon: ClipboardCheck,
  },
];

export default function PlatformPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            One connected measurement-assurance platform
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            MetricHawk links instrumentation quality, canonical metric governance, behavioural analysis, experiment
            preflight, and human-owned decision records into one traceable workflow.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/app" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Explore live workspace <ArrowRight size={15} />
            </Link>
            <Link href="/security" className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#061125]">
              <ShieldCheck size={15} /> Security architecture
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-6 md:grid-cols-2">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link key={m.href} href={m.href} className="surface-card flex flex-col justify-between p-6 transition hover:border-[#0269D7]">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EFF8FF] text-[#0753BE]">
                    <Icon size={20} />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[#061125]">{m.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-[#475467]">{m.summary}</p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0753BE]">
                  Inspect module <ArrowRight size={13} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </MarketingShell>
  );
}
