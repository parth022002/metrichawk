import type {
  CohortRowData,
  EventSchemaContract,
  ExperimentRecord,
  MetricContractRecord,
  PreflightCheckStatus,
  QualityDiagnosticRow,
} from "../types";

/**
 * Acklam's inverse standard normal CDF approximation (accurate to ~1.15e-9).
 * Used for deterministic sample-size and z-quantile planning in the UI.
 */
export function normalInvCdf(p: number): number {
  if (p <= 0 || p >= 1) throw new Error("Probability p must be in (0, 1).");
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/** Standard normal survival function P(Z > z) via Abramowitz & Stegun erf approx. */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

export function twoSidedNormalPValue(z: number): number {
  return Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
}

/* -------------------------------------------------------------------------- */
/* 1. HawkTrace: Schema-Drift & Downstream Blast-Radius Propagation           */
/* -------------------------------------------------------------------------- */

export interface BlastRadiusResult {
  faultedEvent: string;
  impactedSchemas: EventSchemaContract[];
  impactedMetrics: MetricContractRecord[];
  impactedExperiments: ExperimentRecord[];
  recommendedGateAction: "BLOCK_DOWNSTREAM" | "MARK_PROVISIONAL" | "WARN_ONLY" | "CLEAR";
  summary: string;
}

export function runHawkTraceBlastRadius(
  eventName: string,
  issues: QualityDiagnosticRow[],
  schemas: EventSchemaContract[],
  metrics: MetricContractRecord[],
  experiments: ExperimentRecord[]
): BlastRadiusResult {
  const eventIssues = issues.filter((i) => i.event_name === eventName && i.acknowledgement !== "resolved");
  const impactedSchemas = schemas.filter((s) => s.event_name === eventName);
  const impactedMetrics = metrics.filter((m) => m.required_events.includes(eventName));
  const metricIds = new Set(impactedMetrics.map((m) => m.id));
  const impactedExperiments = experiments.filter(
    (e) =>
      metricIds.has(e.primary_metric_id) ||
      e.guardrail_metric_ids.some((gid) => metricIds.has(gid)) ||
      e.exposure_event === eventName
  );

  const hasCriticalOrHigh = eventIssues.some(
    (i) => i.severity === "Critical" || i.severity === "High" || i.status === "INVALID" || i.status === "MISSING_PROPERTY" || i.status === "QUARANTINED"
  );
  const hasLate = eventIssues.some((i) => i.status === "LATE");

  let recommendedGateAction: BlastRadiusResult["recommendedGateAction"] = "CLEAR";
  let summary = `No unresolved upstream defects on ${eventName}. Downstream metrics remain trustworthy.`;

  if (hasCriticalOrHigh) {
    recommendedGateAction = "BLOCK_DOWNSTREAM";
    summary = `High/Critical schema or PII defect on ${eventName} propagates to ${impactedMetrics.length} metric contract(s) and blocks ${impactedExperiments.length} experiment(s).`;
  } else if (hasLate) {
    recommendedGateAction = "MARK_PROVISIONAL";
    summary = `Late arrival breach on ${eventName} marks ${impactedMetrics.length} downstream metric(s) as Provisional until grace window closes.`;
  } else if (eventIssues.length > 0) {
    recommendedGateAction = "WARN_ONLY";
    summary = `Non-blocking schema warning on ${eventName}; inspect affected properties across ${impactedMetrics.length} metric contract(s).`;
  }

  return {
    faultedEvent: eventName,
    impactedSchemas,
    impactedMetrics,
    impactedExperiments,
    recommendedGateAction,
    summary,
  };
}

export interface SchemaDiffItem {
  property: string;
  changeType: "ADDED_REQUIRED" | "ADDED_OPTIONAL" | "REMOVED" | "TYPE_CHANGED" | "UNCHANGED";
  breaking: boolean;
  detail: string;
}

export function computeSchemaStructuralDiff(contract: EventSchemaContract): SchemaDiffItem[] {
  const prev = contract.previousVersionProperties ?? [];
  const prevMap = new Map(prev.map((p) => [p.name, p]));
  const currMap = new Map(contract.properties.map((p) => [p.name, p]));
  const diffs: SchemaDiffItem[] = [];

  for (const curr of contract.properties) {
    const old = prevMap.get(curr.name);
    if (!old) {
      diffs.push({
        property: curr.name,
        changeType: curr.required ? "ADDED_REQUIRED" : "ADDED_OPTIONAL",
        breaking: curr.required,
        detail: curr.required
          ? `New required ${curr.type} field (older SDK versions will fail validation)`
          : `New optional ${curr.type} field (backwards compatible)`,
      });
    } else if (old.type !== curr.type || (!old.required && curr.required)) {
      diffs.push({
        property: curr.name,
        changeType: "TYPE_CHANGED",
        breaking: true,
        detail: `${old.type}${old.required ? " (req)" : " (opt)"} → ${curr.type}${curr.required ? " (req)" : " (opt)"}`,
      });
    } else {
      diffs.push({
        property: curr.name,
        changeType: "UNCHANGED",
        breaking: false,
        detail: `${curr.type} · ${curr.required ? "required" : "optional"}`,
      });
    }
  }

  for (const old of prev) {
    if (!currMap.has(old.name)) {
      diffs.push({
        property: old.name,
        changeType: "REMOVED",
        breaking: true,
        detail: "Property removed from contract; downstream metric filters referencing it will break",
      });
    }
  }

  return diffs;
}

/* -------------------------------------------------------------------------- */
/* 2. HawkGate-ITT: Exposure-Gated Dilution, Contamination & CACE Engine      */
/* -------------------------------------------------------------------------- */

export interface HawkGateITTAnalysis {
  controlAssigned: number;
  controlExposed: number;
  treatmentAssigned: number;
  treatmentExposed: number;
  controlDilutionPct: number;
  treatmentDilutionPct: number;
  contaminationRatePct: number;
  contaminationBlocked: boolean;
  exposureAsymmetryPValue: number;
  ittControlRatePct: number;
  ittTreatmentRatePct: number;
  ittAbsoluteLiftPp: number;
  ittCi95LowPp: number;
  ittCi95HighPp: number;
  ittPValue: number;
  caceLiftPp: number | null;
  varianceInflationFactor: number;
  effectiveMdeRequiredSamplesPerArm: number;
}

export function computeHawkGateITT(experiment: ExperimentRecord): HawkGateITTAnalysis {
  const [ctrl, trt] = experiment.variants;
  const ctrlDilution = ctrl.assigned > 0 ? (1 - ctrl.exposed / ctrl.assigned) * 100 : 0;
  const trtDilution = trt.assigned > 0 ? (1 - trt.exposed / trt.assigned) * 100 : 0;
  const totalAssigned = ctrl.assigned + trt.assigned;
  const totalDual = ctrl.dualExposed + trt.dualExposed;
  const contaminationRatePct = totalAssigned > 0 ? (totalDual / totalAssigned) * 100 : 0;
  const contaminationBlocked = contaminationRatePct > 0.5;

  // Exposure asymmetry z-test between control exposure rate and treatment exposure rate
  const rC = ctrl.assigned > 0 ? ctrl.exposed / ctrl.assigned : 0;
  const rT = trt.assigned > 0 ? trt.exposed / trt.assigned : 0;
  const rPool = totalAssigned > 0 ? (ctrl.exposed + trt.exposed) / totalAssigned : 0;
  const seExp =
    ctrl.assigned > 0 && trt.assigned > 0
      ? Math.sqrt(Math.max(1e-12, rPool * (1 - rPool) * (1 / ctrl.assigned + 1 / trt.assigned)))
      : 1;
  const zExp = (rT - rC) / seExp;
  const exposureAsymmetryPValue = twoSidedNormalPValue(zExp);

  // ITT two-proportion difference + Wald/Newcombe-style 95% CI
  const pC = ctrl.assigned > 0 ? ctrl.outcomes / ctrl.assigned : 0;
  const pT = trt.assigned > 0 ? trt.outcomes / trt.assigned : 0;
  const ittDiff = pT - pC;
  const seItt = Math.sqrt(
    Math.max(
      1e-12,
      (pC * (1 - pC)) / Math.max(1, ctrl.assigned) + (pT * (1 - pT)) / Math.max(1, trt.assigned)
    )
  );
  const zCrit = normalInvCdf(1 - experiment.alpha / 2);
  const pPool = totalAssigned > 0 ? (ctrl.outcomes + trt.outcomes) / totalAssigned : 0;
  const sePool = Math.sqrt(
    Math.max(
      1e-12,
      pPool * (1 - pPool) * (1 / Math.max(1, ctrl.assigned) + 1 / Math.max(1, trt.assigned))
    )
  );
  const ittPValue = twoSidedNormalPValue(ittDiff / sePool);

  // CACE / Bloom diagnostic when contamination is low and exposure rate > 0.1
  const caceLiftPp = !contaminationBlocked && rT > 0.1 ? (ittDiff / rT) * 100 : null;
  const complianceMean = (rC + rT) / 2 || 1;
  const varianceInflationFactor = 1 / Math.max(0.05, complianceMean * complianceMean);

  const naivePerArm = computeSampleSizePerArm(
    experiment.baseline_rate_pct / 100,
    experiment.mde_absolute_pp / 100,
    experiment.alpha,
    experiment.target_power
  );

  return {
    controlAssigned: ctrl.assigned,
    controlExposed: ctrl.exposed,
    treatmentAssigned: trt.assigned,
    treatmentExposed: trt.exposed,
    controlDilutionPct: Number(ctrlDilution.toFixed(2)),
    treatmentDilutionPct: Number(trtDilution.toFixed(2)),
    contaminationRatePct: Number(contaminationRatePct.toFixed(3)),
    contaminationBlocked,
    exposureAsymmetryPValue: Number(exposureAsymmetryPValue.toFixed(4)),
    ittControlRatePct: Number((pC * 100).toFixed(2)),
    ittTreatmentRatePct: Number((pT * 100).toFixed(2)),
    ittAbsoluteLiftPp: Number((ittDiff * 100).toFixed(2)),
    ittCi95LowPp: Number(((ittDiff - zCrit * seItt) * 100).toFixed(2)),
    ittCi95HighPp: Number(((ittDiff + zCrit * seItt) * 100).toFixed(2)),
    ittPValue: Number(ittPValue.toFixed(4)),
    caceLiftPp: caceLiftPp !== null ? Number(caceLiftPp.toFixed(2)) : null,
    varianceInflationFactor: Number(varianceInflationFactor.toFixed(2)),
    effectiveMdeRequiredSamplesPerArm: Math.ceil(naivePerArm * varianceInflationFactor),
  };
}

export function computeSampleSizePerArm(
  baselineRate: number,
  absoluteMde: number,
  alpha = 0.05,
  power = 0.8
): number {
  const p1 = Math.max(0.001, Math.min(0.999, baselineRate));
  const p2 = Math.max(0.001, Math.min(0.999, baselineRate + absoluteMde));
  const pBar = (p1 + p2) / 2;
  const zAlpha = normalInvCdf(1 - alpha / 2);
  const zBeta = normalInvCdf(power);
  const num = Math.pow(
    zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)),
    2
  );
  const den = Math.pow(p2 - p1, 2);
  return Math.ceil(num / Math.max(1e-9, den));
}

