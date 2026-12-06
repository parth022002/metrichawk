export type EnvironmentKind = "development" | "staging" | "production";
export type WorkspaceRole = "owner" | "admin" | "analyst" | "read_only";
export type DateRangePreset = "7d" | "14d" | "30d" | "90d";
export type TimezoneChoice = "UTC" | "Asia/Kolkata" | "America/New_York" | "Europe/London";
export type DataMode = "auto" | "sandbox" | "empty";

export type DataMaturity =
  | "Observed"
  | "Synthetic"
  | "Estimated"
  | "Incomplete"
  | "Provisional"
  | "Mature";

export type AnalyticalQuality =
  | "Valid"
  | "Valid with warnings"
  | "Not enough data"
  | "Provisional"
  | "Incomplete"
  | "Invalid";

export type EventQualityStatus =
  | "VALID"
  | "INVALID"
  | "UNEXPECTED"
  | "OUT_OF_DATE"
  | "LATE"
  | "MISSING_PROPERTY"
  | "DUPLICATE"
  | "QUARANTINED";

export type AlertSeverity = "Critical" | "High" | "Medium" | "Low";

export type SchemaLifecycle = "draft" | "review" | "approved" | "deprecated" | "retired" | "rejected";

export type PreflightCheckStatus = "PASS" | "WARNING" | "BLOCKED" | "NOT_RUN";

export type ExperimentConclusion =
  | "Valid"
  | "Inconclusive"
  | "Underpowered"
  | "Blocked"
  | "Running";

export type DecisionAction = "ship" | "iterate" | "stop" | "continue" | "inconclusive";

export interface ProductRecord {
  id: string;
  name: string;
  slug: string;
  status: "audit_pending" | "connected" | "demo_fallback";
  hostType: string;
  owner: string;
  environments: EnvironmentRecord[];
}

export interface EnvironmentRecord {
  id: string;
  name: string;
  kind: EnvironmentKind;
  lastEventAt: string | null;
  lateGraceHours: number;
}

export interface SchemaPropertySpec {
  name: string;
  type: "string" | "number" | "integer" | "boolean" | "enum";
  required: boolean;
  allowedValues?: string[];
  piiClass: "none" | "pseudonymous_id" | "enum_safe" | "bucket_safe";
  description: string;
  example: string;
}

export interface EventSchemaContract {
  id: string;
  event_name: string;
  display_name: string;
  version: number;
  status: SchemaLifecycle;
  source: "client" | "server" | "client_or_server";
  owner: string;
  description: string;
  properties: SchemaPropertySpec[];
  observedVolume7d: number;
  invalidRatePct: number;
  lastSeenAt: string | null;
  changeNote: string;
  previousVersionProperties?: SchemaPropertySpec[];
}

export interface QualityDiagnosticRow {
  id: string;
  event_id: string;
  event_name: string;
  contract_version: number | null;
  status: EventQualityStatus;
  severity: AlertSeverity;
  source: "browser_sdk" | "server_sdk" | "server_api";
  environment: EnvironmentKind;
  count: number;
  expectedCount: number | null;
  issueReason: string;
  expectedRule: string;
  observedShape: string;
  remediation: string;
  owner: string;
  firstSeenAt: string;
  lastSeenAt: string;
  acknowledgement: "open" | "acknowledged" | "verifying" | "resolved";
}

export interface IngestionKeyMeta {
  id: string;
  key_prefix: string;
  product_id: string;
  environment_id: string;
  environment_kind: EnvironmentKind;
  source: "browser_sdk" | "server_sdk" | "server_api";
  status: "active" | "revoked";
  created_at: string;
  last_rotated_at: string | null;
  revoked_at: string | null;
}

export interface MetricContractRecord {
  id: string;
  slug: string;
  name: string;
  version: number;
  status: "draft" | "review" | "approved" | "deprecated";
  category: "Activation" | "Conversion" | "Engagement" | "Retention" | "Adoption" | "Reliability";
  owner: string;
  business_question: string;
  unit: string;
  unit_of_analysis: "user" | "account" | "session" | "event";
  numerator_definition: string;
  denominator_definition: string;
  eligible_population: string;
  exclusions: string;
  window_spec: string;
  timezone_policy: string;
  maturity_policy: string;
  required_events: string[];
  known_limitations: string;
  current_value: number | null;
  numerator_count: number | null;
  denominator_count: number | null;
  eligible_count: number | null;
  previous_value: number | null;
  maturity: DataMaturity;
  quality: AnalyticalQuality;
  freshness_minutes: number;
  used_in_experiments: string[];
  used_in_surfaces: string[];
}

