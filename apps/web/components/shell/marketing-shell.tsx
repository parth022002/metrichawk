"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, Suspense } from "react";
import {
  Activity,
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  FlaskConical,
  Layers3,
  Menu,
  Sparkles,
  X,
} from "lucide-react";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

const PLATFORM_MENU = [
  {
    href: "/app/intelligence",
    label: "All-in-One Studio (Recommended)",
    description: "Run all engines, ML, audits & AI briefs in one tab",
    icon: Sparkles,
  },
  {
    href: "/platform",
    label: "Platform Overview",
    description: "End-to-end measurement assurance pipeline",
    icon: Layers3,
  },
  {
    href: "/platform/event-quality",
    label: "Event Quality Centre",
    description: "HawkTrace schema drift & PII quarantine",
    icon: Activity,
  },
  {
    href: "/platform/metric-registry",
    label: "Metric Contract Registry",
    description: "HawkMature cohort maturity & denominators",
    icon: BookOpenCheck,
  },
  {
    href: "/platform/experiment-integrity",
    label: "Experiment Integrity",
    description: "HawkGuard-SRM++ preflight & CACE diagnostics",
    icon: FlaskConical,
  },
  {
    href: "/decisions",
    label: "Decision Records",
    description: "Evidence-reconciled HawkVerify-AI briefs",
    icon: ClipboardCheck,
  },
];

