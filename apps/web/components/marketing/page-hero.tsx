import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

interface HeroAction {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
}

export function MarketingPageHero({
  eyebrow = "MetricHawk Platform",
  title,
  description,
  actions = [],
}: {
  eyebrow?: string;
  title: string;
  description: React.ReactNode;
  actions?: HeroAction[];
}) {
  return (
    <section className="relative overflow-hidden bg-[#060F23] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_75%_at_80%_15%,rgba(2,105,215,0.28),transparent_70%),radial-gradient(ellipse_45%_55%_at_12%_88%,rgba(71,64,217,0.20),transparent_65%)]"
      />
      <div aria-hidden="true" className="bg-telemetry-grid pointer-events-none absolute inset-0 opacity-50" />

      <div className="relative mx-auto max-w-[1280px] px-5 py-14 md:px-8 md:py-16">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
          <Sparkles size={12} aria-hidden="true" />
          {eyebrow}
        </span>

        <h1 className="mt-4 max-w-3xl font-display text-[32px] font-bold leading-[1.12] tracking-[-0.03em] text-white sm:text-[42px]">
          {title}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-[#CBD5E1]">{description}</p>

        {actions.length > 0 && (
          <div className="mt-7 flex flex-wrap gap-3">
            {actions.map((action, idx) => {
              const isPrimary = action.variant ? action.variant === "primary" : idx === 0;
              return (
                <Link
                  key={action.href + action.label}
                  href={action.href}
                  className={
                    isPrimary
                      ? "inline-flex items-center gap-2 rounded-xl bg-[#0269D7] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#0269D7]/25 transition hover:bg-[#078CF2]"
                      : "inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                  }
                >
                  <span>{action.label}</span>
                  {isPrimary && <ArrowRight size={15} aria-hidden="true" />}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function MarketingBottomCta({
  title = "Run every MetricHawk engine in one simple tab",
  description = "Audit public tracking, detect event drift, lock metric contracts, run SRM++ preflight checks, and review AI briefs inside the unified All-in-One Studio.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <section className="mx-auto max-w-[1280px] px-5 pb-16 md:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-[#060F23] px-6 py-12 text-white shadow-xl md:px-12 md:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_90%_20%,rgba(2,105,215,0.35),transparent_70%)]"
        />
        <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
            <p className="mt-2.5 text-sm leading-6 text-[#CBD5E1] sm:text-base">{description}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/app/intelligence"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0269D7] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#0269D7]/25 transition hover:bg-[#078CF2]"
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>Open All-in-One Studio</span>
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <span>Workspace overview</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