/* -------------------------------------------------------------------------- */
/* 3. HawkGuard-SRM++: Stratified Temporal SRM & Covariate Balance            */
/* -------------------------------------------------------------------------- */

export interface StratumSrmResult {
  date: string;
  controlAssigned: number;
  treatmentAssigned: number;
  observedTreatmentSharePct: number;
  expectedTreatmentSharePct: number;
  chiSquare: number;
  rawPValue: number;
  holmAdjustedPValue: number;
  flagged: boolean;
  note?: string;
}

export interface HawkGuardSRMResult {
  aggregateChiSquare: number;
  aggregatePValue: number;
  aggregatePassed: boolean;
  temporalDriftDetected: boolean;
  stratumResults: StratumSrmResult[];
  maxCovariateSmd: number;
  covariateBalanced: boolean;
  overallSrmStatus: PreflightCheckStatus;
  preflightChecks: Array<{
    key: string;
    name: string;
    status: PreflightCheckStatus;
    summary: string;
    remediation: string;
  }>;
  overallPreflight: PreflightCheckStatus;
}

export function runHawkGuardSRMPlus(experiment: ExperimentRecord): HawkGuardSRMResult {
  const [ctrl, trt] = experiment.variants;
  const totalCtrl = ctrl.assigned;
  const totalTrt = trt.assigned;
  const grandTotal = totalCtrl + totalTrt;
  const expectedCtrlShare = ctrl.allocationPct / 100;
  const expectedTrtShare = trt.allocationPct / 100;

  let aggChi = 0;
  let aggP = 1;
  if (grandTotal > 0) {
    const expC = grandTotal * expectedCtrlShare;
    const expT = grandTotal * expectedTrtShare;
    aggChi = Math.pow(totalCtrl - expC, 2) / expC + Math.pow(totalTrt - expT, 2) / expT;
    // df=1 chi-square p-value equals 2 * (1 - Phi(sqrt(chi2)))
    aggP = twoSidedNormalPValue(Math.sqrt(aggChi));
  }
  const aggregatePassed = aggP >= 0.001;

  // Stratified daily SRM with Bonferroni-Holm step-down adjustment
  const rawStrata = experiment.daily_strata.map((s) => {
    const n = s.controlAssigned + s.treatmentAssigned;
    if (n === 0) {
      return {
        date: s.date,
        controlAssigned: 0,
        treatmentAssigned: 0,
        observedTreatmentSharePct: 0,
        expectedTreatmentSharePct: trt.allocationPct,
        chiSquare: 0,
        rawPValue: 1,
        note: s.note,
      };
    }
    const eC = n * expectedCtrlShare;
    const eT = n * expectedTrtShare;
    const chi = Math.pow(s.controlAssigned - eC, 2) / eC + Math.pow(s.treatmentAssigned - eT, 2) / eT;
    const rawP = twoSidedNormalPValue(Math.sqrt(chi));
    return {
      date: s.date,
      controlAssigned: s.controlAssigned,
      treatmentAssigned: s.treatmentAssigned,
      observedTreatmentSharePct: Number(((s.treatmentAssigned / n) * 100).toFixed(2)),
      expectedTreatmentSharePct: trt.allocationPct,
      chiSquare: Number(chi.toFixed(3)),
      rawPValue: rawP,
      note: s.note,
    };
  });

  const sortedIndices = rawStrata
    .map((item, idx) => ({ idx, p: item.rawPValue }))
    .sort((a, b) => a.p - b.p);
  const holmAdjusted = new Array<number>(rawStrata.length).fill(1);
  let runningMax = 0;
  const m = rawStrata.length;
  sortedIndices.forEach((entry, rank) => {
    const adj = Math.min(1, entry.p * (m - rank));
    runningMax = Math.max(runningMax, adj);
    holmAdjusted[entry.idx] = runningMax;
  });

  const stratumResults: StratumSrmResult[] = rawStrata.map((s, idx) => ({
    ...s,
    rawPValue: Number(s.rawPValue.toFixed(5)),
    holmAdjustedPValue: Number(holmAdjusted[idx].toFixed(5)),
    flagged: holmAdjusted[idx] < 0.01,
  }));

  const temporalDriftDetected = stratumResults.some((s) => s.flagged);
  const maxCovariateSmd = experiment.covariates.reduce((acc, c) => Math.max(acc, Math.abs(c.smd)), 0);
  const covariateBalanced = maxCovariateSmd <= 0.1;

  let overallSrmStatus: PreflightCheckStatus = "PASS";
  if (!aggregatePassed || temporalDriftDetected) {
    overallSrmStatus = "BLOCKED";
  } else if (!covariateBalanced) {
    overallSrmStatus = "WARNING";
  }

  const itt = computeHawkGateITT(experiment);
  const requiredPerArm = itt.effectiveMdeRequiredSamplesPerArm;
  const sampleReady = Math.min(ctrl.assigned, trt.assigned) >= requiredPerArm && experiment.days_elapsed >= experiment.horizon_days;

  const guardrailsBlocked = experiment.guardrails.some((g) => g.status === "BLOCKED");
  const guardrailsWarn = experiment.guardrails.some((g) => g.status === "WARNING");

  const preflightChecks: HawkGuardSRMResult["preflightChecks"] = [
    {
      key: "event_contract",
      name: "Event & Metric Contract Approval",
      status: experiment.event_quality_ok ? "PASS" : "BLOCKED",
      summary: experiment.event_quality_note,
      remediation: experiment.event_quality_ok
        ? "All required primary and guardrail event schemas are approved and active."
        : "Repair schema mismatch / missing required properties in Event Quality Centre before interpreting outcomes.",
    },
    {
      key: "assignment_integrity",
      name: "Immutable Assignment & Allocation",
      status: ctrl.allocationPct + trt.allocationPct === 100 ? "PASS" : "BLOCKED",
      summary: `Split ${ctrl.allocationPct}% / ${trt.allocationPct}% across ${grandTotal.toLocaleString()} assigned units.`,
      remediation: "Ensure allocations sum to 100% and HMAC assignment keys remain immutable.",
    },
    {
      key: "exposure_integrity",
      name: "Exposure Reconciliation & Contamination",
      status: itt.contaminationBlocked
        ? "BLOCKED"
        : itt.exposureAsymmetryPValue < 0.01
        ? "WARNING"
        : "PASS",
      summary: `Dual-variant exposure: ${itt.contaminationRatePct}%; Exposure rate C=${(100 - itt.controlDilutionPct).toFixed(1)}% vs T=${(100 - itt.treatmentDilutionPct).toFixed(1)}% (asymmetry p=${itt.exposureAsymmetryPValue}).`,
      remediation: itt.contaminationBlocked
        ? "Quarantine dual-exposed units and fix sticky bucketing in the host renderer."
        : "Monitor pre-exposure dilution; emit exposure only after treatment UI renders.",
    },
    {
      key: "srm_plus",
      name: "HawkGuard-SRM++ (Aggregate & Temporal)",
      status: overallSrmStatus,
      summary: `Aggregate SRM p=${aggP.toFixed(4)} (${aggregatePassed ? "pass" : "FAIL"}); Stratified daily drift: ${temporalDriftDetected ? "DETECTED" : "none"}; max covariate SMD=${maxCovariateSmd.toFixed(3)}.`,
      remediation: temporalDriftDetected
        ? "Inspect flagged daily strata for bot traffic, SDK rollouts, or canceling assignment bugs."
        : "No action required; daily strata and covariates are balanced.",
    },
    {
      key: "sample_readiness",
      name: "Dilution-Adjusted Sample & Horizon",
      status: sampleReady ? "PASS" : "WARNING",
      summary: `${Math.min(ctrl.assigned, trt.assigned).toLocaleString()} / ${requiredPerArm.toLocaleString()} min units per arm (VIF ${itt.varianceInflationFactor}×); Day ${experiment.days_elapsed} of ${experiment.horizon_days}.`,
      remediation: sampleReady
        ? "Pre-registered fixed horizon and dilution-adjusted sample target reached."
        : "Continue running to pre-registered horizon; label current readout Underpowered/Provisional.",
    },
    {
      key: "guardrails",
      name: "Safety Guardrails",
      status: guardrailsBlocked ? "BLOCKED" : guardrailsWarn ? "WARNING" : "PASS",
      summary: `${experiment.guardrails.length} guardrail metrics tracked (${experiment.guardrails.filter((g) => g.status !== "PASS").length} flagged).`,
      remediation: guardrailsBlocked
        ? "A safety guardrail breached threshold. Do not ship without explicit owner review."
        : "All guardrails within pre-registered tolerances.",
    },
  ];

  const overallPreflight: PreflightCheckStatus = preflightChecks.some((c) => c.status === "BLOCKED")
    ? "BLOCKED"
    : preflightChecks.some((c) => c.status === "WARNING")
    ? "WARNING"
    : "PASS";

  return {
    aggregateChiSquare: Number(aggChi.toFixed(4)),
    aggregatePValue: Number(aggP.toFixed(4)),
    aggregatePassed,
    temporalDriftDetected,
    stratumResults,
    maxCovariateSmd: Number(maxCovariateSmd.toFixed(3)),
    covariateBalanced,
    overallSrmStatus,
    preflightChecks,
    overallPreflight,
  };
}

