"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { getHubForPath } from "@/components/shell/workspace-hubs";

export function PageHeader({
  eyebrow,
  title,
  description,
  engineTag,
  action,
  showHubTabs = true,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  engineTag?: string;
  action?: React.ReactNode;
  showHubTabs?: boolean;
}) {
  const pathname = usePathname() || "/app";
  const hub = getHubForPath(pathname);
  const resolvedEyebrow = eyebrow ?? hub.label;

  return (
    <div className="mb-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0753BE]">
              {resolvedEyebrow}
            </span>
            {engineTag && (
              <span className="inline-flex items-center rounded-md border border-[#BFDBFE] bg-[#EFF8FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0753BE]">
                {engineTag}
              </span>
            )}
          </div>
          <h1 className="font-display text-[26px] font-bold leading-8 tracking-[-0.025em] text-[#061125] sm:text-[28px]">
            {title}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#475467]">{description}</p>
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>

      {showHubTabs && hub.tabs.length > 0 && (
        <nav
          aria-label={`${hub.label} sections`}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] bg-white px-2.5 py-2 shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-1">
            {hub.tabs.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#0753BE] text-white shadow-xs"
                      : "text-[#475467] hover:bg-[#F7F9FC] hover:text-[#061125]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
          <Link
            href="/app/intelligence"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF8FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#0753BE] transition hover:bg-[#DBEAFE]"
          >
            <Sparkles size={12} aria-hidden="true" />
            Open All-in-One Studio
          </Link>
        </nav>
      )}
    </div>
  );
}
