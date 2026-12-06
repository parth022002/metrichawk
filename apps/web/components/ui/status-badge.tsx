import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  HelpCircle,
  Lock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  AnalyticalQuality,
  DataMaturity,
  EnvironmentKind,
  EventQualityStatus,
  PreflightCheckStatus,
  SchemaLifecycle,
} from "@/lib/types";

type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "violet";

const TONE_CLASSES: Record<Tone, string> = {
  success: "border-emerald-200 bg-[#ECFDF3] text-[#15803D]",
  warning: "border-amber-200 bg-[#FFFAEB] text-[#B54708]",
  danger: "border-red-200 bg-[#FEF3F2] text-[#B42318]",
  info: "border-blue-200 bg-[#EFF8FF] text-[#175CD3]",
  neutral: "border-[#E4E7EC] bg-[#F2F4F7] text-[#344054]",
  violet: "border-indigo-200 bg-indigo-50 text-[#392AA2]",
};

export function StatusPill({
  label,
  tone = "neutral",
  icon: Icon,
  title,
}: {
  label: string;
  tone?: Tone;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {Icon && <Icon size={12} aria-hidden="true" className="shrink-0" />}
      <span>{label}</span>
    </span>
  );
}

export function DataMaturityBadge({ state }: { state: DataMaturity }) {
  switch (state) {
    case "Mature":
      return <StatusPill label="Mature" tone="success" icon={CheckCircle2} />;
    case "Observed":
      return <StatusPill label="Observed" tone="info" icon={CheckCircle2} />;
    case "Synthetic":
      return (
        <StatusPill
          label="Synthetic sample"
          tone="violet"
          icon={FlaskConical}
          title="Sample workspace data — not actual customer activity"
        />
      );
    case "Provisional":
      return <StatusPill label="Provisional" tone="warning" icon={Clock} />;
    case "Incomplete":
      return <StatusPill label="Incomplete" tone="warning" icon={AlertTriangle} />;
    case "Estimated":
      return <StatusPill label="Estimated" tone="neutral" icon={Sparkles} />;
  }
}

export function AnalyticalQualityBadge({ state }: { state: AnalyticalQuality }) {
  switch (state) {
    case "Valid":
      return <StatusPill label="Valid" tone="success" icon={CheckCircle2} />;
    case "Valid with warnings":
      return <StatusPill label="Valid with warnings" tone="warning" icon={AlertTriangle} />;
    case "Provisional":
      return <StatusPill label="Provisional" tone="warning" icon={Clock} />;
    case "Incomplete":
      return <StatusPill label="Incomplete" tone="warning" icon={AlertTriangle} />;
    case "Not enough data":
      return <StatusPill label="Not enough data" tone="info" icon={HelpCircle} />;
    case "Invalid":
      return <StatusPill label="Invalid" tone="danger" icon={ShieldAlert} />;
  }
}

export function EventStatusBadge({ status }: { status: EventQualityStatus }) {
  switch (status) {
    case "VALID":
      return <StatusPill label="VALID" tone="success" icon={CheckCircle2} />;
    case "INVALID":
      return <StatusPill label="INVALID" tone="danger" icon={AlertCircle} />;
    case "MISSING_PROPERTY":
      return <StatusPill label="MISSING PROPERTY" tone="danger" icon={AlertCircle} />;
    case "QUARANTINED":
      return <StatusPill label="QUARANTINED (PII)" tone="danger" icon={Lock} />;
    case "UNEXPECTED":
      return <StatusPill label="UNEXPECTED" tone="warning" icon={AlertTriangle} />;
    case "OUT_OF_DATE":
      return <StatusPill label="OUT OF DATE" tone="neutral" icon={Clock} />;
    case "LATE":
      return <StatusPill label="LATE" tone="info" icon={Clock} />;
    case "DUPLICATE":
      return <StatusPill label="DUPLICATE" tone="neutral" icon={CheckCircle2} />;
  }
}

export function PreflightStatusBadge({ status }: { status: PreflightCheckStatus }) {
  switch (status) {
    case "PASS":
      return <StatusPill label="PASS" tone="success" icon={CheckCircle2} />;
    case "WARNING":
      return <StatusPill label="WARNING" tone="warning" icon={AlertTriangle} />;
    case "BLOCKED":
      return <StatusPill label="BLOCKED" tone="danger" icon={ShieldAlert} />;
    case "NOT_RUN":
      return <StatusPill label="NOT RUN" tone="neutral" icon={Clock} />;
  }
}

export function SchemaLifecycleBadge({ status }: { status: SchemaLifecycle }) {
  switch (status) {
    case "approved":
      return <StatusPill label="Approved" tone="success" icon={CheckCircle2} />;
    case "review":
      return <StatusPill label="In review" tone="info" icon={Clock} />;
    case "draft":
      return <StatusPill label="Draft" tone="neutral" />;
    case "deprecated":
      return <StatusPill label="Deprecated" tone="warning" icon={AlertTriangle} />;
    case "retired":
      return <StatusPill label="Retired" tone="neutral" icon={Lock} />;
    case "rejected":
      return <StatusPill label="Rejected" tone="danger" icon={AlertCircle} />;
  }
}

export function EnvironmentBadge({ kind }: { kind: EnvironmentKind }) {
  if (kind === "production") {
    return <StatusPill label="PRODUCTION" tone="danger" icon={Lock} />;
  }
  if (kind === "staging") {
    return <StatusPill label="STAGING" tone="warning" />;
  }
  return <StatusPill label="DEVELOPMENT" tone="info" />;
}
