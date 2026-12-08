"use client";

import { useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  Globe,
  Network,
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
import { StatusPill } from "@/components/ui/status-badge";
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

type LabTab = "unified" | "webaudit" | "ml_forecast" | "attribution" | "bandit";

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
  { feature: "first_analysis_latency_under_10m", logOdds: 1.42, oddsRatio: "4.14x", impact: "Positive driver" },
  { feature: "schema_contracts_approved_gt_2", logOdds: 1.18, oddsRatio: "3.25x", impact: "Positive driver" },
  { feature: "docs_api_viewed_day1", logOdds: 0.74, oddsRatio: "2.10x", impact: "Positive driver" },
  { feature: "missing_property_faults_day1", logOdds: -0.96, oddsRatio: "0.38x", impact: "Churn risk" },
];

export default function IntelligenceLabPage() {
  const { apiOnline, experiments, activeProduct } = useWorkspace();
  const { getToken } = useAuth();
  const [tab, setTab] = useState<LabTab>("unified");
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

  // 1. HawkAudit-Web state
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

  const clientAudit = useMemo(
    () => liveAuditResult ?? auditHtmlInstrumentationClient(targetUrl, htmlInput),
    [htmlInput, liveAuditResult, targetUrl]
  );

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
      setAuditError(err instanceof Error ? err.message : "Live crawl blocked or unavailable; showing HTML snapshot audit.");
      setLiveAuditResult(auditHtmlInstrumentationClient(targetUrl, htmlInput));
    } finally {
      setAuditLoading(false);
    }
  };

  // 2. sBG ML Forecast state
  const [d1Retention, setD1Retention] = useState(64);
  const sbgCurve = useMemo(() => {
    const d2 = Math.max(20, Math.round(d1Retention * 0.78));
    const d3 = Math.max(15, Math.round(d2 * 0.85));
    return computeSbgCohortForecast([100, d1Retention, d2, d3], 12);
  }, [d1Retention]);

  // 3. Markov + Shapley Attribution state
  const [blendLambda, setBlendLambda] = useState(0.55);
  const [paidReliability, setPaidReliability] = useState(0.75);
  const attributionRows = useMemo(
    () =>
      computeMarkovShapleyAttribution(JOURNEYS, blendLambda, {
        "LinkedIn Paid": paidReliability,
      }),
    [blendLambda, paidReliability]
  );

  // 4. Bandit MAB state
  const [ctrlConv, setCtrlConv] = useState(184);
  const [trtConv, setTrtConv] = useState(248);
  const [guardrailFloor, setGuardrailFloor] = useState(0.10);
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

  const generatedContractJson = useMemo(
    () =>
      JSON.stringify(
        clientAudit.candidateSchemas.map((s) => ({
          event_name: s.eventName,
          version: 1,
          source_cta: s.label,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["surface", "cta_variant"],
          },
        })),
        null,
        2
      ),
    [clientAudit.candidateSchemas]
  );

  return (
    <WorkspaceShell>
      <PageHeader
        title="Intelligence, ML & Web Audit Lab"
        engineTag="ML + Marketing + Web Scraper"
        description="Run SSRF-safe public site instrumentation audits (HawkAudit-Web), Shifted-Beta-Geometric retention forecasts, Markov-Shapley attribution, and SRM-safe bandits."
      />

      {/* Lab Selector Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-[#E4E7EC] pb-3" role="tablist" aria-label="Intelligence modules">
        {[
          { id: "unified" as const, label: "0. Unified Pipeline & AI Synthesis", icon: GitBranch },
          { id: "webaudit" as const, label: "1. Web Scraper & Schema Audit", icon: Globe },
          { id: "ml_forecast" as const, label: "2. sBG Cohort ML & Propensity", icon: Sparkles },
          { id: "attribution" as const, label: "3. Markov-Shapley Attribution", icon: Network },
          { id: "bandit" as const, label: "4. Bandit MAB Allocator", icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-[#0753BE] text-white"
                  : "border border-[#E4E7EC] bg-white text-[#344054] hover:bg-[#F7F9FC]"
              }`}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 0: Unified 5-Stage Synchronized Orchestrator */}
      {tab === "unified" && (
        <div className="space-y-6">
          <section className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-[#061125]">
                    Synchronized 5-Stage Intelligence &amp; Integrity Pipeline
                  </h2>
                  <StatusPill
                    label={activeUnified.preflight === "BLOCKED" ? "Gate BLOCKED (Propagated)" : "All 5 Stages Synchronized"}
                    tone={activeUnified.preflight === "BLOCKED" ? "danger" : "success"}
                  />
                </div>
                <p className="mt-1 text-xs text-[#667085]">
                  Executes Quality → ML Cohorts → Causal Experimentation (SRM++/ITT/CUPAC/mSPRT) → Telemetry-Weighted Attribution → HawkVerify-AI in one deterministic dependency chain.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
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
                  {simulateSchemaFault ? "Clear Stage 1 Fault" : "Simulate Stage 1 Fault"}
                </button>
                <button
                  type="button"
                  disabled={unifiedRunning}
                  onClick={executeLiveUnifiedBackend}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
                >
                  <Play size={13} aria-hidden="true" />
                  <span>{unifiedRunning ? "Running Pipeline..." : apiOnline ? "Run Unified Backend" : "Run Synchronized Pipeline"}</span>
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">Stage 1 · Quality</span>
                  <StatusPill label={activeUnified.stage1Status} tone={activeUnified.stage1Status === "VALID" ? "success" : "danger"} />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-[#061125] tabular-nums">PSI {activeUnified.psi}</p>
                <p className="mt-1 text-[11px] text-[#667085]">Drives channel reliability &amp; downstream locks</p>
              </div>

              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">Stage 2 · Cohorts ML</span>
                  <StatusPill label={activeUnified.stage1Status === "VALID" ? "Valid" : "Provisional"} tone={activeUnified.stage1Status === "VALID" ? "info" : "warning"} />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-[#061125] tabular-nums">{activeUnified.sbgPeriods}p LTV</p>
                <p className="mt-1 text-[11px] text-[#667085]">L2 Propensity ROC-AUC {activeUnified.propensityAuc}</p>
              </div>

              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">Stage 3 · Causal</span>
                  <StatusPill label={activeUnified.cupacApplied ? "CUPAC Active" : "Suppressed"} tone={activeUnified.cupacApplied ? "success" : "danger"} />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-[#0753BE] tabular-nums">
                  {activeUnified.cupacVrPct > 0 ? `-${activeUnified.cupacVrPct}% Var` : "0% (Gated)"}
                </p>
                <p className="mt-1 text-[11px] text-[#667085]">mSPRT always-valid p = {activeUnified.alwaysValidP}</p>
              </div>

              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#667085]">Stage 4 · Attribution</span>
                  <StatusPill label="Telemetry Weighted" tone="violet" />
                </div>
                <p className="mt-2 font-mono text-xl font-bold text-[#061125] tabular-nums">{activeUnified.topChannelPct}%</p>
                <p className="mt-1 text-[11px] text-[#667085]">Top driver: {activeUnified.topChannel}</p>
              </div>
            </div>
          </section>

          <section className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#4740D9]" />
                <h2 className="text-sm font-bold text-[#061125]">
                  Stage 5 · HawkVerify-AI Integrated Executive Synthesis
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#667085]">{activeUnified.runId}</span>
                <StatusPill
                  label={activeUnified.aiVerified ? "100% Evidence Reconciled" : "Blocked Claim"}
                  tone={activeUnified.aiVerified ? "success" : "danger"}
                />
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#E4E7EC] bg-[#060F23] p-4 text-sm leading-6 text-[#E2E8F0]">
              <p>{activeUnified.aiSummary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 font-mono text-[11px] text-[#7DD3FC]">
                <CheckCircle2 size={13} className="text-emerald-400" />
                <span>Every numerical token reconciled to {activeUnified.runId} · Preflight: {activeUnified.preflight}</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Tab 1: HawkAudit-Web */}
      {tab === "webaudit" && (
        <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">HawkAudit-Web — Public Site Tracker &amp; Contract Scraper</h2>
                <p className="text-xs text-[#667085]">
                  Enforces private-IP SSRF guard, robots.txt checks, zero PII capture, and zero login/CAPTCHA bypass.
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
                  className="min-w-[240px] flex-1 rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 font-mono text-xs text-[#061125]"
                />
                <button
                  type="button"
                  disabled={auditLoading}
                  onClick={runLiveCrawl}
                  className="rounded-lg bg-[#0753BE] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0269D7] disabled:opacity-50"
                >
                  {auditLoading ? "Auditing..." : apiOnline ? "Crawl live URL" : "Audit HTML snapshot"}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#667085]">Preset DOM snapshots:</span>
                <button
                  type="button"
                  onClick={() => {
                    setLiveAuditResult(null);
                    setTargetUrl("https://metrichawk.vercel.app");
                    setHtmlInput(SAMPLE_HTML_METRICHAWK);
                  }}
                  className="rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#061125] hover:bg-[#F7F9FC]"
                >
                  MetricHawk Clean SDK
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
                  Autocapture + Multi-Tag Funnel
                </button>
              </div>

              <div>
                <label htmlFor="audit-html" className="block font-semibold text-[#344054]">
                  Public HTML Markup / Sandbox Snapshot
                </label>
                <textarea
                  id="audit-html"
                  rows={8}
                  value={htmlInput}
                  onChange={(e) => {
                    setLiveAuditResult(null);
                    setHtmlInput(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-[#E4E7EC] bg-[#060F23] p-3 font-mono text-[11px] leading-5 text-[#E2E8F0]"
                />
              </div>

              {auditError && (
                <p className="rounded-lg border border-amber-200 bg-[#FFFAEB] px-3 py-2 text-[11px] text-[#B54708]">
                  {auditError}
                </p>
              )}
            </div>
          </section>

          <section className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EC] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">Audit Findings &amp; Synthesized Contracts</h2>
                <p className="truncate font-mono text-[11px] text-[#667085]">{clientAudit.title}</p>
              </div>
              <StatusPill
                label={clientAudit.autocaptureRisk ? "Autocapture Risk" : "Clean Explicit Stack"}
                tone={clientAudit.autocaptureRisk ? "danger" : "success"}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="text-[11px] text-[#667085]">Detected Trackers</span>
                <p className="mt-1 font-mono text-lg font-bold text-[#061125]">
                  {clientAudit.detectedTrackers.length}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                <span className="text-[11px] text-[#667085]">Fail-Closed Consent Gate</span>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold">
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

            <div className="space-y-2 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">Script Footprints</p>
              {clientAudit.detectedTrackers.length === 0 ? (
                <p className="rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2 text-[#667085]">
                  No known client-side tracking scripts detected.
                </p>
              ) : (
                clientAudit.detectedTrackers.map((t) => (
                  <div
                    key={t.tracker}
                    className="flex items-center justify-between rounded-lg border border-[#E4E7EC] bg-[#F7F9FC] px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-[#061125]">{t.tracker}</span>
                      <span className="ml-2 text-[11px] text-[#667085]">{t.category}</span>
                    </div>
                    <StatusPill
                      label={`Risk: ${t.privacy_risk}`}
                      tone={t.privacy_risk === "High" ? "danger" : t.privacy_risk === "Medium" ? "warning" : "success"}
                    />
                  </div>
                ))
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  Generated Candidate Schemas ({clientAudit.candidateSchemas.length})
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
                  {copiedSchema ? "Copied JSON" : "Copy Schemas"}
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg bg-[#060F23] p-3 font-mono text-[11px] leading-5 text-[#E2E8F0]">
                <code>{generatedContractJson}</code>
              </pre>
            </div>
          </section>
        </div>
      )}

      {/* Tab 2: HawkPredict-ML (sBG Survival + Logistic Propensity) */}
      {tab === "ml_forecast" && (
        <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
          <section className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#061125]">HawkPredict-sBG Cohort Survival Forecast</h2>
                  <StatusPill label="Model Forecast Only" tone="violet" />
                </div>
                <p className="mt-1 text-xs text-[#667085]">
                  Fader-Hardie Shifted-Beta-Geometric MLE survival projection strictly isolated from observed denominators.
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
                  <Line
                    type="monotone"
                    dataKey="forecastPct"
                    name="sBG Model Forecast (%)"
                    stroke="#4740D9"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">HawkPredict-L2Logistic Propensity</h2>
                <p className="text-xs text-[#667085]">Zero-PII L2-regularized log-odds feature attribution</p>
              </div>
              <StatusPill label="AUC 0.89 · Brier 0.09" tone="success" />
            </div>

            <div className="space-y-2.5 text-xs">
              {LOGISTIC_DRIVERS.map((drv) => (
                <div key={drv.feature} className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#061125]">{drv.feature}</span>
                    <span
                      className={`font-mono font-bold ${
                        drv.logOdds >= 0 ? "text-[#15803D]" : "text-[#B42318]"
                      }`}
                    >
                      {drv.logOdds >= 0 ? "+" : ""}
                      {drv.logOdds} ({drv.oddsRatio})
                    </span>
                  </div>
                  <span className="mt-1 block text-[11px] text-[#667085]">{drv.impact}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: HawkAttrib-MarkovShapley */}
      {tab === "attribution" && (
        <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
          <section className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
              <div>
                <h2 className="text-sm font-bold text-[#061125]">
                  HawkAttrib-MarkovShapley — Telemetry-Weighted Channel Attribution
                </h2>
                <p className="text-xs text-[#667085]">
                  Blends absorbing Markov Removal Effect with Shapley coalition credit, discounted by HawkTrace quality.
                </p>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#475467]">Markov lambda: {blendLambda.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={blendLambda}
                    onChange={(e) => setBlendLambda(Number(e.target.value))}
                    className="h-1.5 w-20 accent-[#0269D7]"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#475467]">Paid quality w: {paidReliability.toFixed(2)}</span>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={paidReliability}
                    onChange={(e) => setPaidReliability(Number(e.target.value))}
                    className="h-1.5 w-20 accent-[#B54708]"
                  />
                </label>
              </div>
            </div>

            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attributionRows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E4E7EC" strokeDasharray="3 3" />
                  <XAxis dataKey="channel" tick={{ fontSize: 11, fill: "#667085" }} />
                  <YAxis unit="%" tick={{ fontSize: 11, fill: "#667085" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="markovRemovalPct" name="Markov Removal %" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="shapleyPct" name="Shapley Value %" fill="#4740D9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="hybridSharePct" name="HawkTrace Hybrid %" fill="#0269D7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="surface-card overflow-hidden">
            <div className="border-b border-[#E4E7EC] px-5 py-4">
              <h2 className="text-sm font-bold text-[#061125]">Channel Attribution Table</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4E7EC] bg-[#F7F9FC] text-[11px] font-semibold uppercase text-[#667085]">
                <tr>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3 text-right">Markov</th>
                  <th className="px-4 py-3 text-right">Shapley</th>
                  <th className="px-4 py-3 text-right">Hybrid</th>
                  <th className="px-4 py-3 text-right">Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {attributionRows.map((row) => (
                  <tr key={row.channel}>
                    <td className="px-4 py-3 font-semibold text-[#061125]">{row.channel}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.markovRemovalPct}%</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.shapleyPct}%</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#0753BE] tabular-nums">
                      {row.hybridSharePct}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.reliabilityWeight}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* Tab 4: HawkBandit-MAB */}
      {tab === "bandit" && (
        <section className="surface-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#061125]">HawkBandit-MAB — Thompson Sampling + UCB1-Tuned</h2>
                <StatusPill label={`Min Causal Floor ${Math.round(guardrailFloor * 100)}%`} tone="info" />
              </div>
              <p className="mt-1 text-xs text-[#667085]">
                Adapts variant allocation while locking a minimum causal floor so SRM &amp; baseline estimation never collapse.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2">
                <span className="font-mono text-[11px]">Control conv (/1k): {ctrlConv}</span>
                <input
                  type="range"
                  min={120}
                  max={280}
                  value={ctrlConv}
                  onChange={(e) => setCtrlConv(Number(e.target.value))}
                  className="h-1.5 w-20 accent-[#667085]"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="font-mono text-[11px]">Guided conv (/1k): {trtConv}</span>
                <input
                  type="range"
                  min={150}
                  max={320}
                  value={trtConv}
                  onChange={(e) => setTrtConv(Number(e.target.value))}
                  className="h-1.5 w-20 accent-[#0269D7]"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="font-mono text-[11px]">Floor: {Math.round(guardrailFloor * 100)}%</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.25}
                  step={0.05}
                  value={guardrailFloor}
                  onChange={(e) => setGuardrailFloor(Number(e.target.value))}
                  className="h-1.5 w-20 accent-[#4740D9]"
                />
              </label>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {banditArms.map((arm) => (
              <div key={arm.name} className="rounded-xl border border-[#E4E7EC] bg-[#F7F9FC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#061125] text-sm">{arm.name}</span>
                  <Activity size={15} className="text-[#0753BE]" />
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-[#0753BE] tabular-nums">
                  {arm.recommendedAllocationPct}%
                </p>
                <p className="text-[11px] text-[#667085]">Recommended traffic allocation</p>
                <div className="mt-3 flex justify-between border-t border-[#E4E7EC] pt-2.5 font-mono text-[11px] text-[#344054]">
                  <span>Rate: {arm.observedRatePct}%</span>
                  <span>UCB-Tuned: {arm.ucbTunedScore}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </WorkspaceShell>
  );
}
