import { AlertTriangle, CheckCircle2, Clock, Lock } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { MarketingPageHero, MarketingBottomCta } from "@/components/marketing/page-hero";

export default function PlatformEventQualityPage() {
  return (
    <MarketingShell>
      <MarketingPageHero
        eyebrow="Instrumentation & Drift"
        title="Event Quality Centre & HawkTrace Diagnostics"
        description="Replace opaque tracking scores with inspectable schema diagnostics, versioned contracts, PII quarantine, and automated downstream blast-radius propagation."
        actions={[
          { href: "/app/events/quality", label: "Open Event Quality Centre", variant: "primary" },
          { href: "/app/events/dictionary", label: "Browse Event Dictionary", variant: "secondary" },
        ]}
      />

      <section className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: CheckCircle2,
              tag: "Schema Contract",
              title: "Versioned validation",
              text: "Events validate strictly against their declared contract version—never silently coerced or dropped unlogged.",
            },
            {
              icon: Lock,
              tag: "Edge Guard",
              title: "PII quarantine",
              text: "Forbidden keys (email, phone, document_text, prompt) are blocked and redacted before database storage.",
            },
            {
              icon: Clock,
              tag: "Timeliness",
              title: "24h late-event grace",
              text: "occurred_at and server received_at remain separate; late arrivals mark downstream runs Provisional.",
            },
            {
              icon: AlertTriangle,
              tag: "HawkDrift-PSI",
              title: "Semantic enum drift",
              text: "Monitors categorical enums and discrete buckets with PSI & Jensen-Shannon divergence to catch silent shifts inside schema-valid events.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="surface-card-interactive p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#0753BE]">
                    <Icon size={19} aria-hidden="true" />
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#667085]">{item.tag}</span>
                </div>
                <h2 className="mt-4 font-display text-base font-bold text-[#061125]">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-[#475467]">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <MarketingBottomCta />
    </MarketingShell>
  );
}
