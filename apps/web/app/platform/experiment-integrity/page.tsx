import { FlaskConical, ShieldAlert, Sparkles } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero } from "@/components/marketing/page-hero";

export default function PlatformExperimentIntegrityPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        title="Experiment Integrity, Preflight & Bounded Analysis"
        description="Keep assignment, exposure, and outcome separate. Validate every experiment with HawkGuard-SRM++ and HawkGate-ITT before interpreting a single lift number."
        actions={[
          { href: "/app/experiments/preflight", label: "Inspect Preflight Gate", variant: "primary" },
          { href: "/app/experiments/results", label: "View Results & CACE", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="surface-card p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3F2] text-[#B42318]">
              <ShieldAlert size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">HawkGuard-SRM++</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              Goes beyond cumulative SRM: runs Bonferroni-Holm adjusted daily strata chi-square tests plus covariate
              Standardized Mean Difference checks to catch canceling assignment faults.
            </p>
          </div>
          <div className="surface-card p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
              <FlaskConical size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">HawkGate-ITT &amp; CACE</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              Reports primary Intention-to-Treat effects alongside pre-exposure dilution, dual-variant contamination,
              VIF sample re-estimation, and Complier Average Causal Effect.
            </p>
          </div>
          <div className="surface-card p-7">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4740D9]">
              <Sparkles size={20} aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#061125]">HawkVerify-AI Briefs</h2>
            <p className="mt-2 text-sm leading-6 text-[#475467]">
              Deterministic compiler reconciles every AI-drafted number to stored result IDs and blocks winner or causal
              language whenever preflight checks fail.
            </p>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
