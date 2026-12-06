import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { MarketingShell } from "@/components/shell/marketing-shell";

export default function SignUpPage() {
  return (
    <MarketingShell>
      <section className="mx-auto flex max-w-[1280px] flex-col items-center justify-center px-5 py-12 md:px-8">
        <Suspense fallback={<div className="h-[460px] w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white" />}>
          <SignUp />
        </Suspense>
      </section>
    </MarketingShell>
  );
}