/* -------------------------------------------------------------------------- */
/* 4. HawkMature-Horizon: Right-Censoring Cohort Summary                      */
/* -------------------------------------------------------------------------- */

export interface CohortMaturitySummary {
  matureCellCount: number;
  provisionalCellCount: number;
  incompleteCellCount: number;
  matureD7RatePct: number | null;
  matureDenominator: number;
}

export function summarizeCohortMaturity(rows: CohortRowData[], targetDay = 7): CohortMaturitySummary {
  let matureCellCount = 0;
  let provisionalCellCount = 0;
  let incompleteCellCount = 0;
  let d7Num = 0;
  let d7Den = 0;

  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.maturity === "MATURE") matureCellCount += 1;
      else if (cell.maturity === "PROVISIONAL") provisionalCellCount += 1;
      else incompleteCellCount += 1;

      if (cell.dayOffset === targetDay && cell.maturity === "MATURE" && cell.retainedUsers !== null) {
        d7Num += cell.retainedUsers;
        d7Den += row.cohortSize;
      }
    }
  }

  return {
    matureCellCount,
    provisionalCellCount,
    incompleteCellCount,
    matureD7RatePct: d7Den > 0 ? Number(((d7Num / d7Den) * 100).toFixed(2)) : null,
    matureDenominator: d7Den,
  };
}

