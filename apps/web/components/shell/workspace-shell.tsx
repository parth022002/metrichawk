"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Boxes,
  CheckSquare,
  ChevronDown,
  ClipboardCheck,
  Code2,
  Database,
  FileCode2,
  FlaskConical,
  GitBranch,
  Home,
  KeyRound,
  Layers3,
  LineChart,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { OrganizationSwitcher, Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/components/workspace-context";
import { EnvironmentBadge, StatusPill } from "@/components/ui/status-badge";
import type { DataMode, DateRangePreset, EnvironmentKind, TimezoneChoice, WorkspaceRole } from "@/lib/types";

interface NavGroup {
  label: string;
  items: Array<{ href: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/app", label: "Overview", icon: Home },
      { href: "/app/products", label: "Products & envs", icon: Boxes },
      { href: "/app/team", label: "Team & roles", icon: Users },
    ],
  },
  {
    label: "Instrumentation",
    items: [
      { href: "/app/integrations", label: "Integration setup", icon: Code2 },
      { href: "/app/events/quality", label: "Event Quality Centre", icon: Activity },
      { href: "/app/events/dictionary", label: "Event Dictionary", icon: FileCode2 },
      { href: "/app/keys", label: "Ingestion keys", icon: KeyRound },
    ],
  },
  {
    label: "Measurement",
    items: [
      { href: "/app/metrics", label: "Metric Registry", icon: BookOpenCheck },
      { href: "/app/analytics/health", label: "Product Health", icon: BarChart3 },
      { href: "/app/analytics/funnels", label: "Funnel Builder", icon: GitBranch },
      { href: "/app/analytics/cohorts", label: "Cohort Explorer", icon: Layers3 },
      { href: "/app/analytics/adoption", label: "Feature Adoption", icon: LineChart },
      { href: "/app/intelligence", label: "ML, Marketing & Web Audit", icon: Sparkles },
    ],
  },
  {
    label: "Experimentation",
    items: [
      { href: "/app/experiments", label: "Experiment Plans", icon: FlaskConical },
      { href: "/app/experiments/preflight", label: "Preflight Gate", icon: ShieldAlert },
      { href: "/app/experiments/results", label: "Results & CACE", icon: CheckSquare },
      { href: "/app/decisions", label: "Decision Records", icon: ClipboardCheck },
    ],
  },
  {
    label: "Governance",
    items: [{ href: "/app/governance", label: "Audit, Retention & Privacy", icon: ShieldCheck }],
  },
];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ type: "Page", label: i.label, sub: g.label, href: i.href })));
    const schemaItems = schemas.map((s) => ({ type: "Event", label: s.event_name, sub: `v${s.version} · ${s.status}`, href: "/app/events/dictionary" }));
    const metricItems = metrics.map((m) => ({ type: "Metric", label: m.name, sub: `${m.slug} · v${m.version}`, href: "/app/metrics" }));
    const expItems = experiments.map((ex) => ({ type: "Experiment", label: ex.name, sub: ex.status, href: "/app/experiments/preflight" }));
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
            <span className="block text-sm font-bold tracking-tight text-[#061125]">MetricHawk</span>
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

      <div className="border-b border-[#E4E7EC] px-3.5 py-3">
        <label htmlFor="sidebar-product-select" className="block text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
          Host product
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

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#667085]">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                      active
                        ? "bg-[#EFF8FF] text-[#0753BE] font-semibold"
                        : "text-[#344054] hover:bg-[#F7F9FC] hover:text-[#101828]"
                    }`}
                  >
                    <Icon size={15} className={active ? "text-[#0753BE]" : "text-[#667085]"} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#E4E7EC] p-3.5">
        <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#101828]">Access role</span>
            <span className="font-mono text-[10px] uppercase text-[#667085]">{role}</span>
          </div>
          <select
            aria-label="Workspace access role"
            value={role}
            onChange={(e) => setRole(e.target.value as WorkspaceRole)}
            className="mt-1.5 w-full rounded-md border border-[#E4E7EC] bg-white px-2 py-1 text-xs font-medium text-[#344054]"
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
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] border-r border-[#E4E7EC] bg-white lg:block">
        {SidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-[#060F23]/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-50 w-[264px] max-w-[85vw] border-r border-[#E4E7EC] bg-white shadow-xl">
            {SidebarContent}
          </div>
        </div>
      )}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-10 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-sm">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2 md:px-7">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] bg-white p-2 text-[#344054] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu size={17} />
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs text-[#667085]">
                  <Database size={13} className="text-[#0753BE]" aria-hidden="true" />
                  <span className="font-semibold text-[#061125]">{activeProduct.name}</span>
                </div>
                <select
                  aria-label="Active environment"
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as EnvironmentKind)}
                  className="rounded-md border border-[#E4E7EC] bg-[#F7F9FC] px-2 py-1 text-xs font-semibold text-[#344054]"
                >
                  <option value="development">Development</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
                <EnvironmentBadge kind={environment} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-2.5 py-1.5 text-xs text-[#667085] hover:border-[#D0D5DD] hover:text-[#101828]"
              >
                <Search size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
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
                <option value="7d">Last 7 days</option>
                <option value="14d">Last 14 days</option>
                <option value="30d">Last 30 days</option>
                <option value="90d">Last 90 days</option>
              </select>

              <select
                aria-label="Display timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value as TimezoneChoice)}
                className="hidden rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 font-mono text-xs text-[#344054] sm:block"
              >
                <option value="UTC">UTC</option>
                <option value="Asia/Kolkata">Asia/Kolkata</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </select>

              <select
                aria-label="Workspace data mode"
                value={dataMode}
                onChange={(e) => setDataMode(e.target.value as DataMode)}
                className="rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#344054]"
              >
                <option value="auto">{apiOnline ? "Live Workspace" : "Sandbox Telemetry"}</option>
                <option value="sandbox">Sandbox Telemetry</option>
                <option value="empty">Empty Workspace</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] bg-[#F7F9FC] px-4 py-1.5 text-[11px] text-[#475467] md:px-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#101828]">Context:</span>
              <span className="font-mono">
                {workspaceName} / {activeProduct.slug} / {environment} · {dateRange} · {timezone}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {isEmptyMode ? (
                <StatusPill label="NO TELEMETRY" tone="neutral" />
              ) : apiOnline && dataMode === "auto" ? (
                <StatusPill label="LIVE CONNECTED" tone="success" />
              ) : (
                <StatusPill
                  label="SANDBOX STREAM"
                  tone="violet"
                  title="Simulated product telemetry active until your live backend URL responds"
                />
              )}
              <Link href="/docs" className="font-semibold text-[#0753BE] hover:underline">
                Docs
              </Link>
              <Suspense>
                <Show when="signed-out">
                  <SignInButton>
                    <button
                      type="button"
                      className="rounded border border-[#E4E7EC] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#061125] hover:bg-[#F2F4F7]"
                    >
                      Sign in
                    </button>
                  </SignInButton>
                  <SignUpButton>
                    <button
                      type="button"
                      className="rounded border border-[#E4E7EC] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0753BE] hover:bg-[#EFF8FF]"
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

        <main id="main-content" tabIndex={-1} className="mx-auto min-h-[calc(100vh-128px)] max-w-[1440px] px-4 py-6 focus:outline-none md:px-7 md:py-8">
          {children}
        </main>

        <footer className="border-t border-[#E4E7EC] bg-white px-5 py-4 text-xs text-[#667085] md:px-7">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>MetricHawk — Product Intelligence Platform</span>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="font-mono">Timezone: {timezone}</span>
              <Link href="/security" className="hover:text-[#0753BE]">Security</Link>
              <Link href="/docs" className="hover:text-[#0753BE]">API Reference</Link>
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
                placeholder="Jump to screen, event schema, metric contract, or experiment..."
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
