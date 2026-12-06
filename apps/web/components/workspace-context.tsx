"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth, useOrganization } from "@clerk/nextjs";
import { checkApiLive } from "@/lib/api-client";
import {
  SANDBOX_ADOPTION,
  SANDBOX_AUDIT_LOG,
  SANDBOX_COHORTS,
  SANDBOX_DECISIONS,
  SANDBOX_EXPERIMENTS,
  SANDBOX_EXPORTS,
  SANDBOX_FUNNEL_STEPS,
  SANDBOX_HEALTH_SERIES,
  SANDBOX_KEYS,
  SANDBOX_METRICS,
  SANDBOX_PRODUCTS,
  SANDBOX_QUALITY_ISSUES,
  SANDBOX_RETENTION_JOBS,
  SANDBOX_SCHEMAS,
  SANDBOX_SEGMENTS,
} from "@/lib/sandbox-data";
import type {
  AuditLogEntry,
  CohortRowData,
  DataMode,
  DateRangePreset,
  DecisionAction,
  DecisionRecordItem,
  EnvironmentKind,
  EventSchemaContract,
  ExperimentRecord,
  ExportHistoryRecord,
  FeatureAdoptionRow,
  FunnelStepDef,
  HealthSeriesPoint,
  IngestionKeyMeta,
  MetricContractRecord,
  ProductRecord,
  QualityDiagnosticRow,
  RetentionJobRecord,
  SavedSegmentRecord,
  SchemaLifecycle,
  TimezoneChoice,
  WorkspaceRole,
} from "@/lib/types";

interface WorkspaceContextValue {
  workspaceName: string;
  products: ProductRecord[];
  productId: string;
  setProductId: (id: string) => void;
  activeProduct: ProductRecord;
  environment: EnvironmentKind;
  setEnvironment: (env: EnvironmentKind) => void;
  dateRange: DateRangePreset;
  setDateRange: (range: DateRangePreset) => void;
  timezone: TimezoneChoice;
  setTimezone: (tz: TimezoneChoice) => void;
  role: WorkspaceRole;
  setRole: (role: WorkspaceRole) => void;
  dataMode: DataMode;
  setDataMode: (mode: DataMode) => void;
  apiOnline: boolean;
  isEmptyMode: boolean;

  schemas: EventSchemaContract[];
  qualityIssues: QualityDiagnosticRow[];
  keys: IngestionKeyMeta[];
  metrics: MetricContractRecord[];
  healthSeries: HealthSeriesPoint[];
  funnelSteps: FunnelStepDef[];
  cohorts: CohortRowData[];
  adoptionRows: FeatureAdoptionRow[];
  segments: SavedSegmentRecord[];
  experiments: ExperimentRecord[];
  decisions: DecisionRecordItem[];
  auditLog: AuditLogEntry[];
  retentionJobs: RetentionJobRecord[];
  exportHistory: ExportHistoryRecord[];

  createIngestionKey: (source: "browser_sdk" | "server_sdk" | "server_api") => { rawKey: string; key: IngestionKeyMeta } | null;
  revokeIngestionKey: (keyId: string) => void;
  transitionSchemaStatus: (schemaId: string, nextStatus: SchemaLifecycle) => void;
  acknowledgeQualityIssue: (issueId: string, nextState: QualityDiagnosticRow["acknowledgement"]) => void;
  simulateSmokeTest: (scenario: "valid" | "duplicate" | "missing_property" | "pii_blocked" | "unknown_event") => {
    status: "accepted" | "duplicate" | "rejected";
    code: string;
    message: string;
  };
  addMetricContract: (draft: Omit<MetricContractRecord, "id" | "version" | "status" | "current_value" | "numerator_count" | "denominator_count" | "eligible_count" | "previous_value" | "maturity" | "quality" | "freshness_minutes" | "used_in_experiments" | "used_in_surfaces">) => void;
  approveMetricContract: (metricId: string) => void;
  addExperimentPlan: (exp: ExperimentRecord) => void;
  saveDecisionRecord: (input: {
    experiment_id: string;
    decision: DecisionAction;
    rationale: string;
    expected_outcome: string;
    caveats: string[];
    owner_user_id: string;
    follow_up_at: string;
  }) => DecisionRecordItem | null;
  recordExport: (reportName: string, format: "CSV" | "JSON", rowCount: number, metricVersions: string[]) => void;
  requestRetentionErasure: (scope: string, dataClass: RetentionJobRecord["data_class"], reasonCode: string) => void;
  addProduct: (name: string, slug: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken, orgId } = useAuth();
  const { organization } = useOrganization();
  const [products, setProducts] = useState<ProductRecord[]>(SANDBOX_PRODUCTS);
  const [productId, setProductId] = useState<string>(SANDBOX_PRODUCTS[0].id);
  const [environment, setEnvironment] = useState<EnvironmentKind>("development");
  const [dateRange, setDateRange] = useState<DateRangePreset>("14d");
  const [timezone, setTimezone] = useState<TimezoneChoice>("UTC");
  const [role, setRole] = useState<WorkspaceRole>("owner");
  const [dataMode, setDataMode] = useState<DataMode>("auto");
  const [apiOnline, setApiOnline] = useState<boolean>(false);

