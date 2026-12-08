"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { Menu, X, ArrowRight } from "lucide-react";
import { Suspense, useState } from "react";

const NAV_LINKS = [
  { href: "/platform", label: "Platform" },
  { href: "/platform/event-quality", label: "Event Quality" },
  { href: "/platform/metric-registry", label: "Metric Registry" },
  { href: "/platform/experiment-integrity", label: "Experiments" },
  { href: "/integrations", label: "Integrations" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#101828]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0753BE] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 md:px-8">
          <Link href="/" className="flex items-center shrink-0" aria-label="MetricHawk homepage">
            <Image
              src="/brand/metrichawk-logo.png"
              alt="MetricHawk logo"
              width={184}
              height={48}
              priority
              className="h-auto w-[160px] sm:w-[180px]"
            />
          </Link>

          <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                    active ? "bg-[#EFF8FF] text-[#0753BE] font-semibold" : "text-[#344054] hover:bg-[#F2F4F7] hover:text-[#101828]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Suspense>
              <Show when="signed-out">
                <SignInButton>
                  <button
                    type="button"
                    className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#061125] hover:bg-[#F2F4F7]"
                  >
                    Sign in
                  </button>
                </SignInButton>
                <SignUpButton>
                  <button
                    type="button"
                    className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3.5 py-2 text-[13px] font-semibold text-[#061125] hover:bg-[#F2F4F7]"
                  >
                    Sign up
                  </button>
                </SignUpButton>
              </Show>
              <Show when="signed-in">
                <UserButton />
              </Show>
            </Suspense>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0269D7]"
            >
              Launch workspace
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] bg-white p-2 text-[#344054] xl:hidden"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#E4E7EC] bg-white px-5 py-4 xl:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#344054] hover:bg-[#F2F4F7]"
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-3 flex flex-col gap-2 border-t border-[#E4E7EC] pt-3">
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton>
                      <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg border border-[#E4E7EC] px-4 py-2 text-center text-sm font-semibold text-[#061125]"
                      >
                        Sign in
                      </button>
                    </SignInButton>
                    <SignUpButton>
                      <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-4 py-2 text-center text-sm font-semibold text-[#061125]"
                      >
                        Sign up
                      </button>
                    </SignUpButton>
                  </Show>
                  <Show when="signed-in">
                    <div className="flex items-center justify-between rounded-lg border border-[#E4E7EC] px-3 py-2">
                      <span className="text-xs font-medium text-[#475467]">Account</span>
                      <UserButton />
                    </div>
                  </Show>
                </Suspense>
                <Link
                  href="/app"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#0753BE] px-4 py-2 text-center text-sm font-semibold text-white"
                >
                  Launch workspace
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="border-t border-[#071F42] bg-[#060F23] text-[#E4E7EC]">
        <div className="mx-auto max-w-[1280px] px-5 py-12 md:px-8">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-3">
                <Image
                  src="/brand/metrichawk-mark.png"
                  alt="MetricHawk"
                  width={36}
                  height={36}
                  className="h-9 w-9 rounded-lg"
                />
                <div>
                  <p className="text-sm font-bold text-white">MetricHawk</p>
                  <p className="text-[11px] text-[#98A2B3]">Product Intelligence Platform</p>
                </div>
              </div>
              <p className="mt-4 max-w-sm text-xs leading-5 text-[#98A2B3]">
                Product Analytics & Experiment Integrity. Measure What Matters. Trust What You Learn.
              </p>
              <p className="mt-3 text-[11px] text-[#667085]">
                Evidence-led measurement assurance · Human-owned decisions
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">Platform</p>
              <ul className="mt-3 space-y-2 text-xs text-[#98A2B3]">
                <li><Link href="/platform" className="hover:text-white">Platform overview</Link></li>
                <li><Link href="/platform/event-quality" className="hover:text-white">Event Quality Centre</Link></li>
                <li><Link href="/platform/metric-registry" className="hover:text-white">Metric Contract Registry</Link></li>
                <li><Link href="/platform/experiment-integrity" className="hover:text-white">Experiment Integrity</Link></li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">Developers & Trust</p>
              <ul className="mt-3 space-y-2 text-xs text-[#98A2B3]">
                <li><Link href="/integrations" className="hover:text-white">Integrations & SDK</Link></li>
                <li><Link href="/docs" className="hover:text-white">Developer docs</Link></li>
                <li><Link href="/security" className="hover:text-white">Security & privacy</Link></li>
                <li><Link href="/pricing" className="hover:text-white">Pricing & plans</Link></li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">Workspace</p>
              <ul className="mt-3 space-y-2 text-xs text-[#98A2B3]">
                <li><Link href="/sign-in" className="hover:text-white">Sign in</Link></li>
                <li><Link href="/app" className="hover:text-white">Workspace overview</Link></li>
                <li><Link href="/app/experiments/preflight" className="hover:text-white">Preflight gate</Link></li>
                <li><Link href="/app/decisions" className="hover:text-white">Decision records</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#14223A] pt-6 text-[11px] text-[#98A2B3]">
            <span>MetricHawk — Product Analytics & Experiment Integrity</span>
            <span>Interactive sample datasets shown in public previews.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
