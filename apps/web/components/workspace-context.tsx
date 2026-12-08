"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useOrganization } from "@clerk/nextjs";
import { apiRequest, checkApiLive } from "@/lib/api-client";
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
  const bootWorkspaceIdRef = useRef<string | null>(null);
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
  const [segments, setSegments] = useState<SavedSegmentRecord[]>(SANDBOX_SEGMENTS);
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
      if (bootstrapRes.ok && bootstrapRes.data) {
        bootWorkspaceIdRef.current = bootstrapRes.data.workspace_id;
        if (bootstrapRes.data.role) {
          setRole(bootstrapRes.data.role);
        }
      }
      if (dataMode === "sandbox") return;
      const reqOpts = { authToken, workspaceId: bootstrapRes.data?.workspace_id ?? orgId ?? null };
      const [prodRes, keyRes, schemaRes, metricRes, segRes, qualRes, audRes] = await Promise.all([
        apiRequest<{ items: Array<{ id: string; name: string; slug: string; status: string }> }>("/api/v1/products", reqOpts),
        apiRequest<{ items: Array<{ id: string; key_prefix: string; product_id: string; environment_id: string; source: IngestionKeyMeta["source"]; status: IngestionKeyMeta["status"]; created_at: string }> }>("/api/v1/ingestion-keys", reqOpts),
        apiRequest<{ items: Array<{ id: string; event_name: string; version: number; status: SchemaLifecycle; owner: string | null }> }>("/api/v1/instrumentation/schemas", reqOpts),
        apiRequest<{ items: Array<{ id: string; name: string; slug: string; owner: string; version: number; status: "draft" | "approved" | "deprecated"; unit: string; formula_description: string }> }>("/api/v1/metrics/contracts", reqOpts),
        apiRequest<{ items: Array<{ id: string; name: string; description: string; filters: Record<string, unknown>; version: number; created_at: string }> }>("/api/v1/analytics/segments", reqOpts),
        apiRequest<{ items: Array<{ id: string; event_id: string; event_name: string; status: QualityDiagnosticRow["status"]; severity: QualityDiagnosticRow["severity"]; created_at: string }> }>("/api/v1/quality/events?limit=50", reqOpts),
        apiRequest<{ items: Array<{ id: string; actor_user_id: string; action: string; target_type: string; target_id: string; safe_metadata: Record<string, string | number | boolean>; created_at: string }> }>("/api/v1/governance/audit?limit=50", reqOpts),
      ]);
      if (!mounted) return;
      if (prodRes.ok && prodRes.data && prodRes.data.items.length > 0) {
        const envLists = await Promise.all(
          prodRes.data.items.map((p) =>
            apiRequest<{ items: Array<{ id: string; name: string; kind: EnvironmentKind }> }>(
              `/api/v1/products/${p.id}/environments`,
              reqOpts
            )
          )
        );
        if (!mounted) return;
        setProducts(
          prodRes.data.items.map((p, idx) => {
            const fetchedEnvs = envLists[idx]?.ok && envLists[idx]?.data?.items.length
              ? envLists[idx]!.data!.items.map((e) => ({
                  id: e.id,
                  name: e.name,
                  kind: e.kind,
                  lastEventAt: null,
                  lateGraceHours: 24,
                }))
              : [
                  { id: `${p.id}_dev`, name: "Development", kind: "development" as const, lastEventAt: null, lateGraceHours: 24 },
                  { id: `${p.id}_stg`, name: "Staging", kind: "staging" as const, lastEventAt: null, lateGraceHours: 24 },
                  { id: `${p.id}_prd`, name: "Production", kind: "production" as const, lastEventAt: null, lateGraceHours: 24 },
                ];
            return {
              id: p.id,
              name: p.name,
              slug: p.slug,
              status: "connected",
              hostType: "Connected Product",
              owner: "Workspace Admin",
              environments: fetchedEnvs,
            };
          })
        );
        setProductId(prodRes.data.items[0].id);
      }
      if (keyRes.ok && keyRes.data && keyRes.data.items.length > 0) {
        setKeys(
          keyRes.data.items.map((k) => ({
            id: k.id,
            key_prefix: k.key_prefix,
            product_id: k.product_id,
            environment_id: k.environment_id,
            environment_kind: k.key_prefix.includes("_prd_")
              ? "production"
              : k.key_prefix.includes("_stg_")
                ? "staging"
                : "development",
            source: k.source,
            status: k.status,
            created_at: k.created_at,
            last_rotated_at: null,
            revoked_at: null,
          }))
        );
      }
      if (schemaRes.ok && schemaRes.data && schemaRes.data.items.length > 0) {
        setSchemas(
          schemaRes.data.items.map((s) => ({
            id: s.id,
            event_name: s.event_name,
            display_name: s.event_name.replaceAll("_", " "),
            version: s.version,
            status: s.status,
            source: "client_or_server",
            owner: s.owner ?? "Unassigned",
            description: "Connected backend event schema contract.",
            properties: [],
            observedVolume7d: 0,
            invalidRatePct: 0,
            lastSeenAt: null,
            changeNote: "Synced from backend",
          }))
        );
      }
      if (metricRes.ok && metricRes.data && metricRes.data.items.length > 0) {
        setMetrics(
          metricRes.data.items.map((m) => ({
            id: m.id,
            slug: m.slug,
            name: m.name,
            version: m.version,
            status: m.status,
            category: "Activation",
            owner: m.owner,
            business_question: "Connected backend metric contract.",
            unit: m.unit,
            unit_of_analysis: "user",
            numerator_definition: m.formula_description,
            denominator_definition: "Defined in contract",
            eligible_population: "Scoped workspace accounts",
            exclusions: "Internal & QA accounts excluded",
            window_spec: "7d",
            timezone_policy: "UTC",
            maturity_policy: "7d + 24h late grace",
            required_events: [],
            known_limitations: "None specified",
            current_value: null,
            numerator_count: null,
            denominator_count: null,
            eligible_count: null,
            previous_value: null,
            maturity: "Observed",
            quality: "Valid",
            freshness_minutes: 0,
            used_in_experiments: [],
            used_in_surfaces: ["Metric Registry"],
          }))
        );
      }
      if (segRes.ok && segRes.data && segRes.data.items.length > 0) {
        setSegments(
          segRes.data.items.map((s) => ({
            id: s.id,
            name: s.name,
            version: s.version,
            owner: "Workspace Analyst",
            dimensions: Object.keys(s.filters ?? {}),
            filterSummary: s.description || JSON.stringify(s.filters ?? {}),
            memberCount: 0,
            smallCellWarning: false,
            updatedAt: s.created_at,
          }))
        );
      }
      if (qualRes.ok && qualRes.data && qualRes.data.items.length > 0) {
        setQualityIssues(
          qualRes.data.items.map((q) => ({
            id: q.id,
            event_id: q.event_id,
            event_name: q.event_name,
            contract_version: null,
            status: q.status,
            severity: q.severity,
            source: "server_sdk",
            environment: "production",
            count: 1,
            expectedCount: null,
            issueReason: `Backend recorded ${q.status}`,
            expectedRule: "Schema & PII gate",
            observedShape: "Synced diagnostic issue",
            remediation: "Inspect payload in Event Quality Centre",
            owner: "Instrumentation",
            firstSeenAt: q.created_at,
            lastSeenAt: q.created_at,
            acknowledgement: "open",
          }))
        );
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
    });
    return () => {
      mounted = false;
    };
  }, [dataMode, getToken, isLoaded, isSignedIn, orgId, organization?.name, organization?.slug]);

  const syncWithBackend = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T | null> => {
      if (!apiOnline || !isLoaded || !isSignedIn || dataMode === "sandbox") return null;
      const authToken = await getToken();
      if (!authToken) return null;
      const res = await apiRequest<T>(path, {
        ...init,
        authToken,
        workspaceId: bootWorkspaceIdRef.current ?? orgId ?? null,
      });
      return res.ok ? res.data : null;
    },
    [apiOnline, dataMode, getToken, isLoaded, isSignedIn, orgId]
  );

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
      void syncWithBackend<{ id: string; key_prefix: string }>("/api/v1/ingestion-keys", {
        method: "POST",
        body: JSON.stringify({
          product_id: activeProduct.id,
          environment_id: envObj.id,
          source,
        }),
      }).then((created) => {
        if (!created) return;
        setKeys((prev) =>
          prev.map((item) => (item.id === newKey.id ? { ...item, id: created.id, key_prefix: created.key_prefix } : item))
        );
      });
      return { rawKey, key: newKey };
    },
    [activeProduct, appendAudit, environment, role, syncWithBackend]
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
      void syncWithBackend(`/api/v1/ingestion-keys/${keyId}/revoke`, { method: "POST" });
    },
    [appendAudit, environment, role, syncWithBackend]
  );

  const transitionSchemaStatus = useCallback(
    (schemaId: string, nextStatus: SchemaLifecycle) => {
      if (role === "read_only") return;
      if ((nextStatus === "approved" || nextStatus === "deprecated" || nextStatus === "retired") && role === "analyst") {
        return;
      }
      setSchemas((prev) => prev.map((s) => (s.id === schemaId ? { ...s, status: nextStatus } : s)));
      appendAudit(`event_schema.${nextStatus}`, "event_schema", schemaId, { status: nextStatus });
      const actionMap: Partial<Record<SchemaLifecycle, string>> = {
        review: "submit-review",
        approved: "approve",
        deprecated: "deprecate",
        retired: "retire",
      };
      const action = actionMap[nextStatus];
      if (action) {
        void syncWithBackend(`/api/v1/instrumentation/schemas/${schemaId}/${action}`, { method: "POST" });
      }
    },
    [appendAudit, role, syncWithBackend]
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
      void syncWithBackend<{ id: string }>(`/api/v1/metrics/contracts?product_id=${encodeURIComponent(activeProduct.id)}`, {
        method: "POST",
        body: JSON.stringify({
          name: draft.name,
          slug: draft.slug,
          purpose: draft.business_question,
          owner: draft.owner,
          unit: draft.unit,
          formula_description: `${draft.numerator_definition} / ${draft.denominator_definition}`,
          numerator: draft.numerator_definition,
          denominator: draft.denominator_definition,
          eligible_population: draft.eligible_population,
          time_window: draft.window_spec,
          timezone: draft.timezone_policy,
          maturity_policy: draft.maturity_policy,
          known_limitations: draft.known_limitations,
        }),
      }).then((created) => {
        if (!created) return;
        setMetrics((prev) => prev.map((m) => (m.id === newMetric.id ? { ...m, id: created.id } : m)));
      });
    },
    [activeProduct.id, appendAudit, role, syncWithBackend]
  );

  const approveMetricContract = useCallback(
    (metricId: string) => {
      if (role !== "owner" && role !== "admin") return;
      setMetrics((prev) => prev.map((m) => (m.id === metricId ? { ...m, status: "approved" } : m)));
      appendAudit("metric_contract.approved", "metric_contract", metricId, { status: "approved" });
      void syncWithBackend(`/api/v1/metrics/contracts/${metricId}/approve`, { method: "POST" });
    },
    [appendAudit, role, syncWithBackend]
  );

  const addExperimentPlan = useCallback(
    (exp: ExperimentRecord) => {
      if (role === "read_only") return;
      setExperiments((prev) => [exp, ...prev]);
      appendAudit("experiment.created", "experiment_plan", exp.id, {
        plan_version: exp.plan_version,
        primary_metric: exp.primary_metric_name,
      });
      const envObj = activeProduct.environments.find((e) => e.kind === environment) ?? activeProduct.environments[0];
      void syncWithBackend<{ id: string }>(
        `/api/v1/experiments?product_id=${encodeURIComponent(activeProduct.id)}&environment_id=${encodeURIComponent(envObj.id)}`,
        {
          method: "POST",
          body: JSON.stringify({
            name: exp.name,
            hypothesis: exp.hypothesis,
            eligibility: exp.eligibility,
            exclusions: exp.exclusions,
            randomization_unit: exp.randomization_unit,
            variants: { [exp.variants[0].key]: exp.variants[0].name, [exp.variants[1].key]: exp.variants[1].name },
            primary_metric_contract_id: null,
            guardrail_metric_ids: exp.guardrail_metric_ids,
            mde: exp.mde_absolute_pp > 0 ? exp.mde_absolute_pp / 100 : null,
            target_power: exp.target_power,
            alpha: exp.alpha,
            allocation: {
              [exp.variants[0].key]: exp.variants[0].allocationPct,
              [exp.variants[1].key]: exp.variants[1].allocationPct,
            },
            stop_rule: exp.stop_rule,
            outcome_window: `${exp.horizon_days} days`,
          }),
        }
      ).then((created) => {
        if (!created) return;
        setExperiments((prev) => prev.map((item) => (item.id === exp.id ? { ...item, id: created.id } : item)));
      });
    },
    [activeProduct, appendAudit, environment, role, syncWithBackend]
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
      void syncWithBackend<{ id: string }>("/api/v1/decisions", {
        method: "POST",
        body: JSON.stringify({
          experiment_id: exp.id,
          decision: input.decision,
          rationale: input.rationale,
          caveats: input.caveats,
          owner_user_id: input.owner_user_id,
          follow_up_at: input.follow_up_at || null,
          analysis_run_id: exp.analysis_run_id,
        }),
      }).then((created) => {
        if (!created) return;
        setDecisions((prev) => prev.map((d) => (d.id === rec.id ? { ...d, id: created.id } : d)));
      });
      return rec;
    },
    [appendAudit, experiments, role, syncWithBackend]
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
      if (format === "CSV") {
        void syncWithBackend("/api/v1/governance/export", {
          method: "POST",
          body: JSON.stringify({
            report_name: reportName,
            environment,
            headers: ["Report", "RowCount"],
            rows: [[reportName, rowCount]],
            metric_versions: metricVersions,
          }),
        });
      }
    },
    [appendAudit, dateRange, environment, role, syncWithBackend, timezone]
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
      const envObj = activeProduct.environments.find((e) => e.kind === environment) ?? activeProduct.environments[0];
      const safeReason =
        reasonCode === "CONSENT_WITHDRAWN" || reasonCode === "INTERNAL_QA_PURGE"
          ? reasonCode
          : "DPDP_ERASURE_REQUEST";
      void syncWithBackend<{ job_id: string }>("/api/v1/governance/erasure", {
        method: "POST",
        body: JSON.stringify({
          product_id: activeProduct.id,
          environment_id: envObj.id,
          subject_key: scope,
          reason_code: safeReason,
        }),
      });
    },
    [activeProduct, appendAudit, environment, role, syncWithBackend]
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
      void syncWithBackend<{ id: string; name: string; slug: string }>("/api/v1/products", {
        method: "POST",
        body: JSON.stringify({ name, slug }),
      }).then(async (createdProd) => {
        if (!createdProd) return;
        const createdEnv = await syncWithBackend<{ id: string; name: string; kind: EnvironmentKind }>(
          `/api/v1/products/${createdProd.id}/environments`,
          { method: "POST", body: JSON.stringify({ name: "Development", kind: "development" }) }
        );
        setProducts((prev) =>
          prev.map((p) =>
            p.id === prod.id
              ? {
                  ...p,
                  id: createdProd.id,
                  status: "connected",
                  environments: createdEnv
                    ? [{ id: createdEnv.id, name: createdEnv.name, kind: createdEnv.kind, lastEventAt: null, lateGraceHours: 24 }]
                    : p.environments,
                }
              : p
          )
        );
        setProductId(createdProd.id);
      });
    },
    [appendAudit, role, syncWithBackend]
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
    segments: isEmptyMode ? [] : segments,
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