  const [schemas, setSchemas] = useState<EventSchemaContract[]>(SANDBOX_SCHEMAS);
  const [qualityIssues, setQualityIssues] = useState<QualityDiagnosticRow[]>(SANDBOX_QUALITY_ISSUES);
  const [keys, setKeys] = useState<IngestionKeyMeta[]>(SANDBOX_KEYS);
  const [metrics, setMetrics] = useState<MetricContractRecord[]>(SANDBOX_METRICS);
  const [experiments, setExperiments] = useState<ExperimentRecord[]>(SANDBOX_EXPERIMENTS);
  const [decisions, setDecisions] = useState<DecisionRecordItem[]>(SANDBOX_DECISIONS);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(SANDBOX_AUDIT_LOG);
  const [retentionJobs, setRetentionJobs] = useState<RetentionJobRecord[]>(SANDBOX_RETENTION_JOBS);
  const [exportHistory, setExportHistory] = useState<ExportHistoryRecord[]>(SANDBOX_EXPORTS);

  useEffect(() => {
    let mounted = true;
    checkApiLive().then(async (ok) => {
      if (!mounted) return;
      setApiOnline(ok);
      if (!ok || !isLoaded || !isSignedIn) return;
      const authToken = await getToken();
      if (!mounted || !authToken) return;
      // Hydrate live workspace records only for signed-in Clerk sessions when the backend API is reachable
      const { apiRequest } = await import("@/lib/api-client");
      const bootstrapRes = await apiRequest<{ workspace_id: string; workspace_name: string; role: WorkspaceRole }>(
        "/api/v1/auth/bootstrap",
        {
          method: "POST",
          authToken,
          body: JSON.stringify({
            workspace_name: organization?.name ?? null,
            workspace_slug: organization?.slug ?? null,
          }),
        }
      );
      if (!mounted) return;
      if (bootstrapRes.ok && bootstrapRes.data?.role) {
        setRole(bootstrapRes.data.role);
      }
      const reqOpts = { authToken, workspaceId: bootstrapRes.data?.workspace_id ?? orgId ?? null };
      const [prodRes, keyRes, expRes, decRes, audRes] = await Promise.all([
        apiRequest<{ items: Array<{ id: string; name: string; slug: string; status: string }> }>("/api/v1/products", reqOpts),
        apiRequest<{ items: IngestionKeyMeta[] }>("/api/v1/ingestion-keys", reqOpts),
        apiRequest<{ items: Array<{ id: string; name: string; status: string; plan_version: number; randomization_unit: string; created_at: string }> }>("/api/v1/experiments", reqOpts),
        apiRequest<{ items: Array<{ id: string; experiment_id: string; decision: DecisionAction; rationale: string; approver_user_id: string; owner_user_id: string; follow_up_at: string | null; created_at: string }> }>("/api/v1/decisions", reqOpts),
        apiRequest<{ items: Array<{ id: string; actor_user_id: string; action: string; target_type: string; target_id: string; safe_metadata: Record<string, string | number | boolean>; created_at: string }> }>("/api/v1/governance/audit?limit=50", reqOpts),
      ]);
      if (!mounted) return;
      if (prodRes.ok && prodRes.data && prodRes.data.items.length > 0) {
        setProducts(
          prodRes.data.items.map((p) => ({
            id: p.id,
            name: p.name,
            slug: p.slug,
            status: "connected",
            hostType: "Connected Product",
            owner: "Workspace Admin",
            environments: [
              { id: `${p.id}_dev`, name: "Development", kind: "development", lastEventAt: null, lateGraceHours: 24 },
              { id: `${p.id}_stg`, name: "Staging", kind: "staging", lastEventAt: null, lateGraceHours: 24 },
              { id: `${p.id}_prd`, name: "Production", kind: "production", lastEventAt: null, lateGraceHours: 24 },
            ],
          }))
        );
        setProductId(prodRes.data.items[0].id);
      }
      if (keyRes.ok && keyRes.data && keyRes.data.items.length > 0) {
        setKeys(keyRes.data.items);
      }
      if (audRes.ok && audRes.data && audRes.data.items.length > 0) {
        setAuditLog(
          audRes.data.items.map((a) => ({
            id: a.id,
            occurred_at: a.created_at,
            actor_user_id: a.actor_user_id,
            actor_role: "owner",
            action: a.action,
            target_type: a.target_type,
            target_id: a.target_id,
            outcome: "allowed",
            safe_metadata: a.safe_metadata,
          }))
        );
      }
      void expRes;
      void decRes;
    });
    return () => {
      mounted = false;
    };
  }, [getToken, isLoaded, isSignedIn, orgId, organization?.name, organization?.slug]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === productId) ?? products[0],
    [products, productId]
  );

  const isEmptyMode = dataMode === "empty";

  const appendAudit = useCallback(
    (action: string, targetType: string, targetId: string, safeMetadata: Record<string, string | number | boolean>) => {
      const entry: AuditLogEntry = {
        id: `aud_${Date.now().toString(36)}`,
        occurred_at: new Date().toISOString(),
        actor_user_id: `usr_${role}_session`,
        actor_role: role,
        action,
        target_type: targetType,
        target_id: targetId,
        outcome: "allowed",
        safe_metadata: safeMetadata,
      };
      setAuditLog((prev) => [entry, ...prev]);
    },
    [role]
  );

  const createIngestionKey = useCallback(
    (source: "browser_sdk" | "server_sdk" | "server_api") => {
      if (role !== "owner" && role !== "admin") return null;
      const envCode = environment === "development" ? "dev" : environment === "staging" ? "stg" : "prd";
      const srcCode = source === "browser_sdk" ? "b" : source === "server_sdk" ? "s" : "a";
      const randPrefix = Math.random().toString(16).slice(2, 6);
      const randSecret = Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 14);
      const prefix = `mh_${envCode}_${srcCode}_${randPrefix}`;
      const rawKey = `${prefix}.${randSecret}`;
      const envObj = activeProduct.environments.find((e) => e.kind === environment) ?? activeProduct.environments[0];
      const newKey: IngestionKeyMeta = {
        id: `key_${Date.now().toString(36)}`,
        key_prefix: prefix,
        product_id: activeProduct.id,
        environment_id: envObj.id,
        environment_kind: environment,
        source,
        status: "active",
        created_at: new Date().toISOString(),
        last_rotated_at: null,
        revoked_at: null,
      };
      setKeys((prev) => [newKey, ...prev]);
      appendAudit("ingestion_key.created", "ingestion_key", newKey.id, {
        key_prefix: prefix,
        environment,
        source,
      });
      return { rawKey, key: newKey };
    },
    [activeProduct, appendAudit, environment, role]
  );

  const revokeIngestionKey = useCallback(
    (keyId: string) => {
      if (role !== "owner" && role !== "admin") return;
      setKeys((prev) =>
        prev.map((k) =>
          k.id === keyId ? { ...k, status: "revoked", revoked_at: new Date().toISOString() } : k
        )
      );
      appendAudit("ingestion_key.revoked", "ingestion_key", keyId, { environment });
    },
    [appendAudit, environment, role]
  );

  const transitionSchemaStatus = useCallback(
    (schemaId: string, nextStatus: SchemaLifecycle) => {
      if (role === "read_only") return;
      if ((nextStatus === "approved" || nextStatus === "deprecated" || nextStatus === "retired") && role === "analyst") {
        return;
      }
      setSchemas((prev) => prev.map((s) => (s.id === schemaId ? { ...s, status: nextStatus } : s)));
      appendAudit(`event_schema.${nextStatus}`, "event_schema", schemaId, { status: nextStatus });
    },
    [appendAudit, role]
  );

  const acknowledgeQualityIssue = useCallback(
    (issueId: string, nextState: QualityDiagnosticRow["acknowledgement"]) => {
      if (role === "read_only") return;
      setQualityIssues((prev) =>
        prev.map((q) => (q.id === issueId ? { ...q, acknowledgement: nextState } : q))
      );
      appendAudit("quality_issue.updated", "quality_issue", issueId, { acknowledgement: nextState });
    },
    [appendAudit, role]
  );

  const simulateSmokeTest = useCallback(
    (scenario: "valid" | "duplicate" | "missing_property" | "pii_blocked" | "unknown_event") => {
      const now = new Date().toISOString();
      const evtId = `evt_smoke_${Math.random().toString(16).slice(2, 8)}`;
      if (scenario === "valid") {
        appendAudit("ingest.smoke_test_accepted", "raw_event", evtId, { event_name: "first_analysis_completed", version: 2 });
        return {
          status: "accepted" as const,
          code: "ACCEPTED",
          message: `Event ${evtId} validated against first_analysis_completed v2 and written to ${environment}.`,
        };
      }
      if (scenario === "duplicate") {
        setQualityIssues((prev) => [
          {
            id: `qi_${Date.now().toString(36)}`,
            event_id: evtId,
            event_name: "signup_completed",
            contract_version: 1,
            status: "DUPLICATE",
            severity: "Low",
            source: "server_sdk",
            environment,
            count: 1,
            expectedCount: 1,
            issueReason: "Idempotent retry matched existing (environment_id, event_id); not double-counted.",
            expectedRule: "UNIQUE(environment_id, event_id)",
            observedShape: "Duplicate receipt acknowledged",
            remediation: "Expected retry behavior.",
            owner: "Identity & Growth Team",
            firstSeenAt: now,
            lastSeenAt: now,
            acknowledgement: "resolved",
          },
          ...prev,
        ]);
        return {
          status: "duplicate" as const,
          code: "DUPLICATE_EVENT",
          message: `Idempotent deduplication triggered for ${evtId}. Stored count unchanged.`,
        };
      }
      if (scenario === "missing_property") {
        setQualityIssues((prev) => [
          {
            id: `qi_${Date.now().toString(36)}`,
            event_id: evtId,
            event_name: "first_analysis_completed",
            contract_version: 2,
            status: "MISSING_PROPERTY",
            severity: "High",
            source: "server_sdk",
            environment,
            count: 1,
            expectedCount: 1,
            issueReason: "Smoke test omitted required property 'model_tier'.",
            expectedRule: "model_tier: enum('standard' | 'deep_audit') [required]",
            observedShape: "{ analysis_type: 'funnel_audit', status: 'completed' }",
            remediation: "Include model_tier before emitting v2 payload.",
            owner: "Core Value Engineering",
            firstSeenAt: now,
            lastSeenAt: now,
            acknowledgement: "open",
          },
          ...prev,
        ]);
        return {
          status: "rejected" as const,
          code: "MISSING_REQUIRED_PROPERTY",
          message: "Rejected (422): Required property 'model_tier' missing in v2 contract.",
        };
      }
      if (scenario === "pii_blocked") {
        setQualityIssues((prev) => [
          {
            id: `qi_${Date.now().toString(36)}`,
            event_id: evtId,
            event_name: "file_upload_started",
            contract_version: 1,
            status: "QUARANTINED",
            severity: "Critical",
            source: "browser_sdk",
            environment,
            count: 1,
            expectedCount: 1,
            issueReason: "Forbidden key 'email' / 'document_text' detected and stripped before diagnostic persistence.",
            expectedRule: "Zero direct identifiers or host document text permitted",
            observedShape: "{ [REDACTED_PII_KEY]: '[REDACTED]' }",
            remediation: "Remove PII key from client track() payload immediately.",
            owner: "Security & Instrumentation",
            firstSeenAt: now,
            lastSeenAt: now,
            acknowledgement: "open",
          },
          ...prev,
        ]);
        return {
          status: "rejected" as const,
          code: "PRIVACY_POLICY_QUARANTINED",
          message: "Rejected & Quarantined: Prohibited PII field stripped; raw value never stored.",
        };
      }
      setQualityIssues((prev) => [
        {
          id: `qi_${Date.now().toString(36)}`,
          event_id: evtId,
          event_name: "unregistered_button_click",
          contract_version: null,
          status: "UNEXPECTED",
          severity: "Medium",
          source: "browser_sdk",
          environment,
          count: 1,
          expectedCount: null,
          issueReason: "No approved EventSchema found for unregistered_button_click in this environment.",
          expectedRule: "Explicit allow-listed event schemas only",
          observedShape: "{ [unapproved_event_properties_withheld] }",
          remediation: "Register and approve schema in Event Dictionary or remove emitter.",
          owner: "Unassigned",
          firstSeenAt: now,
          lastSeenAt: now,
          acknowledgement: "open",
        },
        ...prev,
      ]);
      return {
        status: "rejected" as const,
        code: "UNKNOWN_OR_UNAPPROVED_SCHEMA",
        message: "Rejected (422): Unknown event name 'unregistered_button_click' has no approved schema.",
      };
    },
    [appendAudit, environment]
  );

  const addMetricContract = useCallback(
    (draft: Omit<MetricContractRecord, "id" | "version" | "status" | "current_value" | "numerator_count" | "denominator_count" | "eligible_count" | "previous_value" | "maturity" | "quality" | "freshness_minutes" | "used_in_experiments" | "used_in_surfaces">) => {
      if (role === "read_only") return;
      const newMetric: MetricContractRecord = {
        ...draft,
        id: `met_${Date.now().toString(36)}`,
        version: 1,
        status: "draft",
        current_value: null,
        numerator_count: null,
        denominator_count: null,
        eligible_count: null,
        previous_value: null,
        maturity: "Incomplete",
        quality: "Not enough data",
        freshness_minutes: 0,
        used_in_experiments: [],
        used_in_surfaces: ["Metric Registry"],
      };
      setMetrics((prev) => [newMetric, ...prev]);
      appendAudit("metric_contract.created", "metric_contract", newMetric.id, { slug: newMetric.slug, version: 1 });
    },
    [appendAudit, role]
  );

  const approveMetricContract = useCallback(
    (metricId: string) => {
      if (role !== "owner" && role !== "admin") return;
      setMetrics((prev) => prev.map((m) => (m.id === metricId ? { ...m, status: "approved" } : m)));
      appendAudit("metric_contract.approved", "metric_contract", metricId, { status: "approved" });
    },
    [appendAudit, role]
  );

  const addExperimentPlan = useCallback(
    (exp: ExperimentRecord) => {
      if (role === "read_only") return;
      setExperiments((prev) => [exp, ...prev]);
      appendAudit("experiment.created", "experiment_plan", exp.id, {
        plan_version: exp.plan_version,
        primary_metric: exp.primary_metric_name,
      });
    },
    [appendAudit, role]
  );

  const saveDecisionRecord = useCallback(
    (input: {
      experiment_id: string;
      decision: DecisionAction;
      rationale: string;
      expected_outcome: string;
      caveats: string[];
      owner_user_id: string;
      follow_up_at: string;
    }) => {
      if (role === "read_only") return null;
      const exp = experiments.find((e) => e.id === input.experiment_id);
      if (!exp) return null;
      const rec: DecisionRecordItem = {
        id: `dec_${Date.now().toString(36)}`,
        experiment_id: exp.id,
        experiment_name: exp.name,
        analysis_run_id: exp.analysis_run_id,
        metric_version: exp.primary_metric_version,
        filters_hash: exp.filters_hash,
        decision: input.decision,
        rationale: input.rationale,
        expected_outcome: input.expected_outcome,
        caveats: input.caveats,
        approver_user_id: `usr_${role}_session`,
        owner_user_id: input.owner_user_id,
        follow_up_at: input.follow_up_at,
        revision: 1,
        created_at: new Date().toISOString(),
      };
      setDecisions((prev) => [rec, ...prev]);
      appendAudit("decision.created", "decision_record", rec.id, {
        experiment_id: exp.id,
        decision: input.decision,
        analysis_run_id: exp.analysis_run_id,
      });
      return rec;
    },
    [appendAudit, experiments, role]
  );

  const recordExport = useCallback(
    (reportName: string, format: "CSV" | "JSON", rowCount: number, metricVersions: string[]) => {
      const expRec: ExportHistoryRecord = {
        id: `exp_${Date.now().toString(36)}`,
        report_name: reportName,
        format,
        environment,
        filters_hash: `flt_${dateRange}_${timezone.toLowerCase().replace("/", "_")}`,
        metric_versions: metricVersions,
        row_count: rowCount,
        exported_by: `usr_${role}_session`,
        exported_at: new Date().toISOString(),
        formula_sanitized: true,
      };
      setExportHistory((prev) => [expRec, ...prev]);
      appendAudit("export.created", "export", expRec.id, { report_name: reportName, format, row_count: rowCount });
    },
    [appendAudit, dateRange, environment, role, timezone]
  );

  const requestRetentionErasure = useCallback(
    (scope: string, dataClass: RetentionJobRecord["data_class"], reasonCode: string) => {
      if (role !== "owner" && role !== "admin") return;
      const job: RetentionJobRecord = {
        id: `del_${Date.now().toString(36)}`,
        scope,
        data_class: dataClass,
        reason_code: reasonCode,
        status: "completed",
        records_affected: 12,
        requested_by: `usr_${role}_session`,
        requested_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      };
      setRetentionJobs((prev) => [job, ...prev]);
      appendAudit("privacy.erasure_requested", "retention_job", job.id, { data_class: dataClass, reason_code: reasonCode });
    },
    [appendAudit, role]
  );

  const addProduct = useCallback(
    (name: string, slug: string) => {
      if (role !== "owner" && role !== "admin") return;
      const prod: ProductRecord = {
        id: `prod_${Date.now().toString(36)}`,
        name,
        slug,
        status: "audit_pending",
        hostType: "New Host Integration (Audit Pending)",
        owner: `usr_${role}_session`,
        environments: [
          { id: `env_${Date.now()}_dev`, name: "Development", kind: "development", lastEventAt: null, lateGraceHours: 24 },
          { id: `env_${Date.now()}_stg`, name: "Staging", kind: "staging", lastEventAt: null, lateGraceHours: 24 },
          { id: `env_${Date.now()}_prd`, name: "Production", kind: "production", lastEventAt: null, lateGraceHours: 24 },
        ],
      };
      setProducts((prev) => [...prev, prod]);
      setProductId(prod.id);
      appendAudit("product.created", "product", prod.id, { slug });
    },
    [appendAudit, role]
  );

  const value: WorkspaceContextValue = {
    workspaceName: organization?.name ?? "MetricHawk Core",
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
    schemas: isEmptyMode ? [] : schemas,
    qualityIssues: isEmptyMode ? [] : qualityIssues,
    keys: isEmptyMode ? [] : keys,
    metrics: isEmptyMode ? [] : metrics,
    healthSeries: isEmptyMode ? [] : SANDBOX_HEALTH_SERIES,
    funnelSteps: isEmptyMode ? [] : SANDBOX_FUNNEL_STEPS,
    cohorts: isEmptyMode ? [] : SANDBOX_COHORTS,
    adoptionRows: isEmptyMode ? [] : SANDBOX_ADOPTION,
    segments: isEmptyMode ? [] : SANDBOX_SEGMENTS,
    experiments: isEmptyMode ? [] : experiments,
    decisions: isEmptyMode ? [] : decisions,
    auditLog: isEmptyMode ? [] : auditLog,
    retentionJobs: isEmptyMode ? [] : retentionJobs,
    exportHistory: isEmptyMode ? [] : exportHistory,
    createIngestionKey,
    revokeIngestionKey,
    transitionSchemaStatus,
    acknowledgeQualityIssue,
    simulateSmokeTest,
    addMetricContract,
    approveMetricContract,
    addExperimentPlan,
    saveDecisionRecord,
    recordExport,
    requestRetentionErasure,
    addProduct,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