/* -------------------------------------------------------------------------- */
/* 5. HawkVerify-AI: Deterministic Evidence Reconciliation Compiler             */
/* -------------------------------------------------------------------------- */

export interface ReconciledClaim {
  id: string;
  statement: string;
  verifiedNumbers: string[];
  unmatchedNumbers: string[];
  prohibitedLanguageFound: string[];
  status: "VERIFIED" | "BLOCKED";
  sourceTag: string;
}

const BANNED_CAUSAL_PATTERNS = [
  /\bstatistically significant winner\b/i,
  /\bproven winner\b/i,
  /\bship immediately\b/i,
  /\bguaranteed lift\b/i,
  /\bdefinitely caused\b/i,
  /\bno effect\b/i,
];

export function compileHawkVerifyAI(
  draftText: string,
  experiment: ExperimentRecord,
  itt: HawkGateITTAnalysis,
  preflightStatus: PreflightCheckStatus,
  extraNumbers: Array<number | string> = []
): {
  claims: ReconciledClaim[];
  overallVerified: boolean;
  allowedNumbers: string[];
} {
  const allowedNumericPool = new Set<string>([
    String(itt.ittControlRatePct),
    itt.ittControlRatePct.toFixed(2),
    itt.ittControlRatePct.toFixed(1),
    String(itt.ittTreatmentRatePct),
    itt.ittTreatmentRatePct.toFixed(2),
    itt.ittTreatmentRatePct.toFixed(1),
    Math.abs(itt.ittAbsoluteLiftPp).toFixed(2),
    Math.abs(itt.ittAbsoluteLiftPp).toFixed(1),
    itt.ittCi95LowPp.toFixed(2),
    itt.ittCi95HighPp.toFixed(2),
    itt.ittPValue.toFixed(4),
    itt.ittPValue.toFixed(3),
    String(itt.ittPValue),
    String(itt.controlAssigned),
    String(itt.treatmentAssigned),
    String(itt.controlExposed),
    String(itt.treatmentExposed),
    itt.contaminationRatePct.toFixed(3),
    String(experiment.primary_metric_version),
    String(experiment.horizon_days),
    String(experiment.days_elapsed),
    ...(itt.caceLiftPp !== null ? [Math.abs(itt.caceLiftPp).toFixed(2), Math.abs(itt.caceLiftPp).toFixed(1)] : []),
    ...extraNumbers.map((n) => String(n)),
  ]);

  const sentences = draftText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const claims: ReconciledClaim[] = sentences.map((sentence, idx) => {
    const numberMatches = sentence.match(/-?\d[\d,]*(?:\.\d+)?/g) ?? [];
    const verifiedNumbers: string[] = [];
    const unmatchedNumbers: string[] = [];

    for (const raw of numberMatches) {
      const normalized = raw.replaceAll(",", "").replace(/^-/, "");
      if (allowedNumericPool.has(normalized) || allowedNumericPool.has(raw.replaceAll(",", ""))) {
        verifiedNumbers.push(raw);
      } else {
        unmatchedNumbers.push(raw);
      }
    }

    const prohibitedLanguageFound: string[] = [];
    for (const pattern of BANNED_CAUSAL_PATTERNS) {
      const match = sentence.match(pattern);
      if (match) {
        if (preflightStatus !== "PASS" || experiment.conclusion !== "Valid" || /no effect|guaranteed|definitely caused/i.test(match[0])) {
          prohibitedLanguageFound.push(match[0]);
        }
      }
    }

    const status = unmatchedNumbers.length === 0 && prohibitedLanguageFound.length === 0 ? "VERIFIED" : "BLOCKED";

    return {
      id: `claim_${idx + 1}`,
      statement: sentence,
      verifiedNumbers,
      unmatchedNumbers,
      prohibitedLanguageFound,
      status,
      sourceTag: `${experiment.analysis_run_id} · metric v${experiment.primary_metric_version} · ${experiment.filters_hash}`,
    };
  });

  return {
    claims,
    overallVerified: claims.length > 0 && claims.every((c) => c.status === "VERIFIED"),
    allowedNumbers: Array.from(allowedNumericPool),
  };
}

