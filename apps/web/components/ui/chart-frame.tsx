"use client";

import { useState } from "react";
import { Download, Table2, BarChart2 } from "lucide-react";

export function ChartFrame({
  title,
  subtitle,
  scopeText,
  children,
  tableHeaders,
  tableRows,
  onExportCsv,
}: {
  title: string;
  subtitle: string;
  scopeText: string;
  children: React.ReactNode;
  tableHeaders: string[];
  tableRows: Array<Array<string | number | null>>;
  onExportCsv?: () => void;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-[#101828]">{title}</h2>
          <p className="mt-0.5 text-xs text-[#667085]">{subtitle}</p>
          <p className="mt-1.5 font-mono text-[11px] text-[#475467]">{scopeText}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-0.5" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setView("chart")}
              aria-pressed={view === "chart"}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                view === "chart" ? "bg-white text-[#061125] shadow-sm" : "text-[#667085] hover:text-[#101828]"
              }`}
            >
              <BarChart2 size={13} aria-hidden="true" />
              Chart
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              aria-pressed={view === "table"}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                view === "table" ? "bg-white text-[#061125] shadow-sm" : "text-[#667085] hover:text-[#101828]"
              }`}
            >
              <Table2 size={13} aria-hidden="true" />
              Table
            </button>
          </div>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F7F9FC]"
            >
              <Download size={13} aria-hidden="true" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      <div className="p-5">
        {view === "chart" ? (
          children
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                <tr>
                  {tableHeaders.map((h) => (
                    <th key={h} className="px-3 py-2.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {tableRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F7F9FC]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3 py-2.5 ${cIdx === 0 ? "font-medium text-[#101828]" : "text-[#344054] tabular-nums"}`}
                      >
                        {cell === null ? "Incomplete / unobserved" : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
