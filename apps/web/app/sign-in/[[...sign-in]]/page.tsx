import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { Suspense } from "react";
import { MarketingShell } from "@/components/shell/marketing-shell";

export default function SignInPage() {
  return (
    <MarketingShell>
      <section className="mx-auto flex max-w-[1280px] flex-col items-center justify-center gap-6 px-5 py-12 md:px-8">
        <Suspense fallback={<div className="h-[420px] w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white" />}>
          <SignIn />
        </Suspense>
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#667085]">
          <span>Want to preview sample telemetry first?</span>
          <Link
            href="/app"
            className="inline-flex items-center gap-1 font-semibold text-[#0753BE] hover:underline"
          >
            <span>Explore interactive workspace</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