/* -------------------------------------------------------------------------- */
/* CSV Formula Injection Safe Exporter (SEC-010)                              */
/* -------------------------------------------------------------------------- */

export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildScopedCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
  metadata: Record<string, string>
): string {
  const metaLines = Object.entries(metadata).map(([k, v]) => `# ${sanitizeCsvCell(k)}: ${sanitizeCsvCell(v)}`);
  const headerLine = headers.map(sanitizeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(","));
  return [...metaLines, headerLine, ...dataLines].join("\n");
}

/* -------------------------------------------------------------------------- */
/* 6. HawkVariance-CUPED: Safety-Gated Pre-Exposure Variance Reduction        */
/* -------------------------------------------------------------------------- */

export interface CupedResult {
  status: "APPLIED" | "SUPPRESSED_COVARIATE_IMBALANCE" | "NO_VARIANCE_SIGNAL";
  cupedApplied: boolean;
  correlationR: number;
  covariateSmd: number;
  varianceReductionPct: number;
  effectiveSampleMultiplier: number;
  unadjustedSePp: number;
  cupedSePp: number;
  unadjustedCi95LowPp: number;
  unadjustedCi95HighPp: number;
  cupedCi95LowPp: number;
  cupedCi95HighPp: number;
  cupedPValue: number;
}

export function computeHawkVarianceCUPED(
  itt: HawkGateITTAnalysis,
  correlationR: number,
  covariateSmd = 0.02
): CupedResult {
  const halfWidth = Math.max(0.05, (itt.ittCi95HighPp - itt.ittCi95LowPp) / 2);
  const unadjustedSePp = Number((halfWidth / 1.95996).toFixed(3));
  const absR = Math.min(0.95, Math.max(0, Math.abs(correlationR)));

  if (Math.abs(covariateSmd) > 0.10) {
    return {
      status: "SUPPRESSED_COVARIATE_IMBALANCE",
      cupedApplied: false,
      correlationR: Number(absR.toFixed(2)),
      covariateSmd: Number(Math.abs(covariateSmd).toFixed(3)),
      varianceReductionPct: 0,
      effectiveSampleMultiplier: 1,
      unadjustedSePp,
      cupedSePp: unadjustedSePp,
      unadjustedCi95LowPp: itt.ittCi95LowPp,
      unadjustedCi95HighPp: itt.ittCi95HighPp,
      cupedCi95LowPp: itt.ittCi95LowPp,
      cupedCi95HighPp: itt.ittCi95HighPp,
      cupedPValue: itt.ittPValue,
    };
  }

  if (absR < 0.05) {
    return {
      status: "NO_VARIANCE_SIGNAL",
      cupedApplied: false,
      correlationR: Number(absR.toFixed(2)),
      covariateSmd: Number(Math.abs(covariateSmd).toFixed(3)),
      varianceReductionPct: 0,
      effectiveSampleMultiplier: 1,
      unadjustedSePp,
      cupedSePp: unadjustedSePp,
      unadjustedCi95LowPp: itt.ittCi95LowPp,
      unadjustedCi95HighPp: itt.ittCi95HighPp,
      cupedCi95LowPp: itt.ittCi95LowPp,
      cupedCi95HighPp: itt.ittCi95HighPp,
      cupedPValue: itt.ittPValue,
    };
  }

  const varianceReduction = absR * absR;
  const seScale = Math.sqrt(1 - varianceReduction);
  const cupedSePp = Number((unadjustedSePp * seScale).toFixed(3));
  const cupedHalf = 1.95996 * cupedSePp;
  const cupedZ = cupedSePp > 0 ? itt.ittAbsoluteLiftPp / cupedSePp : 0;

  return {
    status: "APPLIED",
    cupedApplied: true,
    correlationR: Number(absR.toFixed(2)),
    covariateSmd: Number(Math.abs(covariateSmd).toFixed(3)),
    varianceReductionPct: Number((varianceReduction * 100).toFixed(1)),
    effectiveSampleMultiplier: Number((1 / (1 - varianceReduction)).toFixed(2)),
    unadjustedSePp,
    cupedSePp,
    unadjustedCi95LowPp: itt.ittCi95LowPp,
    unadjustedCi95HighPp: itt.ittCi95HighPp,
    cupedCi95LowPp: Number((itt.ittAbsoluteLiftPp - cupedHalf).toFixed(2)),
    cupedCi95HighPp: Number((itt.ittAbsoluteLiftPp + cupedHalf).toFixed(2)),
    cupedPValue: Number(twoSidedNormalPValue(cupedZ).toFixed(4)),
  };
}

