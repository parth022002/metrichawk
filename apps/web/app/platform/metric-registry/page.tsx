import { BookOpenCheck, Layers3, GitBranch } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";

export default function PlatformMetricRegistryPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="Canonical KPI Governance"
        title="Metric Contract Registry & Right-Censored Analytics"
        description="Govern every KPI once—with named owner, numerator, denominator, eligible population, window, timezone, and HawkMature-Horizon censoring—and reuse it identically across dashboards, funnels, cohorts, and experiments."
        actions={[
          { href: "/app/metrics", label: "Open Metric Registry", variant: "primary" },
          { href: "/app/analytics/cohorts", label: "Inspect Cohort Explorer", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="surface-card-interactive p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
              <BookOpenCheck size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">11-field metric contract</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              No metric can be approved without an explicit business question, owner, unit, numerator/denominator,
              eligibility rules, required events, and known limitations.
            </p>
          </div>
          <div className="surface-card-interactive p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4740D9]">
              <Layers3 size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">Zero false zero-filling</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              Immature cohorts are visually hatched and excluded from mature headline numbers so recent signups never
              masquerade as a retention crash.
            </p>
          </div>
          <div className="surface-card-interactive p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
              <GitBranch size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">Eligible vs Exposed adoption</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              Feature Adoption strictly separates total eligible users from users who actually saw the feature surface,
              preventing silent denominator dilution.
            </p>
          </div>
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
