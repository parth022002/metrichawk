import Link from "next/link";
import { ArrowRight, BookOpenCheck, Layers3, GitBranch } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";

export default function PlatformMetricRegistryPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Metric Contract Registry & Right-Censored Analytics
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            Govern every KPI once—with named owner, numerator, denominator, eligible population, window, timezone,
            and HawkMature-Horizon censoring—and reuse it identically across dashboards, funnels, cohorts, and experiments.
          </p>
          <div className="mt-6">
            <Link href="/app/metrics" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Open Metric Registry <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="surface-card p-6">
            <BookOpenCheck size={19} className="text-[#0753BE]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">11-field metric contract</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              No metric can be approved without an explicit business question, owner, unit, numerator/denominator,
              eligibility rules, required events, and known limitations.
            </p>
          </div>
          <div className="surface-card p-6">
            <Layers3 size={19} className="text-[#4740D9]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">Zero false zero-filling</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              Immature cohorts are visually hatched and excluded from mature headline numbers so recent signups never
              masquerade as a retention crash.
            </p>
          </div>
          <div className="surface-card p-6">
            <GitBranch size={19} className="text-[#0753BE]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">Eligible vs Exposed adoption</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              Feature Adoption strictly separates total eligible users from users who actually saw the feature surface,
              preventing silent denominator dilution.
            </p>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
