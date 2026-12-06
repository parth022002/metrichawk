"use client";

import { HelpCircle, Clock, ArrowUpRight } from "lucide-react";
import type { MetricContractRecord } from "@/lib/types";
import { AnalyticalQualityBadge, DataMaturityBadge } from "./status-badge";

export function KpiCard({
  metric,
  onInspectCalculation,
  isSynthetic = true,
}: {
  metric: MetricContractRecord;
  onInspectCalculation?: (metric: MetricContractRecord) => void;
  isSynthetic?: boolean;
}) {
  const delta =
    metric.current_value !== null && metric.previous_value !== null
      ? Number((metric.current_value - metric.previous_value).toFixed(2))
      : null;

  return (
    <article className="surface-card flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#101828]">{metric.name}</h3>
              <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#344054]">
                v{metric.version}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-[#667085]">{metric.slug}</p>
          </div>
          <AnalyticalQualityBadge state={metric.quality} />
        </div>

        <div className="mt-4 flex items-baseline gap-2.5">
          <span className="text-[28px] font-bold leading-9 tracking-tight text-[#061125] tabular-nums">
            {metric.current_value !== null ? `${metric.current_value}${metric.unit === "%" ? "%" : ` ${metric.unit}`}` : "—"}
          </span>
          {delta !== null && (
            <span
              className={`text-xs font-semibold tabular-nums ${
                metric.slug === "parse_failure_rate"
                  ? delta <= 0
                    ? "text-[#15803D]"
                    : "text-[#B42318]"
                  : delta >= 0
                  ? "text-[#15803D]"
                  : "text-[#B42318]"
              }`}
            >
              {delta >= 0 ? "+" : ""}
              {delta}
              {metric.unit === "%" ? " pp" : ` ${metric.unit}`} vs prior
            </span>
          )}
        </div>

        {metric.numerator_count !== null && metric.denominator_count !== null && (
          <p className="mt-2 text-xs text-[#344054] tabular-nums">
            <span className="font-semibold">{metric.numerator_count.toLocaleString()}</span> /{" "}
            <span className="font-semibold">{metric.denominator_count.toLocaleString()}</span>{" "}
            <span className="text-[#667085]">
              ({metric.unit_of_analysis}s
              {metric.eligible_count && metric.eligible_count !== metric.denominator_count
                ? ` · ${metric.eligible_count.toLocaleString()} eligible`
                : ""}
              )
            </span>
          </p>
        )}
      </div>

      <div className="mt-4 border-t border-[#E4E7EC] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <DataMaturityBadge state={isSynthetic ? "Synthetic" : metric.maturity} />
            {isSynthetic && metric.maturity !== "Synthetic" && <DataMaturityBadge state={metric.maturity} />}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#667085] tabular-nums">
            <Clock size={11} aria-hidden="true" />
            {metric.freshness_minutes}m ago
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#667085]">
          <span className="truncate">{metric.window_spec}</span>
          {onInspectCalculation && (
            <button
              type="button"
              onClick={() => onInspectCalculation(metric)}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0753BE] hover:text-[#0269D7]"
            >
              <HelpCircle size={12} aria-hidden="true" />
              How calculated?
              <ArrowUpRight size={11} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
