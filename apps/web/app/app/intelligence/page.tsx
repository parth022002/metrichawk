"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FlaskConical,
  GitBranch,
  Globe,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { PageHeader } from "@/components/page-header";
import { EventStatusBadge, StatusPill } from "@/components/ui/status-badge";
import { useWorkspace } from "@/components/workspace-context";
import { apiRequest } from "@/lib/api-client";
import {
  auditHtmlInstrumentationClient,
  compileHawkVerifyAI,
  computeBanditAllocation,
  computeHawkDriftPSI,
  computeHawkGateITT,
  computeHawkPeekSequential,
  computeHawkVarianceCUPED,
  computeMarkovShapleyAttribution,
  computeSbgCohortForecast,
  runHawkGuardSRMPlus,
} from "@/lib/algorithms/engines";

type StudioTab =
  | "unified"
  | "webaudit"
  | "quality_metrics"
  | "ml_forecast"
  | "experiments_attr"
  | "decisions_privacy";

const STUDIO_TABS: Array<{
  id: StudioTab;
  label: string;
  helper: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: "unified", label: "1. Auto-Pilot", helper: "Run all 5 engines in 1 click", icon: GitBranch },
  { id: "webaudit", label: "2. Web Audit & SDK", helper: "Scan site & smoke-test events", icon: Globe },
  { id: "quality_metrics", label: "3. Quality & Metrics", helper: "Fix faults, drift & KPI rules", icon: Activity },
  { id: "ml_forecast", label: "4. Health & ML", helper: "Trends, funnels & sBG cohorts", icon: Sparkles },
  { id: "experiments_attr", label: "5. Experiments & ROI", helper: "SRM, CUPAC, Attribution & MAB", icon: FlaskConical },
  { id: "decisions_privacy", label: "6. AI Briefs & Privacy", helper: "Verify claims & audit logs", icon: ClipboardCheck },
];

const SAMPLE_HTML_METRICHAWK = `<!DOCTYPE html>
<html>
<head>
  <title>MetricHawk — Product Intelligence Platform</title>
  <meta name="description" content="Deterministic event schemas and experiment integrity." />
  <script type="module" src="https://cdn.example.com/@metrichawk/sdk/index.js"></script>
</head>
<body>
  <a href="/app">Open workspace</a>
  <a href="/docs">API &amp; SDK docs</a>
  <button>Get started</button>
  <script>metrichawk.setConsent({ analytics: true });</script>
</body>
</html>`;

const SAMPLE_HTML_LEGACY_AUTOCAPTURE = `<!DOCTYPE html>
<html>
<head>
  <title>Legacy Cloud CRM — Marketing &amp; Funnel Portal</title>
  <script src="https://www.googletagmanager.com/gtag/js?id=G-99887766"></script>
  <script src="https://cdn.segment.com/analytics.js/v1/abc/analytics.min.js"></script>
  <script>posthog.init("phc_demo", { autocapture: true, record_sessions: true });</script>
</head>
<body>
  <a href="/signup">Start Free Trial</a>
  <a href="/pricing">Compare Plans</a>
  <button>Request Demo</button>
  <a href="/integrations">Explore Integrations</a>
</body>
</html>`;

const JOURNEYS = [
  { path: ["Organic Search", "Product Docs", "Signup"], conversions: 142, nonConversions: 420 },
  { path: ["LinkedIn Paid", "Landing Page", "Signup"], conversions: 64, nonConversions: 380 },
  { path: ["Direct", "Product Docs", "Signup"], conversions: 88, nonConversions: 210 },
  { path: ["Organic Search", "Email Nurture", "Signup"], conversions: 51, nonConversions: 150 },
  { path: ["LinkedIn Paid", "Product Docs", "Email Nurture", "Signup"], conversions: 39, nonConversions: 120 },
];

const LOGISTIC_DRIVERS = [
  { feature: "first_analysis_latency_under_10m", logOdds: 1.42, oddsRatio: "4.14x", impact: "Strong activation driver" },
  { feature: "schema_contracts_approved_gt_2", logOdds: 1.18, oddsRatio: "3.25x", impact: "Positive retention driver" },
  { feature: "docs_api_viewed_day1", logOdds: 0.74, oddsRatio: "2.10x", impact: "Positive activation driver" },
  { feature: "missing_property_faults_day1", logOdds: -0.96, oddsRatio: "0.38x", impact: "Telemetry churn risk" },
];

const SDK_SNIPPET = `import { MetricHawkClient } from "@metrichawk/sdk";

const client = new MetricHawkClient({
  ingestionUrl: process.env.NEXT_PUBLIC_API_BASE_URL!,
  writeKey: process.env.NEXT_PUBLIC_METRICHAWK_WRITE_KEY!,
});

client.setConsent({ analytics: true });
await client.track("first_analysis_completed", {
  analysis_type: "funnel_audit",
  status: "completed",
  duration_bucket: "30_60s",
  model_tier: "standard",
}, 2);
await client.flush();`;