export interface HealthSeriesPoint {
  date: string;
  activationRate: number | null;
  signupConversion: number | null;
  validEventRate: number;
  acceptedEvents: number;
  annotation?: string;
}

export interface FunnelStepDef {
  id: string;
  event_name: string;
  label: string;
  propertyFilter?: string;
  users: number;
  medianSecondsFromPrev: number | null;
}

export interface CohortRowData {
  cohortDate: string;
  cohortSize: number;
  entryEvent: string;
  cells: Array<{
    dayOffset: number;
    retainedUsers: number | null;
    ratePct: number | null;
    maturity: "MATURE" | "PROVISIONAL" | "INCOMPLETE";
  }>;
}

export interface FeatureAdoptionRow {
  featureKey: string;
  featureName: string;
  owner: string;
  eligibleUsers: number;
  exposedUsers: number;
  meaningfullyActiveUsers: number;
  medianTimeToFirstUseHours: number;
  repeatUseRatePct: number;
  maturity: DataMaturity;
}

export interface SavedSegmentRecord {
  id: string;
  name: string;
  version: number;
  owner: string;
  dimensions: string[];
  filterSummary: string;
  memberCount: number;
  smallCellWarning: boolean;
  updatedAt: string;
}

export interface ExperimentVariantArm {
  key: string;
  name: string;
  allocationPct: number;
  assigned: number;
  exposed: number;
  dualExposed: number;
  outcomes: number;
  meanValue?: number;
  stdDev?: number;
}

export interface DailyAssignmentStratum {
  date: string;
  controlAssigned: number;
  treatmentAssigned: number;
  note?: string;
}

export interface CovariateCheckItem {
  trait: string;
  smd: number;
}

export interface ExperimentRecord {
  id: string;
  name: string;
  status: "draft" | "preflight" | "running" | "completed" | "blocked";
  plan_version: number;
  hypothesis: string;
  eligibility: string;
  exclusions: string;
  randomization_unit: "user" | "account" | "session";
  exposure_event: string;
  primary_metric_id: string;
  primary_metric_name: string;
  primary_metric_version: number;
  guardrail_metric_ids: string[];
  mde_absolute_pp: number;
  baseline_rate_pct: number;
  target_power: number;
  alpha: number;
  horizon_days: number;
  days_elapsed: number;
  stop_rule: string;
  owner: string;
  analysis_run_id: string;
  filters_hash: string;
  conclusion: ExperimentConclusion;
  variants: [ExperimentVariantArm, ExperimentVariantArm];
  daily_strata: DailyAssignmentStratum[];
  covariates: CovariateCheckItem[];
  guardrails: Array<{
    metricName: string;
    controlVal: string;
    treatmentVal: string;
    deltaLabel: string;
    status: "PASS" | "WARNING" | "BLOCKED";
  }>;
  event_quality_ok: boolean;
  event_quality_note: string;
  created_at: string;
}

export interface DecisionRecordItem {
  id: string;
  experiment_id: string;
  experiment_name: string;
  analysis_run_id: string;
  metric_version: number;
  filters_hash: string;
  decision: DecisionAction;
  rationale: string;
  expected_outcome: string;
  caveats: string[];
  approver_user_id: string;
  owner_user_id: string;
  follow_up_at: string;
  revision: number;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  occurred_at: string;
  actor_user_id: string;
  actor_role: WorkspaceRole;
  action: string;
  target_type: string;
  target_id: string;
  outcome: "allowed" | "denied";
  safe_metadata: Record<string, string | number | boolean>;
}

export interface RetentionJobRecord {
  id: string;
  scope: string;
  data_class: "raw_events" | "identity_links" | "derived_runs" | "exports";
  reason_code: string;
  status: "completed" | "running" | "pending_legal_policy";
  records_affected: number | null;
  requested_by: string;
  requested_at: string;
  completed_at: string | null;
}

export interface ExportHistoryRecord {
  id: string;
  report_name: string;
  format: "CSV" | "JSON";
  environment: EnvironmentKind;
  filters_hash: string;
  metric_versions: string[];
  row_count: number;
  exported_by: string;
  exported_at: string;
  formula_sanitized: boolean;
}