const TOP_LINKS = [
  { href: "/integrations", label: "Integrations" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [platformOpen, setPlatformOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPlatformOpen(false);
        setMobileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPlatformOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const isPlatformRoute =
    pathname.startsWith("/platform") ||
    pathname.startsWith("/decisions") ||
    pathname.startsWith("/experiments") ||
    pathname.startsWith("/metrics") ||
    pathname.startsWith("/instrumentation");

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#101828]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0753BE] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#E4E7EC]/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-5 md:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="MetricHawk home">
            <Image
              src="/brand/metrichawk-mark.png"
              alt="MetricHawk logo"
              width={34}
              height={34}
              className="h-8.5 w-8.5 rounded-lg"
              priority
            />
            <div className="leading-tight">
              <span className="block font-display text-[15px] font-bold tracking-tight text-[#061125]">
                MetricHawk
              </span>
              <span className="hidden text-[11px] font-medium text-[#667085] sm:block">
                Product Intelligence
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={platformOpen}
                aria-haspopup="true"
                onClick={() => setPlatformOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                  isPlatformRoute
                    ? "bg-[#EFF8FF] font-semibold text-[#0753BE]"
                    : "text-[#344054] hover:bg-[#F7F9FC] hover:text-[#061125]"
                }`}
              >
                <span>Platform</span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${platformOpen ? "rotate-180" : ""}`}
                />
              </button>

              {platformOpen && (
                <div className="absolute left-0 top-full z-40 mt-2 w-[360px] rounded-2xl border border-[#E4E7EC] bg-white p-2 shadow-xl shadow-[#060F23]/10">
                  {PLATFORM_MENU.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setPlatformOpen(false)}
                        className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition ${
                          active ? "bg-[#EFF8FF]" : "hover:bg-[#F7F9FC]"
                        }`}
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] text-[#0753BE]">
                          <Icon size={15} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[13px] font-semibold text-[#061125]">{item.label}</span>
                          <span className="block text-[11px] leading-4 text-[#667085]">{item.description}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {TOP_LINKS.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                    active
                      ? "bg-[#EFF8FF] font-semibold text-[#0753BE]"
                      : "text-[#344054] hover:bg-[#F7F9FC] hover:text-[#061125]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
            <Suspense>
              <Show when="signed-out">
                <SignInButton>
                  <button
                    type="button"
                    className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#061125] transition hover:bg-[#F2F4F7]"
                  >
                    Sign in
                  </button>
                </SignInButton>
                <SignUpButton>
                  <button
                    type="button"
                    className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3.5 py-2 text-[13px] font-semibold text-[#061125] transition hover:bg-[#F2F4F7]"
                  >
                    Get started
                  </button>
                </SignUpButton>
              </Show>
              <Show when="signed-in">
                <UserButton />
              </Show>
            </Suspense>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#0269D7]"
            >
              <span>Open workspace</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] bg-white p-2 text-[#061125] lg:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#E4E7EC] bg-white px-5 py-4 lg:hidden">
            <div className="flex flex-col gap-1">
              {PLATFORM_MENU.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#101828] hover:bg-[#F7F9FC]"
                >
                  {item.label}
                </Link>
              ))}
              {TOP_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#101828] hover:bg-[#F7F9FC]"
                >
                  {link.label}
                </Link>
              ))}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E4E7EC] pt-3">
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton>
                      <button
                        type="button"
                        className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#061125]"
                      >
                        Sign in
                      </button>
                    </SignInButton>
                    <SignUpButton>
                      <button
                        type="button"
                        className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3.5 py-2 text-xs font-semibold text-[#061125]"
                      >
                        Get started
                      </button>
                    </SignUpButton>
                  </Show>
                  <Show when="signed-in">
                    <UserButton />
                  </Show>
                </Suspense>
                <Link
                  href="/app"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white"
                >
                  Open workspace
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-[#1A2942] bg-[#060F23] text-white">
        <div className="mx-auto max-w-[1280px] px-5 py-14 md:px-8">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Image
                  src="/brand/metrichawk-mark.png"
                  alt="MetricHawk"
                  width={32}
                  height={32}
                  className="h-8 w-8 rounded-lg"
                />
                <div>
                  <span className="block font-display text-sm font-bold text-white">MetricHawk</span>
                  <span className="block text-[11px] text-[#94A3B8]">Product Intelligence Platform</span>
                </div>
              </div>
              <p className="text-xs leading-5 text-[#CBD5E1]">
                Measurement assurance for engineering and growth teams. Validate explicit schemas, pin denominators,
                run stratified preflight checks, and audit every decision.
              </p>
              <p className="font-mono text-[11px] text-[#60A5FA]">
                Explicit telemetry assurance · Zero customer PII stored
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">Platform</p>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#E2E8F0]">
                <li>
                  <Link href="/platform" className="hover:text-[#60A5FA]">
                    Platform overview
                  </Link>
                </li>
                <li>
                  <Link href="/platform/event-quality" className="hover:text-[#60A5FA]">
                    Event Quality Centre
                  </Link>
                </li>
                <li>
                  <Link href="/platform/metric-registry" className="hover:text-[#60A5FA]">
                    Metric Contract Registry
                  </Link>
                </li>
                <li>
                  <Link href="/platform/experiment-integrity" className="hover:text-[#60A5FA]">
                    Experiment Integrity &amp; SRM++
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">Developers &amp; Trust</p>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#E2E8F0]">
                <li>
                  <Link href="/integrations" className="hover:text-[#60A5FA]">
                    Integrations &amp; SDK
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="hover:text-[#60A5FA]">
                    API &amp; SDK Documentation
                  </Link>
                </li>
                <li>
                  <Link href="/security" className="hover:text-[#60A5FA]">
                    Security &amp; Privacy Standard
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-[#60A5FA]">
                    Pricing &amp; Plans
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">Workspace</p>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#E2E8F0]">
                <li>
                  <Link href="/sign-in" className="hover:text-[#60A5FA]">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link href="/app" className="hover:text-[#60A5FA]">
                    Workspace overview
                  </Link>
                </li>
                <li>
                  <Link href="/app/experiments/preflight" className="hover:text-[#60A5FA]">
                    Experiment preflight gate
                  </Link>
                </li>
                <li>
                  <Link href="/app/decisions" className="hover:text-[#60A5FA]">
                    Decision records
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-[#94A3B8] sm:flex-row">
            <span>MetricHawk — Product Analytics &amp; Experiment Integrity</span>
            <span>Deterministic measurement controls · Showcase telemetry labeled transparently</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