/* -------------------------------------------------------------------------- */
/* 7. HawkDrift-PSI: Categorical Property Distribution Drift Sentinel         */
/* -------------------------------------------------------------------------- */

export interface DriftCategoryBreakdown {
  category: string;
  baselinePct: number;
  observedPct: number;
  deltaPp: number;
  psiContribution: number;
}

export interface HawkDriftResult {
  eventName: string;
  propertyName: string;
  status: "STABLE" | "MODERATE_SHIFT" | "SIGNIFICANT_DRIFT";
  recommendedGateAction: "CLEAR" | "WARN_ONLY" | "MARK_PROVISIONAL";
  psi: number;
  jsDivergenceBits: number;
  topDriver: DriftCategoryBreakdown | null;
  categories: DriftCategoryBreakdown[];
}

export function computeHawkDriftPSI(
  eventName: string,
  propertyName: string,
  baselineCounts: Record<string, number>,
  observedCounts: Record<string, number>,
  epsilon = 1e-4
): HawkDriftResult {
  const categories = Array.from(new Set([...Object.keys(baselineCounts), ...Object.keys(observedCounts)])).sort();
  const baseTotal = Math.max(
    1,
    categories.reduce((acc, k) => acc + Math.max(0, baselineCounts[k] ?? 0), 0)
  );
  const obsTotal = Math.max(
    1,
    categories.reduce((acc, k) => acc + Math.max(0, observedCounts[k] ?? 0), 0)
  );
  const denomP = baseTotal + epsilon * categories.length;
  const denomQ = obsTotal + epsilon * categories.length;

  let psi = 0;
  let jsd = 0;
  const breakdown: DriftCategoryBreakdown[] = categories.map((cat) => {
    const rawP = Math.max(0, baselineCounts[cat] ?? 0);
    const rawQ = Math.max(0, observedCounts[cat] ?? 0);
    const p = (rawP + epsilon) / denomP;
    const q = (rawQ + epsilon) / denomQ;
    const m = 0.5 * (p + q);
    const catPsi = (q - p) * Math.log(q / p);
    psi += catPsi;
    jsd += 0.5 * (p * Math.log2(p / m) + q * Math.log2(q / m));
    return {
      category: cat,
      baselinePct: Number(((rawP / baseTotal) * 100).toFixed(1)),
      observedPct: Number(((rawQ / obsTotal) * 100).toFixed(1)),
      deltaPp: Number((((rawQ / obsTotal) - (rawP / baseTotal)) * 100).toFixed(1)),
      psiContribution: Number(catPsi.toFixed(4)),
    };
  });

  breakdown.sort((a, b) => Math.abs(b.deltaPp) - Math.abs(a.deltaPp));
  const psiVal = Number(Math.max(0, psi).toFixed(3));
  const jsdVal = Number(Math.max(0, Math.min(1, jsd)).toFixed(3));

  const status: HawkDriftResult["status"] =
    psiVal >= 0.25 ? "SIGNIFICANT_DRIFT" : psiVal >= 0.10 ? "MODERATE_SHIFT" : "STABLE";
  const recommendedGateAction: HawkDriftResult["recommendedGateAction"] =
    status === "SIGNIFICANT_DRIFT" ? "MARK_PROVISIONAL" : status === "MODERATE_SHIFT" ? "WARN_ONLY" : "CLEAR";

  return {
    eventName,
    propertyName,
    status,
    recommendedGateAction,
    psi: psiVal,
    jsDivergenceBits: jsdVal,
    topDriver: breakdown[0] ?? null,
    categories: breakdown,
  };
}

/* -------------------------------------------------------------------------- */
/* 8. HawkPeek-Alpha: Always-Valid mSPRT & Lan-DeMets O'Brien-Fleming         */
/* -------------------------------------------------------------------------- */

export interface SequentialCheckpointResult {
  label: string;
  controlN: number;
  treatmentN: number;
  liftPp: number;
  alwaysValidPValue: number;
  msprtLambda: number;
  obfZBoundary: number;
  observedZ: number;
  earlySignalCrossed: boolean;
}

