"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Database,
  Menu,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { OrganizationSwitcher, Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "@/components/workspace-context";
import { ALL_SEARCHABLE_PAGES, getHubForPath, PRIMARY_HUBS } from "@/components/shell/workspace-hubs";
import { EnvironmentBadge, StatusPill } from "@/components/ui/status-badge";
import type { DataMode, DateRangePreset, EnvironmentKind, TimezoneChoice, WorkspaceRole } from "@/lib/types";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/app";
  const router = useRouter();
  const activeHub = getHubForPath(pathname);

  const {
    workspaceName,
    products,
    productId,
    setProductId,
    activeProduct,
    environment,
    setEnvironment,
    dateRange,
    setDateRange,
    timezone,
    setTimezone,
    role,
    setRole,
    dataMode,
    setDataMode,
    apiOnline,
    isEmptyMode,
    schemas,
    metrics,
    experiments,
  } = useWorkspace();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileNavOpen(false);
        setPrefsOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = ALL_SEARCHABLE_PAGES.map((p) => ({
      type: "Screen",
      label: p.label,
      sub: p.group,
      href: p.href,
    }));
    const schemaItems = schemas.map((s) => ({
      type: "Event",
      label: s.event_name,
      sub: `v${s.version} · ${s.status}`,
      href: "/app/events/dictionary",
    }));
    const metricItems = metrics.map((m) => ({
      type: "Metric",
      label: m.name,
      sub: `${m.slug} · v${m.version}`,
      href: "/app/metrics",
    }));
    const expItems = experiments.map((ex) => ({
      type: "Experiment",
      label: ex.name,
      sub: ex.status,
      href: "/app/experiments/preflight",
    }));
    const all = [...pages, ...schemaItems, ...metricItems, ...expItems];
    if (!q) return all.slice(0, 10);
    return all.filter((item) => item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)).slice(0, 12);
  }, [experiments, metrics, schemas, searchQuery]);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-[#E4E7EC] px-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="MetricHawk marketing home">
          <Image src="/brand/metrichawk-mark.png" alt="MetricHawk" width={32} height={32} className="h-8 w-8 rounded-lg" />
          <div className="leading-tight">
            <span className="block font-display text-sm font-bold tracking-tight text-[#061125]">MetricHawk</span>
            <span className="block text-[10px] font-medium text-[#667085]">{workspaceName}</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-md p-1 text-[#667085] hover:bg-[#F2F4F7] lg:hidden"
          aria-label="Close navigation"
        >
          <X size={16} />
        </button>
      </div>

      {/* Product Selector */}
      <div className="border-b border-[#E4E7EC] px-3.5 py-3">
        <label htmlFor="sidebar-product-select" className="block text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
          Active product
        </label>
        <div className="relative mt-1.5">
          <select
            id="sidebar-product-select"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full appearance-none rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] py-1.5 pl-2.5 pr-7 text-xs font-semibold text-[#061125] focus:border-[#0269D7] focus:outline-none"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-2 text-[#667085]" />
        </div>
        <p className="mt-1.5 truncate text-[11px] text-[#667085]">{activeProduct.hostType}</p>
      </div>

      {/* Streamlined 5-Hub Navigation */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
        <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
          Platform Hubs
        </p>
        {PRIMARY_HUBS.map((hub) => {
          const Icon = hub.icon;
          const active = activeHub.id === hub.id;
          return (
            <Link
              key={hub.id}
              href={hub.href}
              onClick={() => setMobileNavOpen(false)}
              className={`group flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition ${
                active
                  ? "bg-[#EFF8FF] ring-1 ring-[#BFDBFE]"
                  : "hover:bg-[#F7F9FC]"
              }`}
            >
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                  active ? "bg-[#0753BE] text-white" : "bg-[#F2F4F7] text-[#475467] group-hover:bg-white group-hover:text-[#0753BE]"
                }`}
              >
                <Icon size={14} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`truncate text-[13px] ${active ? "font-bold text-[#061125]" : "font-semibold text-[#101828]"}`}>
                    {hub.label}
                  </span>
                  {hub.badge && (
                    <span className="shrink-0 rounded bg-[#0753BE] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                      {hub.badge}
                    </span>
                  )}
                </div>
                <span className="mt-0.5 block truncate text-[11px] text-[#667085]">{hub.subtitle}</span>
              </div>
            </Link>
          );
        })}

        {/* One-Click Jump Box */}
        <div className="mt-5 rounded-xl border border-[#BFDBFE] bg-gradient-to-br from-[#EFF8FF] to-white p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0753BE]">
            <Sparkles size={13} aria-hidden="true" />
            New to MetricHawk?
          </div>
          <p className="mt-1 text-[11px] leading-4 text-[#475467]">
            Run audits, ML forecasts, experiments &amp; AI briefs together from one tab.
          </p>
          <Link
            href="/app/intelligence"
            onClick={() => setMobileNavOpen(false)}
            className="mt-2.5 block rounded-lg bg-[#0753BE] py-1.5 text-center text-[11px] font-semibold text-white transition hover:bg-[#0269D7]"
          >
            Open All-in-One Studio
          </Link>
        </div>
      </nav>

      {/* Footer RBAC Role Switcher */}
      <div className="border-t border-[#E4E7EC] p-3.5">
        <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#101828]">Access role</span>
            <span className="font-mono text-[10px] uppercase text-[#0753BE]">{role}</span>
          </div>
          <select
            aria-label="Workspace access role"
            value={role}
            onChange={(e) => setRole(e.target.value as WorkspaceRole)}
            className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#344054]"
          >
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
            <option value="analyst">Analyst</option>
            <option value="read_only">Read-only</option>
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#101828]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[256px] border-r border-[#E4E7EC] bg-white lg:block">
        {SidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-[#060F23]/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-50 w-[268px] max-w-[85vw] border-r border-[#E4E7EC] bg-white shadow-xl">
            {SidebarContent}
          </div>
        </div>
      )}

      <div className="lg:pl-[256px]">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-10 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-md">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2 md:px-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] bg-white p-2 text-[#344054] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu size={17} />
              </button>

              <div className="flex items-center gap-1.5 text-xs text-[#667085]">
                <Database size={13} className="text-[#0753BE]" aria-hidden="true" />
                <span className="font-semibold text-[#061125]">{activeProduct.name}</span>
              </div>

              <select
                aria-label="Active environment"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as EnvironmentKind)}
                className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1 text-xs font-semibold text-[#344054]"
              >
                <option value="development">Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>

              <EnvironmentBadge kind={environment} />

              {isEmptyMode ? (
                <StatusPill label="EMPTY" tone="neutral" />
              ) : apiOnline && dataMode === "auto" ? (
                <StatusPill label="LIVE" tone="success" />
              ) : (
                <StatusPill label="SANDBOX" tone="violet" title="Simulated workspace telemetry active" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1.5 text-xs text-[#667085] hover:border-[#D0D5DD] hover:text-[#101828]"
              >
                <Search size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Quick jump</span>
                <kbd className="rounded border border-[#E4E7EC] bg-white px-1 py-0.5 font-mono text-[10px] text-[#667085]">
                  ⌘K
                </kbd>
              </button>

              <select
                aria-label="Reporting date range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
                className="rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#344054]"
              >
                <option value="7d">7 days</option>
                <option value="14d">14 days</option>
                <option value="30d">30 days</option>
                <option value="90d">90 days</option>
              </select>

              {/* Compact Display & Mode Popover */}
              <div ref={prefsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setPrefsOpen((p) => !p)}
                  aria-expanded={prefsOpen}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#344054] hover:bg-[#F7F9FC]"
                >
                  <SlidersHorizontal size={13} className="text-[#667085]" aria-hidden="true" />
                  <span className="hidden md:inline">View</span>
                </button>
                {prefsOpen && (
                  <div className="surface-raised absolute right-0 top-full z-30 mt-2 w-64 p-3.5 text-xs">
                    <p className="font-bold text-[#061125]">Workspace View Settings</p>
                    <div className="mt-3 space-y-3">
                      <div>
                        <label htmlFor="tz-pref" className="block text-[11px] font-semibold text-[#475467]">
                          Timezone
                        </label>
                        <select
                          id="tz-pref"
                          value={timezone}
                          onChange={(e) => setTimezone(e.target.value as TimezoneChoice)}
                          className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1.5 font-mono text-xs text-[#344054]"
                        >
                          <option value="UTC">UTC</option>
                          <option value="Asia/Kolkata">Asia/Kolkata</option>
                          <option value="America/New_York">America/New_York</option>
                          <option value="Europe/London">Europe/London</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="mode-pref" className="block text-[11px] font-semibold text-[#475467]">
                          Telemetry Source
                        </label>
                        <select
                          id="mode-pref"
                          value={dataMode}
                          onChange={(e) => setDataMode(e.target.value as DataMode)}
                          className="mt-1 w-full rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1.5 text-xs font-medium text-[#344054]"
                        >
                          <option value="auto">{apiOnline ? "Live Workspace" : "Sandbox Telemetry"}</option>
                          <option value="sandbox">Sandbox Telemetry</option>
                          <option value="empty">Empty Workspace</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <Suspense>
                <Show when="signed-out">
                  <SignInButton>
                    <button
                      type="button"
                      className="rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                    >
                      Sign in
                    </button>
                  </SignInButton>
                  <SignUpButton>
                    <button
                      type="button"
                      className="rounded-lg bg-[#0753BE] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0269D7]"
                    >
                      Sign up
                    </button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <OrganizationSwitcher hidePersonal={false} />
                  <UserButton />
                </Show>
              </Suspense>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto min-h-[calc(100vh-120px)] max-w-[1440px] px-4 py-6 focus:outline-none md:px-7 md:py-7">
          {children}
        </main>

        <footer className="border-t border-[#E4E7EC] bg-white px-5 py-4 text-xs text-[#667085] md:px-7">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>MetricHawk — Product Intelligence Platform</span>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="font-mono">TZ: {timezone}</span>
              <Link href="/app/intelligence" className="font-semibold text-[#0753BE] hover:underline">
                All-in-One Studio
              </Link>
              <Link href="/security" className="hover:text-[#0753BE]">
                Security
              </Link>
              <Link href="/docs" className="hover:text-[#0753BE]">
                API Reference
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#060F23]/50 px-4 pt-20 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Global workspace search"
        >
          <div className="surface-raised w-full max-w-lg overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-[#E4E7EC] px-4 py-3">
              <Search size={16} className="text-[#667085]" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to studio tab, metric contract, event schema, or experiment..."
                className="w-full bg-transparent text-sm text-[#101828] placeholder:text-[#98A2B3] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded px-1.5 py-0.5 font-mono text-[11px] text-[#667085] hover:bg-[#F2F4F7]"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 divide-y divide-[#E4E7EC] overflow-y-auto">
              {searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#667085]">No matching workspace objects.</div>
              ) : (
                searchResults.map((res, i) => (
                  <button
                    key={`${res.href}-${res.label}-${i}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(res.href);
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#F7F9FC]"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#101828]">{res.label}</p>
                      <p className="font-mono text-[11px] text-[#667085]">{res.sub}</p>
                    </div>
                    <span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-semibold text-[#344054]">
                      {res.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
