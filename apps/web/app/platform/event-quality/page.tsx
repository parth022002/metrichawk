import Link from "next/link";
import { ArrowRight, AlertTriangle, CheckCircle2, Clock, Lock } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";

export default function PlatformEventQualityPage() {
  return (
    <MarketingShell>
      <section className="border-b border-[#E4E7EC] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <h1 className="text-[36px] font-bold leading-[44px] tracking-tight text-[#061125]">
            Event Quality Centre & HawkTrace Diagnostics
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-[#475467]">
            Replace opaque tracking scores with inspectable schema diagnostics, versioned contracts, PII quarantine,
            and automated downstream blast-radius propagation.
          </p>
          <div className="mt-6">
            <Link href="/app/events/quality" className="inline-flex items-center gap-2 rounded-lg bg-[#0753BE] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0269D7]">
              Open Event Quality Centre <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: CheckCircle2, title: "Versioned validation", text: "Events validate strictly against their declared contract version—never silently coerced." },
            { icon: Lock, title: "PII quarantine", text: "Forbidden keys (email, phone, document_text, prompt) are blocked and redacted before storage." },
            { icon: Clock, title: "24h late-event grace", text: "occurred_at and server received_at remain separate; late arrivals mark downstream runs Provisional." },
            { icon: AlertTriangle, title: "Honest denominators", text: "Coverage loss is never guessed from accepted events alone; requires host reconciliation." },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="surface-card p-5">
                <Icon size={18} className="text-[#0753BE]" />
                <h2 className="mt-3 text-sm font-bold text-[#061125]">{item.title}</h2>
                <p className="mt-1.5 text-xs leading-5 text-[#475467]">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>
    </MarketingShell>
  );
}