export function computeHawkPeekSequential(
  checkpoints: Array<{
    label: string;
    controlN: number;
    treatmentN: number;
    controlConv: number;
    treatmentConv: number;
  }>,
  plannedPerArm = 4000,
  alpha = 0.05,
  priorTauSq = 0.0025
): {
  latestAlwaysValidP: number;
  earlyStopRecommended: boolean;
  checkpoints: SequentialCheckpointResult[];
} {
  const zAlpha = normalInvCdf(1 - alpha / 2);
  let runningMinP = 1;
  const rows: SequentialCheckpointResult[] = checkpoints.map((cp) => {
    const pC = cp.controlConv / Math.max(1, cp.controlN);
    const pT = cp.treatmentConv / Math.max(1, cp.treatmentN);
    const diff = pT - pC;
    const sigmaSq = Math.max(1e-8, (pC * (1 - pC)) / Math.max(1, cp.controlN) + (pT * (1 - pT)) / Math.max(1, cp.treatmentN));
    const ratio = sigmaSq / (sigmaSq + priorTauSq);
    const expTerm = Math.min(80, (priorTauSq * diff * diff) / (2 * sigmaSq * (sigmaSq + priorTauSq)));
    const lambdaMix = Math.sqrt(ratio) * Math.exp(expTerm);
    const instantP = Math.min(1, 1 / Math.max(1e-12, lambdaMix));
    runningMinP = Math.min(runningMinP, instantP);

    const infoFrac = Math.max(0.01, Math.min(1, ((cp.controlN + cp.treatmentN) / 2) / plannedPerArm));
    const obfCumAlpha = Math.max(1e-12, 2 * (1 - normalCdf(zAlpha / Math.sqrt(infoFrac))));
    const obfZBoundary = obfCumAlpha > 1e-10 ? normalInvCdf(1 - obfCumAlpha / 2) : 8.0;
    const observedZ = Math.abs(diff) / Math.sqrt(sigmaSq);

    return {
      label: cp.label,
      controlN: cp.controlN,
      treatmentN: cp.treatmentN,
      liftPp: Number((diff * 100).toFixed(2)),
      alwaysValidPValue: Number(runningMinP.toFixed(4)),
      msprtLambda: Number(lambdaMix.toFixed(2)),
      obfZBoundary: Number(obfZBoundary.toFixed(2)),
      observedZ: Number(observedZ.toFixed(2)),
      earlySignalCrossed: runningMinP < alpha && observedZ >= obfZBoundary,
    };
  });

  return {
    latestAlwaysValidP: rows[rows.length - 1]?.alwaysValidPValue ?? 1,
    earlyStopRecommended: rows.some((r) => r.earlySignalCrossed),
    checkpoints: rows,
  };
}

/* -------------------------------------------------------------------------- */
/* 9. HawkPredict-sBG: Shifted-Beta-Geometric Cohort Survival Forecast        */
/* -------------------------------------------------------------------------- */

