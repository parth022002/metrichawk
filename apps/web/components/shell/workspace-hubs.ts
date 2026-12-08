import type { ComponentType } from "react";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Boxes,
  CheckSquare,
  ClipboardCheck,
  Code2,
  FileCode2,
  FlaskConical,
  GitBranch,
  Home,
  KeyRound,
  Layers3,
  LineChart,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

export interface HubTabItem {
  href: string;
  label: string;
  shortLabel?: string;
}

export interface PrimaryNavHub {
  id: "overview" | "studio" | "data" | "experiments" | "settings";
  href: string;
  label: string;
  subtitle: string;
  badge?: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  matchPrefixes: string[];
  tabs: HubTabItem[];
}

export const PRIMARY_HUBS: PrimaryNavHub[] = [
  {
    id: "overview",
    href: "/app",
    label: "Overview",
    subtitle: "Quickstart & health pulse",
    icon: Home,
    matchPrefixes: ["/app"],
    tabs: [],
  },
  {
    id: "studio",
    href: "/app/intelligence",
    label: "All-in-One Studio",
    subtitle: "Every tool in one tabbed screen",
    badge: "ONE-TAB",
    icon: Sparkles,
    matchPrefixes: ["/app/intelligence"],
    tabs: [],
  },
  {
    id: "data",
    href: "/app/events/quality",
    label: "Data & Metrics",
    subtitle: "Schemas, KPIs, funnels & cohorts",
    icon: BarChart3,
    matchPrefixes: ["/app/events", "/app/metrics", "/app/analytics", "/app/integrations"],
    tabs: [
      { href: "/app/events/quality", label: "Event Quality" },
      { href: "/app/events/dictionary", label: "Event Dictionary" },
      { href: "/app/metrics", label: "Metric Registry" },
      { href: "/app/analytics/health", label: "Product Health" },
      { href: "/app/analytics/funnels", label: "Funnels" },
      { href: "/app/analytics/cohorts", label: "Cohorts" },
      { href: "/app/analytics/adoption", label: "Feature Adoption" },
      { href: "/app/integrations", label: "SDK & Setup" },
    ],
  },
  {
    id: "experiments",
    href: "/app/experiments",
    label: "Experiments & AI",
    subtitle: "Plans, SRM preflight, CACE & briefs",
    icon: FlaskConical,
    matchPrefixes: ["/app/experiments", "/app/decisions"],
    tabs: [
      { href: "/app/experiments", label: "Experiment Plans" },
      { href: "/app/experiments/preflight", label: "Preflight Gate" },
      { href: "/app/experiments/results", label: "Results & CACE" },
      { href: "/app/decisions", label: "AI Decision Records" },
    ],
  },
  {
    id: "settings",
    href: "/app/governance",
    label: "Settings & Privacy",
    subtitle: "Audit logs, keys, products & team",
    icon: ShieldCheck,
    matchPrefixes: ["/app/governance", "/app/keys", "/app/products", "/app/team"],
    tabs: [
      { href: "/app/governance", label: "Privacy & Audit" },
      { href: "/app/keys", label: "Ingestion Keys" },
      { href: "/app/products", label: "Products & Envs" },
      { href: "/app/team", label: "Team & Roles" },
    ],
  },
];

export const ALL_SEARCHABLE_PAGES: Array<{
  href: string;
  label: string;
  group: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}> = [
  { href: "/app", label: "Overview", group: "Workspace", icon: Home },
  { href: "/app/intelligence", label: "All-in-One Studio (All Features in One Tab)", group: "Studio", icon: Sparkles },
  { href: "/app/events/quality", label: "Event Quality Centre", group: "Data & Metrics", icon: Activity },
  { href: "/app/events/dictionary", label: "Event Dictionary", group: "Data & Metrics", icon: FileCode2 },
  { href: "/app/metrics", label: "Metric Registry", group: "Data & Metrics", icon: BookOpenCheck },
  { href: "/app/analytics/health", label: "Product Health", group: "Data & Metrics", icon: BarChart3 },
  { href: "/app/analytics/funnels", label: "Funnel Builder", group: "Data & Metrics", icon: GitBranch },
  { href: "/app/analytics/cohorts", label: "Cohort Explorer", group: "Data & Metrics", icon: Layers3 },
  { href: "/app/analytics/adoption", label: "Feature Adoption", group: "Data & Metrics", icon: LineChart },
  { href: "/app/integrations", label: "Integration Setup & SDK", group: "Data & Metrics", icon: Code2 },
  { href: "/app/experiments", label: "Experiment Plans", group: "Experiments & AI", icon: FlaskConical },
  { href: "/app/experiments/preflight", label: "Preflight Gate", group: "Experiments & AI", icon: ShieldAlert },
  { href: "/app/experiments/results", label: "Results & CACE", group: "Experiments & AI", icon: CheckSquare },
  { href: "/app/decisions", label: "AI Decision Records", group: "Experiments & AI", icon: ClipboardCheck },
  { href: "/app/governance", label: "Privacy & Audit", group: "Settings & Privacy", icon: ShieldCheck },
  { href: "/app/keys", label: "Ingestion Keys", group: "Settings & Privacy", icon: KeyRound },
  { href: "/app/products", label: "Products & Envs", group: "Settings & Privacy", icon: Boxes },
  { href: "/app/team", label: "Team & Roles", group: "Settings & Privacy", icon: Users },
];

export function getHubForPath(pathname: string): PrimaryNavHub {
  if (pathname === "/app") return PRIMARY_HUBS[0];
  for (const hub of PRIMARY_HUBS.slice(1)) {
    if (hub.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return hub;
    }
  }
  return PRIMARY_HUBS[0];
}
