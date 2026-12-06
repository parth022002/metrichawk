"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { MarketingShell } from "@/components/shell/marketing-shell";
import { useWorkspace } from "@/components/workspace-context";

export default function SignInPage() {
  const router = useRouter();
  const { setRole, setDataMode } = useWorkspace();
  const [email, setEmail] = useState("");
  const [ssoNote, setSsoNote] = useState<string | null>(null);

  const handleSsoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSsoNote(
      "OIDC / Clerk SSO redirects to your organization's identity provider once configured. Use the interactive workspace demo below to explore MetricHawk immediately."
    );
  };

  const enterDemoWorkspace = () => {
    setRole("owner");
    setDataMode("auto");
    router.push("/app");
  };

  return (
    <MarketingShell>
      <section className="mx-auto flex max-w-[1280px] justify-center px-5 py-16 md:px-8">
        <div className="surface-raised w-full max-w-md overflow-hidden">
          <div className="border-b border-[#E4E7EC] bg-white px-6 py-6 text-center">
            <div className="flex justify-center">
              <Image
                src="/brand/metrichawk-logo.png"
                alt="MetricHawk logo"
                width={196}
                height={50}
                className="h-auto w-[196px]"
              />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#061125]">Sign in to MetricHawk</h1>
            <p className="mt-1.5 text-xs leading-5 text-[#667085]">
              Access your product intelligence workspace via organization SSO or explore the interactive demo.
            </p>
          </div>

          <div className="space-y-5 p-6">
            <form onSubmit={handleSsoSubmit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="work-email" className="block font-semibold text-[#344054]">
                  Work email
                </label>
                <input
                  id="work-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="mt-1 w-full rounded-lg border border-[#E4E7EC] px-3 py-2.5 text-xs text-[#101828] focus:border-[#0269D7] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-4 py-2.5 text-xs font-semibold text-[#061125] hover:bg-[#F2F4F7]"
              >
                Continue with SSO / OIDC
              </button>
            </form>

            {ssoNote && (
              <div className="rounded-lg border border-blue-200 bg-[#EFF8FF] p-3 text-xs leading-5 text-[#175CD3]">
                {ssoNote}
              </div>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E4E7EC]" />
              <span className="mx-3 shrink text-[11px] font-medium text-[#667085]">or explore immediately</span>
              <div className="flex-grow border-t border-[#E4E7EC]" />
            </div>

            <button
              type="button"
              onClick={enterDemoWorkspace}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0753BE] px-4 py-3 text-xs font-semibold text-white hover:bg-[#0269D7]"
            >
              <span>Launch interactive workspace</span>
              <ArrowRight size={14} />
            </button>

            <div className="flex items-center justify-between border-t border-[#E4E7EC] pt-4 text-[11px] text-[#667085]">
              <span className="inline-flex items-center gap-1">
                <Lock size={12} /> Role-based access control
              </span>
              <Link href="/security" className="inline-flex items-center gap-1 font-semibold text-[#0753BE] hover:underline">
                <ShieldCheck size={12} /> Security & privacy
              </Link>
            </div>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