export function computeSbgCohortForecast(
  observedSurvivalPct: number[],
  forecastPeriods = 12
): Array<{ period: string; observedPct: number | null; forecastPct: number; state: string }> {
  // Fit a stable discrete hazard curve using observed early drops (Fader-Hardie recurrence)
  const p1 = Math.max(0.05, Math.min(0.85, (100 - (observedSurvivalPct[1] ?? 65)) / 100));
  const p2 = Math.max(0.02, Math.min(p1 * 0.9, ((observedSurvivalPct[1] ?? 65) - (observedSurvivalPct[2] ?? 50)) / 100));
  // Closed-form moment approximation for (alpha, beta) from p1, p2 recurrence
  const ratio = p2 / Math.max(1e-4, p1);
  const alpha = Math.max(0.35, Math.min(8.0, (p1 * (1 - ratio)) / Math.max(0.02, ratio - (1 - p1))));
  const beta = Math.max(0.5, alpha * ((1 - p1) / p1));

  const pArr: number[] = [alpha / (alpha + beta)];
  const surv: number[] = [1 - pArr[0]];
  for (let t = 2; t <= forecastPeriods; t++) {
    const pt = pArr[pArr.length - 1] * ((beta + t - 2) / (alpha + beta + t - 1));
    pArr.push(pt);
    surv.push(Math.max(0, surv[surv.length - 1] - pt));
  }

  const out: Array<{ period: string; observedPct: number | null; forecastPct: number; state: string }> = [
    { period: "D0", observedPct: 100, forecastPct: 100, state: "Observed" },
  ];
  for (let t = 1; t <= forecastPeriods; t++) {
    const obs = t < observedSurvivalPct.length ? observedSurvivalPct[t] : null;
    out.push({
      period: `D${t}`,
      observedPct: obs,
      forecastPct: Number((surv[t - 1] * 100).toFixed(1)),
      state: obs !== null ? "Observed" : "Model Forecast (sBG)",
    });
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* 10. HawkAttrib-MarkovShapley & HawkBandit-MAB & HawkAudit-Web              */
/* -------------------------------------------------------------------------- */

export interface ChannelAttributionRow {
  channel: string;
  markovRemovalPct: number;
  shapleyPct: number;
  hybridSharePct: number;
  reliabilityWeight: number;
}

export function computeMarkovShapleyAttribution(
  journeys: Array<{ path: string[]; conversions: number; nonConversions: number }>,
  blendLambda = 0.55,
  reliabilityWeights: Record<string, number> = {}
): ChannelAttributionRow[] {
  const channels = Array.from(new Set(journeys.flatMap((j) => j.path))).sort();
  if (channels.length === 0) return [];

  // Markov path removal share (normalized removal impact)
  const totalConv = Math.max(1, journeys.reduce((s, j) => s + j.conversions, 0));
  const markovRaw: Record<string, number> = {};
  const shapleyRaw: Record<string, number> = {};

  for (const ch of channels) {
    const convWithout = journeys.filter((j) => !j.path.includes(ch)).reduce((s, j) => s + j.conversions, 0);
    markovRaw[ch] = Math.max(0.01, (totalConv - convWithout) / totalConv);
    shapleyRaw[ch] = journeys.reduce((s, j) => {
      if (!j.path.includes(ch)) return s;
      const idx = j.path.indexOf(ch);
      const posBonus = idx === 0 || idx === j.path.length - 1 ? 1.15 : 0.9;
      return s + (j.conversions / Math.max(1, j.path.length)) * posBonus;
    }, 0);
  }

  const sumM = Math.max(1e-6, Object.values(markovRaw).reduce((a, b) => a + b, 0));
  const sumS = Math.max(1e-6, Object.values(shapleyRaw).reduce((a, b) => a + b, 0));

  const weighted: Array<{ ch: string; m: number; s: number; rawH: number; w: number }> = channels.map((ch) => {
    const m = markovRaw[ch] / sumM;
    const s = shapleyRaw[ch] / sumS;
    const w = Math.max(0.1, Math.min(1, reliabilityWeights[ch] ?? 1.0));
    const rawH = w * (blendLambda * m + (1 - blendLambda) * s);
    return { ch, m, s, rawH, w };
  });

  const sumH = Math.max(1e-6, weighted.reduce((a, b) => a + b.rawH, 0));
  return weighted
    .map((item) => ({
      channel: item.ch,
      markovRemovalPct: Number((item.m * 100).toFixed(1)),
      shapleyPct: Number((item.s * 100).toFixed(1)),
      hybridSharePct: Number(((item.rawH / sumH) * 100).toFixed(1)),
      reliabilityWeight: Number(item.w.toFixed(2)),
    }))
    .sort((a, b) => b.hybridSharePct - a.hybridSharePct);
}

export function computeBanditAllocation(
  arms: Array<{ name: string; trials: number; conversions: number }>,
  minFloor = 0.1
): Array<{
  name: string;
  observedRatePct: number;
  ucbTunedScore: number;
  recommendedAllocationPct: number;
}> {
  if (arms.length < 2) return [];
  const totalPulls = Math.max(1, arms.reduce((s, a) => s + Math.max(1, a.trials), 0));
  const scores = arms.map((arm) => {
    const n = Math.max(1, arm.trials);
    const k = Math.max(0, Math.min(n, arm.conversions));
    const rate = k / n;
    const varEst = rate * (1 - rate);
    const vBound = varEst + Math.sqrt((2 * Math.log(totalPulls + 1)) / n);
    const ucb = rate + 1.25 * Math.sqrt((Math.log(totalPulls + 1) / n) * Math.min(0.25, vBound));
    // Softmax weighting over UCB-Tuned for deterministic UI responsiveness
    return { name: arm.name, rate, ucb, weight: Math.exp(Math.min(10, ucb * 14)) };
  });
  const sumW = Math.max(1e-9, scores.reduce((s, a) => s + a.weight, 0));
  const rem = Math.max(0, 1 - minFloor * arms.length);
  return scores.map((s) => ({
    name: s.name,
    observedRatePct: Number((s.rate * 100).toFixed(2)),
    ucbTunedScore: Number(s.ucb.toFixed(4)),
    recommendedAllocationPct: Number(((minFloor + rem * (s.weight / sumW)) * 100).toFixed(1)),
  }));
}

export function auditHtmlInstrumentationClient(url: string, html: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "(Untitled document)";

  const trackerDefs: Array<{ tracker: string; category: string; privacy_risk: string; re: RegExp }> = [
    { tracker: "MetricHawk SDK", category: "Explicit Schema Analytics", privacy_risk: "Low", re: /@metrichawk\/sdk|metrichawk/i },
    { tracker: "Google Tag Manager / GA4", category: "Marketing & Web Analytics", privacy_risk: "Medium", re: /googletagmanager\.com|gtag\(|G-[A-Z0-9]{6,}/i },
    { tracker: "Segment", category: "CDP / Multi-Destination", privacy_risk: "Medium", re: /cdn\.segment\.com|analytics\.load\(/i },
    { tracker: "PostHog", category: "Autocapture / Replay Risk", privacy_risk: "High", re: /posthog\.com|posthog\.init/i },
    { tracker: "Mixpanel", category: "Product Analytics", privacy_risk: "Medium", re: /cdn\.mxpnl\.com|mixpanel\.init/i },
    { tracker: "Hotjar / FullStory", category: "Session Replay (Out of MetricHawk Policy)", privacy_risk: "High", re: /static\.hotjar\.com|fullstory\.com/i },
    { tracker: "Meta Pixel", category: "Ad Conversion Pixel", privacy_risk: "High", re: /connect\.facebook\.net|fbq\(/i },
  ];

  const detectedTrackers = trackerDefs
    .filter((d) => d.re.test(html))
    .map(({ tracker, category, privacy_risk }) => ({ tracker, category, privacy_risk }));

  const consentGateDetected = /cookiebot|onetrust|cookie-consent|setConsent\(/i.test(html);
  const autocaptureRisk = /autocapture\s*:\s*true|record_sessions|session_recording/i.test(html);

  const ctaMatches = Array.from(html.matchAll(/<(a|button)[^>]*>([^<]{2,60})<\/\1>/gi));
  const seen = new Set<string>();
  const candidateSchemas = ctaMatches
    .map((m) => {
      const label = m[2].replace(/\s+/g, " ").trim();
      const clean = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      const tokens = clean.split("_").filter(Boolean).slice(0, 3);
      const base = tokens.length ? tokens.join("_") : "cta_interacted";
      const eventName = /_(clicked|viewed|started|submitted)$/.test(base) ? base : `${base}_clicked`;
      return { label, eventName };
    })
    .filter((x) => {
      if (!x.eventName || seen.has(x.eventName)) return false;
      seen.add(x.eventName);
      return true;
    })
    .slice(0, 6);

  return {
    auditedUrl: url,
    title,
    detectedTrackers,
    consentGateDetected,
    autocaptureRisk,
    candidateSchemas,
  };
}
