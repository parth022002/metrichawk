import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface HeroAction {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
}

export function MarketingPageHero({
  title,
  description,
  actions = [],
}: {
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
        <h1 className="max-w-3xl font-display text-[32px] font-bold leading-[1.12] tracking-[-0.03em] text-white sm:text-[42px]">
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
