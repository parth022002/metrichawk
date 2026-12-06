"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect } from "react";

export function ConfirmDialog({
  open,
  title,
  description,
  impactSummary,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  impactSummary?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060F23]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="surface-raised w-full max-w-md overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                destructive ? "bg-[#FEF3F2] text-[#B42318]" : "bg-[#EFF8FF] text-[#0753BE]"
              }`}
            >
              <AlertTriangle size={16} aria-hidden="true" />
            </div>
            <h2 id="confirm-dialog-title" className="text-base font-semibold text-[#101828]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-md p-1 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-[#344054]">
          <p>{description}</p>
          {impactSummary && (
            <div className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-3 text-xs text-[#344054]">
              <span className="font-semibold text-[#101828]">Impact: </span>
              {impactSummary}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E4E7EC] bg-[#F7F9FC] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F2F4F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold text-white ${
              destructive ? "bg-[#B42318] hover:bg-[#912018]" : "bg-[#0753BE] hover:bg-[#0269D7]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
