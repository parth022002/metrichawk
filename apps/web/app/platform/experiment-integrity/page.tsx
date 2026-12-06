import Link from "next/link";
import { ArrowRight, FlaskConical, ShieldAlert, Sparkles } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";

export default function PlatformExperimentIntegrityPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Experiment Integrity, Preflight & Bounded Analysis
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            Keep assignment, exposure, and outcome separate. Validate every experiment with HawkGuard-SRM++ and
            HawkGate-ITT before interpreting a single lift number.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/app/experiments/preflight" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Inspect Preflight Gate <ArrowRight size={15} />
            </Link>
            <Link href="/app/experiments/results" className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#061125]">
              View Results & CACE
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="surface-card p-6">
            <ShieldAlert size={19} className="text-[#B42318]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">HawkGuard-SRM++</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              Goes beyond cumulative SRM: runs Bonferroni-Holm adjusted daily strata chi-square tests plus covariate
              Standardized Mean Difference checks to catch canceling assignment faults.
            </p>
          </div>
          <div className="surface-card p-6">
            <FlaskConical size={19} className="text-[#0753BE]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">HawkGate-ITT & CACE</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              Reports primary Intention-to-Treat effects alongside pre-exposure dilution, dual-variant contamination,
              VIF sample re-estimation, and Complier Average Causal Effect.
            </p>
          </div>
          <div className="surface-card p-6">
            <Sparkles size={19} className="text-[#4740D9]" />
            <h2 className="mt-3 text-base font-bold text-[#061125]">HawkVerify-AI Briefs</h2>
            <p className="mt-2 text-xs leading-5 text-[#475467]">
              Deterministic compiler reconciles every AI-drafted number to stored result IDs and blocks winner or
              causal language when preflight checks fail.
            </p>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