export default function AllInOneStudioPage() {
  const {
    apiOnline,
    activeProduct,
    environment,
    experiments,
    qualityIssues,
    metrics,
    healthSeries,
    funnelSteps,
    decisions,
    auditLog,
    keys,
    role,
    acknowledgeQualityIssue,
    simulateSmokeTest,
  } = useWorkspace();
  const { getToken } = useAuth();
  const [tab, setTab] = useState<StudioTab>("unified");

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (
      param === "unified" ||
      param === "webaudit" ||
      param === "quality_metrics" ||
      param === "ml_forecast" ||
      param === "experiments_attr" ||
      param === "decisions_privacy"
    ) {
      setTab(param);
    }
  }, []);

  const [simulateSchemaFault, setSimulateSchemaFault] = useState(false);
  const [unifiedRunning, setUnifiedRunning] = useState(false);
  const [liveBackendUnified, setLiveBackendUnified] = useState<{
    runId: string;
    preflight: string;
    stage1Status: string;
    psi: number;
    cupacVrPct: number;
    cupacApplied: boolean;
    alwaysValidP: number;
    sbgPeriods: number;
    propensityAuc: number;
    topChannel: string;
    topChannelPct: number;
    aiSummary: string;
    aiVerified: boolean;
  } | null>(null);

  // Tab 2: HawkAudit-Web & SDK state
  const [targetUrl, setTargetUrl] = useState("https://metrichawk.vercel.app");
  const [htmlInput, setHtmlInput] = useState(SAMPLE_HTML_LEGACY_AUTOCAPTURE);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [liveAuditResult, setLiveAuditResult] = useState<{
    auditedUrl: string;
    title: string;
    detectedTrackers: Array<{ tracker: string; category: string; privacy_risk: string }>;
    consentGateDetected: boolean;
    autocaptureRisk: boolean;
    candidateSchemas: Array<{ label: string; eventName: string }>;
  } | null>(null);
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [copiedSdk, setCopiedSdk] = useState(false);
  const [smokeResult, setSmokeResult] = useState<{
    status: "accepted" | "duplicate" | "rejected";
    code: string;
    message: string;
  } | null>(null);

  // Tab 3: Drift PSI state
  const [driftSeverityMode, setDriftSeverityMode] = useState<"healthy" | "drifted">("healthy");

  // Tab 4: sBG ML Forecast state
  const [d1Retention, setD1Retention] = useState(64);
  const sbgCurve = useMemo(() => {
    const d2 = Math.max(20, Math.round(d1Retention * 0.78));
    const d3 = Math.max(15, Math.round(d2 * 0.85));
    return computeSbgCohortForecast([100, d1Retention, d2, d3], 12);
  }, [d1Retention]);

  // Tab 5: Experiments + Attribution + Bandit state
  const [selectedExpId, setSelectedExpId] = useState(experiments[0]?.id ?? "");
  const [blendLambda, setBlendLambda] = useState(0.55);
  const [paidReliability, setPaidReliability] = useState(0.75);
  const [ctrlConv, setCtrlConv] = useState(184);
  const [trtConv, setTrtConv] = useState(248);
  const [guardrailFloor, setGuardrailFloor] = useState(0.1);

  // Tab 6: AI Claim checker state
  const [customAiDraft, setCustomAiDraft] = useState(
    "Treatment increased activation by +4.35 pp (from 30.05% to 34.4%, p=0.0044), with CACE adjusted lift at +4.96 pp and mSPRT always-valid p=0.0027."
  );

  const clientAudit = useMemo(
    () => liveAuditResult ?? auditHtmlInstrumentationClient(targetUrl, htmlInput),
    [htmlInput, liveAuditResult, targetUrl]
  );

  const activeExperiment = useMemo(
    () => experiments.find((e) => e.id === selectedExpId) ?? experiments[0],
    [experiments, selectedExpId]
  );

  const driftCheck = useMemo(
    () =>
      computeHawkDriftPSI(
        "first_analysis_completed",
        "model_tier",
        { standard: 720, pro: 230, enterprise: 50 },
        driftSeverityMode === "drifted"
          ? { standard: 190, pro: 765, enterprise: 45 }
          : { standard: 640, pro: 305, enterprise: 55 }
      ),
    [driftSeverityMode]
  );

  const activeExpDiagnostics = useMemo(() => {
    if (!activeExperiment) return null;
    const srm = runHawkGuardSRMPlus(activeExperiment);
    const itt = computeHawkGateITT(activeExperiment);
    const cuped = computeHawkVarianceCUPED(itt, 0.68, srm.overallPreflight === "BLOCKED" ? 0.14 : 0.02);
    const seq = computeHawkPeekSequential(
      [
        { label: "D4", controlN: 1200, treatmentN: 1200, controlConv: 360, treatmentConv: 408 },
        { label: "D9", controlN: 2600, treatmentN: 2600, controlConv: 780, treatmentConv: 889 },
        { label: "D14", controlN: 3840, treatmentN: 3862, controlConv: 1152, treatmentConv: 1321 },
      ],
      3862
    );
    return { srm, itt, cuped, seq };
  }, [activeExperiment]);

  const attributionRows = useMemo(
    () => computeMarkovShapleyAttribution(JOURNEYS, blendLambda, { "LinkedIn Paid": paidReliability }),
    [blendLambda, paidReliability]
  );

  const banditArms = useMemo(
    () =>
      computeBanditAllocation(
        [
          { name: "Control Baseline", trials: 1000, conversions: ctrlConv },
          { name: "Guided Checklist v2", trials: 1000, conversions: trtConv },
          { name: "Interactive Quickstart", trials: 1000, conversions: 215 },
        ],
        guardrailFloor
      ),
    [ctrlConv, guardrailFloor, trtConv]
  );

  const customAiVerification = useMemo(() => {
    if (!activeExperiment || !activeExpDiagnostics) return null;
    return compileHawkVerifyAI(
      customAiDraft,
      activeExperiment,
      activeExpDiagnostics.itt,
      activeExpDiagnostics.srm.overallPreflight,
      [1, driftCheck.psi, activeExpDiagnostics.cuped.varianceReductionPct, activeExpDiagnostics.seq.latestAlwaysValidP]
    );
  }, [activeExpDiagnostics, activeExperiment, customAiDraft, driftCheck.psi]);

  const localUnified = useMemo(() => {
    const exp = experiments[0];
    const drift = computeHawkDriftPSI(
      "first_analysis_completed",
      "model_tier",
      { standard: 720, pro: 230, enterprise: 50 },
      simulateSchemaFault ? { standard: 190, pro: 765, enterprise: 45 } : { standard: 640, pro: 305, enterprise: 55 }
    );
    const stage1Status = simulateSchemaFault ? "BLOCKED" : drift.status === "SIGNIFICANT_DRIFT" ? "PROVISIONAL" : "VALID";
    const srm = exp ? runHawkGuardSRMPlus(exp) : null;
    const itt = exp ? computeHawkGateITT(exp) : null;
    const cuped = itt ? computeHawkVarianceCUPED(itt, 0.68, simulateSchemaFault ? 0.14 : 0.02) : null;
    const seq = itt
      ? computeHawkPeekSequential(
          [
            { label: "D4", controlN: 1200, treatmentN: 1200, controlConv: 360, treatmentConv: 408 },
            { label: "D9", controlN: 2600, treatmentN: 2600, controlConv: 780, treatmentConv: 889 },
            { label: "D14", controlN: 3840, treatmentN: 3862, controlConv: 1152, treatmentConv: 1321 },
          ],
          3862
        )
      : null;
    const weights = simulateSchemaFault
      ? { "LinkedIn Paid": 0.55, "Organic Search": 0.85, "Product Docs": 1.0 }
      : { "LinkedIn Paid": 0.9, "Organic Search": 1.0, "Product Docs": 1.0 };
    const attr = computeMarkovShapleyAttribution(JOURNEYS, 0.55, weights);
    const topAttr = attr[0] ?? { channel: "Signup", hybridSharePct: 32.7 };
    const sbgCurveLocal = computeSbgCohortForecast([100, 64, 50, 42], 12);
    const overallPreflight = stage1Status === "BLOCKED" || srm?.overallPreflight === "BLOCKED" ? "BLOCKED" : "PASS";

    const draftText =
      overallPreflight === "BLOCKED"
        ? `Unified run for ${exp?.name ?? "workspace"} is blocked because Stage 1 detected critical schema drift (PSI ${drift.psi}) and suppressed CUPAC variance reduction. Resolve instrumentation faults before interpreting lift.`
        : `For ${exp?.name ?? "experiment"}, ITT moved from ${itt?.ittControlRatePct}% to ${itt?.ittTreatmentRatePct}% (+${itt?.ittAbsoluteLiftPp} pp, p=${itt?.ittPValue}) with CUPAC cutting variance by ${cuped?.varianceReductionPct}% and mSPRT av-p=${seq?.latestAlwaysValidP}.`;
    const verified =
      exp && itt
        ? compileHawkVerifyAI(draftText, exp, itt, overallPreflight, [
            1,
            drift.psi,
            cuped?.varianceReductionPct ?? 0,
            seq?.latestAlwaysValidP ?? 0,
          ])
        : null;

    return {
      runId: simulateSchemaFault ? "run_sync_blocked_demo" : exp?.analysis_run_id ?? "run_sync_01",
      preflight: overallPreflight,
      stage1Status,
      psi: drift.psi,
      cupacVrPct: overallPreflight === "BLOCKED" ? 0 : (cuped?.varianceReductionPct ?? 46.2),
      cupacApplied: overallPreflight !== "BLOCKED" && Boolean(cuped?.cupedApplied),
      alwaysValidP: seq?.latestAlwaysValidP ?? 0.0027,
      sbgPeriods: Number((sbgCurveLocal.reduce((a, b) => a + b.forecastPct / 100, 0)).toFixed(2)),
      propensityAuc: 0.89,
      topChannel: topAttr.channel,
      topChannelPct: topAttr.hybridSharePct,
      aiSummary: draftText,
      aiVerified: Boolean(verified?.overallVerified),
    };
  }, [experiments, simulateSchemaFault]);

  const activeUnified = liveBackendUnified ?? localUnified;

  const executeLiveUnifiedBackend = async () => {
    setUnifiedRunning(true);
    try {
      const token = await getToken();
      const res = await apiRequest<{
        analysis_run_id: string;
        overall_preflight: string;
        stage1_quality: { status: string; drift_psi: { psi: number } };
        stage2_cohorts_ml: { sbg_forecast: { expected_retained_periods_36: number }; propensity_model: { roc_auc: number } };
        stage3_experimentation: {
          cupac_kfold: { variance_reduction_pct: number; cupac_applied: boolean };
          sequential_msprt: { latest_always_valid_p: number };
        };
        stage4_attribution: { channels: Array<{ channel: string; hybrid_share_pct: number }> };
        stage5_ai_synthesis: { summary: string; verification: { overall_verified: boolean } };
      }>("/api/v1/intelligence/run", {
        method: "POST",
        authToken: token,
        body: JSON.stringify({
          markov_blend_lambda: blendLambda,
          question: `Summarize synchronized intelligence across ${activeProduct.name}.`,
        }),
      });
      if (res.ok && res.data) {
        const d = res.data;
        setLiveBackendUnified({
          runId: d.analysis_run_id,
          preflight: d.overall_preflight,
          stage1Status: d.stage1_quality.status,
          psi: d.stage1_quality.drift_psi.psi,
          cupacVrPct: d.stage3_experimentation.cupac_kfold.variance_reduction_pct,
          cupacApplied: d.stage3_experimentation.cupac_kfold.cupac_applied,
          alwaysValidP: d.stage3_experimentation.sequential_msprt.latest_always_valid_p,
          sbgPeriods: d.stage2_cohorts_ml.sbg_forecast.expected_retained_periods_36,
          propensityAuc: d.stage2_cohorts_ml.propensity_model.roc_auc,
          topChannel: d.stage4_attribution.channels[0]?.channel ?? "Signup",
          topChannelPct: d.stage4_attribution.channels[0]?.hybrid_share_pct ?? 32.7,
          aiSummary: d.stage5_ai_synthesis.summary,
          aiVerified: d.stage5_ai_synthesis.verification.overall_verified,
        });
      } else {
        setLiveBackendUnified(null);
      }
    } finally {
      setUnifiedRunning(false);
    }
  };

  const runLiveCrawl = async () => {
    setAuditError(null);
    setAuditLoading(true);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "";
      if (!apiOnline || !base) {
        setLiveAuditResult(auditHtmlInstrumentationClient(targetUrl, htmlInput));
        return;
      }
      const res = await fetch(`${base}/api/v1/instrumentation/audit-site`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        throw new Error(typeof err.detail === "string" ? err.detail : `HTTP ${res.status}`);
      }
      const data = await res.json();
      setLiveAuditResult({
        auditedUrl: data.audited_url,
        title: data.title,
        detectedTrackers: data.detected_trackers ?? [],
        consentGateDetected: Boolean(data.privacy_hygiene?.consent_gate_detected),
        autocaptureRisk: Boolean(data.privacy_hygiene?.autocapture_risk_detected),
        candidateSchemas: (data.candidate_schemas ?? []).map((s: { source_cta_label: string; event_name: string }) => ({
          label: s.source_cta_label,
          eventName: s.event_name,
        })),
      });
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Live crawl unavailable; showing HTML snapshot audit.");
      setLiveAuditResult(auditHtmlInstrumentationClient(targetUrl, htmlInput));
    } finally {
      setAuditLoading(false);
    }
  };

  const generatedContractJson = useMemo(
    () =>
      JSON.stringify(
        clientAudit.candidateSchemas.map((s) => ({
          event_name: s.eventName,
          version: 1,
          source_cta: s.label,
          schema: { type: "object", additionalProperties: false, required: ["surface", "cta_variant"] },
        })),
        null,
        2
      ),
    [clientAudit.candidateSchemas]
  );

  const activeEnvKeys = keys.filter((k) => k.environment_kind === environment && k.status === "active");
  const openFaults = qualityIssues.filter((q) => q.acknowledgement !== "resolved");

  return (
    <WorkspaceShell>
      <PageHeader
        eyebrow="All-in-One Platform Studio"
        title="Complete Product Intelligence in One Tab"
        engineTag="6-in-1 Unified Suite"
        description="Everything in MetricHawk—website audits, event quality, KPIs, ML cohort forecasts, experiment preflight, channel ROI, and AI briefs—organized into 6 simple tabs anyone can operate effortlessly."
        showHubTabs={false}
        action={
          <button
            type="button"
            disabled={unifiedRunning}
            onClick={() => {
              setTab("unified");
              void executeLiveUnifiedBackend();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0753BE] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0269D7] disabled:opacity-50"
          >
            <Play size={14} aria-hidden="true" />
            <span>{unifiedRunning ? "Running All Engines..." : "Run Complete Check"}</span>
          </button>
        }
      />

      {/* Unified 6-Tab Navigation Strip */}
      <div className="mb-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" role="tablist" aria-label="All-in-One Studio tabs">
        {STUDIO_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                active
                  ? "border-[#0753BE] bg-[#0753BE] text-white shadow-md shadow-[#0753BE]/15"
                  : "border-[#E4E7EC] bg-white text-[#101828] hover:border-[#93C5FD] hover:bg-[#F7F9FC]"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <Icon size={15} className={active ? "text-white" : "text-[#0753BE]"} aria-hidden="true" />
                <span className={`font-mono text-[10px] font-semibold ${active ? "text-[#BFDBFE]" : "text-[#667085]"}`}>
                  {active ? "ACTIVE" : "OPEN"}
                </span>
              </div>
              <span className="mt-2 text-xs font-bold leading-4">{item.label}</span>
              <span className={`mt-0.5 text-[11px] leading-4 ${active ? "text-[#DBEAFE]" : "text-[#667085]"}`}>
                {item.helper}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Auto-Pilot (Unified 5-Stage Orchestrator) */}
      {tab === "unified" && (
        <div className="space-y-6">
          <section className="surface-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-[#061125]">
                    Full-Stack Auto-Pilot ({activeProduct.name} · {environment})
                  </h2>
                  <StatusPill
                    label={activeUnified.preflight === "BLOCKED" ? "Gate BLOCKED (Safe Hold)" : "All 5 Stages Healthy"}
                    tone={activeUnified.preflight === "BLOCKED" ? "danger" : "success"}
                  />
                </div>
                <p className="mt-1 text-xs text-[#475467]">
                  In plain English: We verify that tracking is clean first, then forecast retention, validate A/B lift, weight channel ROI, and compile a fact-checked brief.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLiveBackendUnified(null);
                    setSimulateSchemaFault((prev) => !prev);
                  }}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    simulateSchemaFault
                      ? "border-red-300 bg-[#FEF3F2] text-[#B42318]"
                      : "border-[#E4E7EC] bg-[#F7F9FC] text-[#344054] hover:bg-white"
                  }`}
                >
                  {simulateSchemaFault ? "Reset Fault Simulation" : "Test Fault Protection"}
                </button>
                <button
                  type="button"
                  disabled={unifiedRunning}
                  onClick={executeLiveUnifiedBackend}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
                >
                  <Play size={13} aria-hidden="true" />
                  <span>{unifiedRunning ? "Syncing..." : apiOnline ? "Sync Live Backend" : "Run Full Check"}</span>
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => setTab("quality_metrics")}
                className="surface-card-interactive p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">1 · Data Trust</span>
                  <StatusPill label={activeUnified.stage1Status} tone={activeUnified.stage1Status === "VALID" ? "success" : "danger"} />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-[#061125] tabular-nums">PSI {activeUnified.psi}</p>
                <p className="mt-1 text-[11px] text-[#667085]">Click to inspect events &amp; KPIs →</p>
              </button>

              <button
                type="button"
                onClick={() => setTab("ml_forecast")}
                className="surface-card-interactive p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">2 · ML Retention</span>
                  <StatusPill label={activeUnified.stage1Status === "VALID" ? "Valid" : "Provisional"} tone={activeUnified.stage1Status === "VALID" ? "info" : "warning"} />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-[#061125] tabular-nums">{activeUnified.sbgPeriods}p LTV</p>
                <p className="mt-1 text-[11px] text-[#667085]">AUC {activeUnified.propensityAuc} · View curves →</p>
              </button>

              <button
                type="button"
                onClick={() => setTab("experiments_attr")}
                className="surface-card-interactive p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">3 · Experiment Lift</span>
                  <StatusPill label={activeUnified.cupacApplied ? "CUPAC Active" : "Blocked"} tone={activeUnified.cupacApplied ? "success" : "danger"} />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-[#0753BE] tabular-nums">
                  {activeUnified.cupacVrPct > 0 ? `-${activeUnified.cupacVrPct}% Var` : "Paused"}
                </p>
                <p className="mt-1 text-[11px] text-[#667085]">Always-valid p={activeUnified.alwaysValidP} →</p>
              </button>

              <button
                type="button"
                onClick={() => setTab("experiments_attr")}
                className="surface-card-interactive p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">4 · Channel ROI</span>
                  <StatusPill label="Quality Weighted" tone="violet" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-[#061125] tabular-nums">{activeUnified.topChannelPct}%</p>
                <p className="mt-1 text-[11px] text-[#667085]">Top driver: {activeUnified.topChannel} →</p>
              </button>
            </div>
          </section>

          <section className="surface-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#4740D9]" />
                <h2 className="font-display text-base font-bold text-[#061125]">5 · Verified Executive Summary</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#667085]">{activeUnified.runId}</span>
                <StatusPill
                  label={activeUnified.aiVerified ? "100% Fact-Checked" : "Blocked Claim"}
                  tone={activeUnified.aiVerified ? "success" : "danger"}
                />
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#1E293B] bg-[#060F23] p-5 text-sm leading-7 text-[#E2E8F0]">
              <p>{activeUnified.aiSummary}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 font-mono text-[11px] text-[#7DD3FC]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-400" />
                  Every metric reconciled to {activeUnified.runId} · Preflight: {activeUnified.preflight}
                </span>
                <button
                  type="button"
                  onClick={() => setTab("decisions_privacy")}
                  className="text-white underline hover:text-[#7DD3FC]"
                >
                  Open Claim Verifier →
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Website Audit & SDK Setup */}
      {tab === "webaudit" && (
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
            <section className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">HawkAudit-Web — Public Site Tracker &amp; Contract Scanner</h2>
                  <p className="text-xs text-[#667085]">
                    Paste any public URL to detect trackers, consent gates, and auto-generate clean tracking schemas.
                  </p>
                </div>
                <StatusPill label="SSRF + robots.txt Safe" tone="success" />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    aria-label="Public URL to audit"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://your-saas-site.com"
                    className="min-w-[220px] flex-1 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 font-mono text-xs text-[#061125]"
                  />
                  <button
                    type="button"
                    disabled={auditLoading}
                    onClick={runLiveCrawl}
                    className="rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
                  >
                    {auditLoading ? "Auditing..." : apiOnline ? "Scan Live URL" : "Audit Snapshot"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#667085]">Presets:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLiveAuditResult(null);
                      setTargetUrl("https://metrichawk.vercel.app");
                      setHtmlInput(SAMPLE_HTML_METRICHAWK);
                    }}
                    className="rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                  >
                    Clean SDK Example
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLiveAuditResult(null);
                      setTargetUrl("https://legacy-crm-demo.example.com");
                      setHtmlInput(SAMPLE_HTML_LEGACY_AUTOCAPTURE);
                    }}
                    className="rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                  >
                    Legacy Autocapture Example
                  </button>
                </div>

                <textarea
                  aria-label="HTML markup snapshot"
                  rows={7}
                  value={htmlInput}
                  onChange={(e) => {
                    setLiveAuditResult(null);
                    setHtmlInput(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#E4E7EC] bg-[#060F23] p-3 font-mono text-[11px] leading-5 text-[#E2E8F0]"
                />
                {auditError && (
                  <p className="rounded-lg border border-amber-200 bg-[#FFFAEB] px-3 py-2 text-[11px] text-[#B54708]">
                    {auditError}
                  </p>
                )}
              </div>
            </section>

            <section className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">Audit Results &amp; Candidate Event Contracts</h2>
                  <p className="truncate font-mono text-[11px] text-[#667085]">{clientAudit.title}</p>
                </div>
                <StatusPill
                  label={clientAudit.autocaptureRisk ? "Autocapture Risk" : "Clean Explicit Stack"}
                  tone={clientAudit.autocaptureRisk ? "danger" : "success"}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <span className="text-[11px] text-[#667085]">Detected Scripts</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#061125]">{clientAudit.detectedTrackers.length}</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <span className="text-[11px] text-[#667085]">Consent Gate</span>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {clientAudit.consentGateDetected ? (
                      <span className="inline-flex items-center gap-1 text-[#15803D]">
                        <ShieldCheck size={14} /> Detected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#B42318]">
                        <ShieldAlert size={14} /> Missing CMP
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                {clientAudit.detectedTrackers.map((t) => (
                  <div key={t.tracker} className="flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2">
                    <span className="font-semibold text-[#061125]">
                      {t.tracker} <span className="font-normal text-[#667085]">· {t.category}</span>
                    </span>
                    <StatusPill
                      label={t.privacy_risk}
                      tone={t.privacy_risk === "High" ? "danger" : t.privacy_risk === "Medium" ? "warning" : "success"}
                    />
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    Auto-Generated Event Schemas ({clientAudit.candidateSchemas.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(generatedContractJson);
                      setCopiedSchema(true);
                      setTimeout(() => setCopiedSchema(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#E4E7EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#344054]"
                  >
                    {copiedSchema ? <Check size={12} className="text-[#15803D]" /> : <Copy size={12} />}
                    {copiedSchema ? "Copied" : "Copy JSON"}
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto rounded-lg bg-[#060F23] p-3 font-mono text-[11px] leading-5 text-[#E2E8F0]">
                  <code>{generatedContractJson}</code>
                </pre>
              </div>
            </section>
          </div>

          {/* Built-In Quick SDK Install + Instant Smoke Test */}
          <section className="surface-card grid gap-6 p-5 lg:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#061125]">Quick SDK Install ({activeEnvKeys.length} active keys in {environment})</h3>
                  <p className="text-xs text-[#667085]">Copy-paste into your app to send schema-validated events.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(SDK_SNIPPET);
                    setCopiedSdk(true);
                    setTimeout(() => setCopiedSdk(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#344054]"
                >
                  {copiedSdk ? <Check size={12} className="text-[#15803D]" /> : <Copy size={12} />}
                  {copiedSdk ? "Copied" : "Copy SDK"}
                </button>
              </div>
              <pre className="overflow-auto rounded-lg bg-[#060F23] p-3.5 font-mono text-[11px] leading-5 text-[#E2E8F0]">
                <code>{SDK_SNIPPET}</code>
              </pre>
            </div>

            <div className="flex flex-col justify-between space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#061125]">1-Click Ingestion Smoke Tester</h3>
                <p className="mt-1 text-xs text-[#667085]">
                  Verify how MetricHawk handles valid payloads vs missing fields or accidental PII before going live.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      { id: "valid", label: "Valid Event" },
                      { id: "missing_property", label: "Missing Property" },
                      { id: "pii_blocked", label: "PII Quarantine" },
                      { id: "duplicate", label: "Duplicate ID" },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setSmokeResult(simulateSmokeTest(sc.id))}
                      className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold text-[#061125] hover:border-[#93C5FD] hover:bg-white"
                    >
                      Test {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              {smokeResult ? (
                <div
                  className={`rounded-xl border p-3.5 text-xs ${
                    smokeResult.status === "accepted"
                      ? "border-emerald-200 bg-[#ECFDF3] text-[#15803D]"
                      : smokeResult.status === "duplicate"
                      ? "border-amber-200 bg-[#FFFAEB] text-[#B54708]"
                      : "border-red-200 bg-[#FEF3F2] text-[#B42318]"
                  }`}
                >
                  <p className="font-mono font-bold uppercase">
                    {smokeResult.status} ({smokeResult.code})
                  </p>
                  <p className="mt-1">{smokeResult.message}</p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F7F9FC] p-4 text-xs text-[#667085]">
                  Click any scenario above to test ingestion validation immediately, or{" "}
                  <Link href="/app/keys" className="font-semibold text-[#0753BE] hover:underline">
                    manage ingestion keys →
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Quality, Drift & Metric Contracts */}
      {tab === "quality_metrics" && (
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            <section className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">Open Event Quality Issues ({openFaults.length})</h2>
                  <p className="text-xs text-[#667085]">Acknowledge or resolve faulty event streams right here.</p>
                </div>
                <Link href="/app/events/quality" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE] hover:underline">
                  Full Quality Centre <ArrowUpRight size={13} />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase text-[#667085]">
                    <tr>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Count</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E7EC]">
                    {qualityIssues.map((q) => (
                      <tr key={q.id} className="hover:bg-[#F7F9FC]">
                        <td className="px-4 py-3">
                          <span className="block font-mono font-semibold text-[#061125]">{q.event_name}</span>
                          <span className="text-[11px] text-[#667085]">{q.issueReason}</span>
                        </td>
                        <td className="px-4 py-3">
                          <EventStatusBadge status={q.status} />
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{q.count}</td>
                        <td className="px-4 py-3 text-right">
                          {q.acknowledgement === "resolved" ? (
                            <StatusPill label="Resolved" tone="success" />
                          ) : (
                            <button
                              type="button"
                              disabled={role === "read_only"}
                              onClick={() => acknowledgeQualityIssue(q.id, "resolved")}
                              className="rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0753BE] hover:bg-[#EFF8FF] disabled:opacity-40"
                            >
                              Mark resolved
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">HawkDrift-PSI Semantic Drift Monitor</h2>
                  <p className="text-xs text-[#667085]">Catches silent category shifts inside valid payloads.</p>
                </div>
                <div className="inline-flex rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setDriftSeverityMode("healthy")}
                    className={`rounded-md px-2.5 py-1 font-semibold ${driftSeverityMode === "healthy" ? "bg-white text-[#061125] shadow-2xs" : "text-[#667085]"}`}
                  >
                    Healthy
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriftSeverityMode("drifted")}
                    className={`rounded-md px-2.5 py-1 font-semibold ${driftSeverityMode === "drifted" ? "bg-white text-[#B42318] shadow-2xs" : "text-[#667085]"}`}
                  >
                    Drifted
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <span className="text-[11px] text-[#667085]">PSI Score</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#061125]">{driftCheck.psi}</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <span className="text-[11px] text-[#667085]">JS Divergence (bits)</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#061125]">{driftCheck.jsDivergenceBits}</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <span className="text-[11px] text-[#667085]">Status</span>
                  <div className="mt-1">
                    <StatusPill
                      label={driftCheck.status}
                      tone={driftCheck.status === "SIGNIFICANT_DRIFT" ? "danger" : "success"}
                    />
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#475467]">
                Action: <strong className="font-mono">{driftCheck.recommendedGateAction}</strong>
                {driftCheck.topDriver
                  ? ` · Top driver: ${driftCheck.topDriver.category} (${driftCheck.topDriver.observedPct}% vs ${driftCheck.topDriver.baselinePct}% baseline)`
                  : ""}
              </p>
            </section>
          </div>

          <section className="surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">Governed Metric Contracts ({metrics.length})</h2>
                <p className="text-xs text-[#667085]">Locked KPI denominators shared everywhere across MetricHawk.</p>
              </div>
              <Link href="/app/metrics" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE] hover:underline">
                Manage contracts <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {metrics.slice(0, 4).map((m) => (
                <div key={m.id} className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#0753BE]">{m.slug}</span>
                    <StatusPill label={m.status} tone={m.status === "approved" ? "success" : "warning"} />
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#061125]">{m.name}</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#061125] tabular-nums">
                    {m.current_value !== null ? `${m.current_value}${m.unit === "%" ? "%" : ` ${m.unit}`}` : "—"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#667085]">{m.window_spec}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Product Health, Funnels & sBG Cohort ML */}
      {tab === "ml_forecast" && (
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-[#061125]">HawkPredict-sBG Cohort Survival Forecast</h2>
                    <StatusPill label="ML Forecast" tone="violet" />
                  </div>
                  <p className="mt-1 text-xs text-[#667085]">
                    Projects long-term retention from Day-1 survival without contaminating mature KPI denominators.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[11px] text-[#475467]">Day-1 Survival: {d1Retention}%</span>
                  <input
                    type="range"
                    min={40}
                    max={85}
                    value={d1Retention}
                    onChange={(e) => setD1Retention(Number(e.target.value))}
                    className="h-1.5 w-24 accent-[#0269D7]"
                  />
                </label>
              </div>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sbgCurve} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#667085" }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line type="monotone" dataKey="observedPct" name="Observed Mature (%)" stroke="#061125" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="forecastPct" name="sBG Forecast (%)" stroke="#4740D9" strokeDasharray="5 4" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="surface-card space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">Propensity &amp; Activation Funnel</h2>
                  <p className="text-xs text-[#667085]">Where users convert and what actions multiply retention</p>
                </div>
                <StatusPill label="AUC 0.89" tone="success" />
              </div>

              <div className="space-y-2">
                {funnelSteps.map((st, idx) => {
                  const baselineUsers = funnelSteps[0]?.users || st.users || 1;
                  const pct = Math.round((st.users / baselineUsers) * 100);
                  return (
                    <div key={st.id} className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] p-2.5 text-xs">
                      <div className="flex items-center justify-between font-semibold text-[#061125]">
                        <span>
                          {idx + 1}. {st.label}
                        </span>
                        <span className="font-mono text-[#0753BE]">{pct}% ({st.users.toLocaleString()})</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
                        <div className="h-full rounded-full bg-[#0269D7]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 border-t border-[#E4E7EC] pt-3 text-xs">
                <p className="text-[11px] font-bold uppercase text-[#667085]">L2 Logistic Drivers</p>
                {LOGISTIC_DRIVERS.slice(0, 3).map((drv) => (
                  <div key={drv.feature} className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                    <span className="font-mono text-[11px] text-[#061125]">{drv.feature}</span>
                    <span className="font-mono font-bold text-[#15803D]">{drv.oddsRatio}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="surface-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#061125]">Product Activation Trend ({healthSeries.length} days)</h2>
              <Link href="/app/analytics/health" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE] hover:underline">
                Full Analytics Suite <ArrowUpRight size={13} />
              </Link>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={healthSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#667085" }} />
                  <YAxis unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="activationRate" name="7-day Activation (%)" stroke="#0753BE" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="signupConversion" name="Signup Conversion (%)" stroke="#15803D" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: Experiments, Attribution & Bandits */}
      {tab === "experiments_attr" && (
        <div className="space-y-6">
          {activeExperiment && activeExpDiagnostics && (
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">
                    Experiment Integrity Check — {activeExperiment.name}
                  </h2>
                  <p className="text-xs text-[#667085]">
                    Checks split bias (SRM++), compliance lift (CACE), variance reduction (CUPED), and sequential p-value in one glance.
                  </p>
                </div>
                <select
                  aria-label="Select experiment"
                  value={activeExperiment.id}
                  onChange={(e) => setSelectedExpId(e.target.value)}
                  className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold text-[#061125]"
                >
                  {experiments.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                  <span className="text-[11px] text-[#667085]">SRM++ Preflight</span>
                  <div className="mt-1">
                    <StatusPill
                      label={activeExpDiagnostics.srm.overallPreflight}
                      tone={activeExpDiagnostics.srm.overallPreflight === "PASS" ? "success" : "danger"}
                    />
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-[#344054]">p={activeExpDiagnostics.srm.aggregatePValue}</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                  <span className="text-[11px] text-[#667085]">ITT vs Complier CACE</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#061125]">+{activeExpDiagnostics.itt.ittAbsoluteLiftPp} pp</p>
                  <p className="font-mono text-[11px] text-[#0753BE]">CACE: +{activeExpDiagnostics.itt.caceLiftPp} pp</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                  <span className="text-[11px] text-[#667085]">CUPED Variance Drop</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#15803D]">
                    -{activeExpDiagnostics.cuped.varianceReductionPct}%
                  </p>
                  <p className="text-[11px] text-[#667085]">Adjusted SE: {activeExpDiagnostics.cuped.cupedSePp} pp</p>
                </div>
                <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                  <span className="text-[11px] text-[#667085]">mSPRT Sequential</span>
                  <p className="mt-1 font-mono text-lg font-bold text-[#0753BE]">
                    p={activeExpDiagnostics.seq.latestAlwaysValidP}
                  </p>
                  <p className="text-[11px] text-[#667085]">Safe peeking enabled</p>
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            <section className="surface-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">HawkAttrib-MarkovShapley Channel ROI</h2>
                  <p className="text-xs text-[#667085]">Quality-weighted multi-touch conversion credit</p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="flex items-center gap-1.5 font-mono text-[11px]">
                    λ={blendLambda.toFixed(2)}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={blendLambda}
                      onChange={(e) => setBlendLambda(Number(e.target.value))}
                      className="h-1.5 w-16 accent-[#0269D7]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-mono text-[11px]">
                    Paid w={paidReliability.toFixed(2)}
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={paidReliability}
                      onChange={(e) => setPaidReliability(Number(e.target.value))}
                      className="h-1.5 w-16 accent-[#B54708]"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attributionRows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                    <XAxis dataKey="channel" tick={{ fontSize: 11, fill: "#667085" }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                    <Tooltip />
                    <Bar dataKey="hybridSharePct" name="Hybrid Attribution %" fill="#0269D7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#061125]">HawkBandit-MAB Traffic Optimizer</h2>
                  <p className="text-xs text-[#667085]">Shifts traffic to winning onboarding flows safely</p>
                </div>
                <StatusPill label={`Floor ${Math.round(guardrailFloor * 100)}%`} tone="info" />
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <label className="flex items-center gap-2 font-mono text-[11px]">
                  Control: {ctrlConv}
                  <input type="range" min={120} max={280} value={ctrlConv} onChange={(e) => setCtrlConv(Number(e.target.value))} className="h-1.5 w-16" />
                </label>
                <label className="flex items-center gap-2 font-mono text-[11px]">
                  Guided: {trtConv}
                  <input type="range" min={150} max={320} value={trtConv} onChange={(e) => setTrtConv(Number(e.target.value))} className="h-1.5 w-16" />
                </label>
                <label className="flex items-center gap-2 font-mono text-[11px]">
                  Floor: {Math.round(guardrailFloor * 100)}%
                  <input type="range" min={0.05} max={0.25} step={0.05} value={guardrailFloor} onChange={(e) => setGuardrailFloor(Number(e.target.value))} className="h-1.5 w-16" />
                </label>
              </div>

              <div className="space-y-2.5">
                {banditArms.map((arm) => (
                  <div key={arm.name} className="flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-[#061125]">{arm.name}</p>
                      <p className="font-mono text-[11px] text-[#667085]">Obs rate {arm.observedRatePct}% · UCB {arm.ucbTunedScore}</p>
                    </div>
                    <span className="font-mono text-lg font-bold text-[#0753BE]">{arm.recommendedAllocationPct}%</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 6: AI Brief Verification, Decisions & Privacy */}
      {tab === "decisions_privacy" && (
        <div className="grid gap-6 xl:grid-cols-2">
          <section className="surface-card space-y-4 p-5">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">HawkVerify-AI — Live Claim Hallucination Guard</h2>
                <p className="text-xs text-[#667085]">Edit any executive summary below; ungrounded numbers are flagged immediately.</p>
              </div>
              {customAiVerification && (
                <StatusPill
                  label={customAiVerification.overallVerified ? "Verified Safe" : "Flagged"}
                  tone={customAiVerification.overallVerified ? "success" : "danger"}
                />
              )}
            </div>

            <textarea
              aria-label="Test AI claim reconciliation"
              rows={4}
              value={customAiDraft}
              onChange={(e) => setCustomAiDraft(e.target.value)}
              className="w-full rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3 text-xs leading-6 text-[#061125]"
            />

            {customAiVerification && !customAiVerification.overallVerified && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FFFAEB] p-3 text-xs text-[#B54708]">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>
                  Unverified numbers or unsafe causal phrasing detected relative to {activeExperiment?.analysis_run_id}.
                </span>
              </div>
            )}

            <div className="space-y-2 border-t border-[#E4E7EC] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-[#667085]">Recent Human Decision Records</span>
                <Link href="/app/decisions" className="text-xs font-semibold text-[#0753BE] hover:underline">
                  Record new decision →
                </Link>
              </div>
              {decisions.slice(0, 3).map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#061125]">{d.experiment_name}</p>
                    <p className="font-mono text-[11px] text-[#667085]">{d.analysis_run_id}</p>
                  </div>
                  <StatusPill label={d.decision.toUpperCase()} tone="info" />
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card space-y-4 p-5">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">Governance, Privacy &amp; Audit Readiness</h2>
                <p className="text-xs text-[#667085]">Real-time compliance posture across your active workspace.</p>
              </div>
              <Link href="/app/governance" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0753BE] hover:underline">
                Full Governance <ArrowUpRight size={13} />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-[#ECFDF3] p-3 text-[#15803D]">
                <p className="font-bold">Consent Mode</p>
                <p className="mt-1">Fail-closed on unknown</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-[#ECFDF3] p-3 text-[#15803D]">
                <p className="font-bold">PII Boundary</p>
                <p className="mt-1">Edge quarantine active</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-[11px] font-bold uppercase text-[#667085]">Latest Audit Trail ({auditLog.length})</p>
              {auditLog.slice(0, 4).map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2">
                  <div>
                    <p className="font-semibold text-[#061125]">{item.action}</p>
                    <p className="font-mono text-[11px] text-[#667085]">{item.target_type}:{item.target_id}</p>
                  </div>
                  <span className="font-mono text-[10px] text-[#667085]">{item.actor_user_id}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
