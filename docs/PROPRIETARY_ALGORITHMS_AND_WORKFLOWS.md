# MetricHawk — Proprietary Algorithms & Advanced Workflows

MetricHawk differentiates from broad analytics suites (Amplitude, Mixpanel, PostHog) not by mimicking generic charts, but by making **measurement provenance, statistical integrity, and decision accountability** deterministic and inspectable.

Below are **10 custom, proprietary MetricHawk algorithms and intelligence workflows** designed specifically for this codebase, respecting every PDRD & Security boundary (zero opaque composite scores, zero false zero-filling, strict assignment/exposure separation, zero private scraping/SSRF, and zero AI numeric fabrication).

---

## 1. `HawkTrace` — Structural Schema-Drift & Downstream Blast-Radius Propagation Algorithm

### Problem Solved
In traditional analytics tools, when an engineer renames a property, narrows a type, or forgets a required field in an SDK release, charts silently break or drop counts—and PMs only discover the bug weeks later after making a flawed decision.

### Proprietary Mechanism
Instead of a vague "data health score," `HawkTrace` maintains a deterministic **Dependency Directed Acyclic Graph (DAG)**:
$$\mathcal{G} = (V_{\text{event}} \cup V_{\text{schema}} \cup V_{\text{metric}} \cup V_{\text{funnel}} \cup V_{\text{exp}}, \; E)$$
Whenever a schema change or runtime ingestion fault $f$ is observed on `(event_name, event_version)`:
1. **Structural Diff Classification:** Compares observed JSON shape against the pinned `Approved` contract version $v_k$ and classifies deltas into deterministic compatibility classes:
   - `NON_BREAKING_ADDITION` (optional property observed → `UNEXPECTED`, severity `Low`)
   - `REQUIRED_PROPERTY_OMISSION` (missing required field → `MISSING_PROPERTY`, severity `High`)
   - `TYPE_NARROWING_OR_CONFLICT` (e.g., `number` observed as `string` → `INVALID`, severity `High`)
   - `PII_POLICY_VIOLATION` (forbidden key or regex match → `QUARANTINED`, severity `Critical`)
   - `LATE_GRACE_BREACH` ($t_{\text{received}} - t_{\text{occurred}} > W_{\text{grace}}$ → `PROVISIONAL`, severity `Medium`)
2. **DAG Topological Blast-Radius Traversal:** Performs a breadth-first traversal from the faulted `(event_name, event_version)` node through every `MetricContract` (numerator, denominator, or eligibility filter), `FunnelStep`, `CohortRule`, and `ExperimentPlan` (primary metric or guardrail).
3. **Automatic State Downgrade:** Each impacted downstream node receives an explicit, inspectable **Propagated Integrity Status**:
   - Fault in Primary Metric numerator/denominator → Experiment Preflight transitions to `BLOCKED`, Product Health KPI badge becomes `Invalid` (with exact blocker link).
   - Fault in `late_arrival > grace` → Dependent KPIs and Experiments transition to `PROVISIONAL` with maturation ETA.
   - Fault in optional segment breakdown only → KPI remains `Valid with warnings`.

### Advanced Workflow in UI
- **Interactive Blast-Radius Lineage Drawer** in Event Quality Centre & Metric Registry showing exact upstream fault → affected metric contracts → impacted experiments.

---

## 2. `HawkGate-ITT` — Exposure-Gated Dilution & Contamination Correction Engine

### Problem Solved
Most experiment tools either conflate assignment with exposure or analyze only exposed users (introducing selection bias) vs only Intention-to-Treat (diluting true treatment effects when 35% of assigned users never reach the feature).

### Proprietary Mechanism
Because MetricHawk stores `experiment_assignments` and `experiment_exposures` as strictly separate immutable tables, `HawkGate-ITT` computes a three-part causal diagnostic tuple alongside standard ITT:

1. **Pre-Exposure Dilution Rate ($d_k$) per arm $k \in \{C, T\}$:**
   $$d_k = 1 - \frac{|E_k|}{|A_k|}$$
   where $A_k$ is assigned units and $E_k$ is validly exposed units.
2. **Cross-Variant Contamination Rate ($\kappa$):**
   $$\kappa = \frac{|E_C \cap E_T|}{|A_C \cup A_T|}$$
   If $\kappa > \kappa_{\max}$ (e.g. $0.005$) or $|d_T - d_C|$ triggers asymmetric exposure chi-square ($p < 0.01$), Preflight **fails closed** (`BLOCKED`).
3. **Complier Average Causal Effect (CACE / Bloom Wald Estimator) & Variance Inflation Factor (VIF):**
   - Primary confirmatory metric remains **Intention-to-Treat (ITT)**: $\hat{\Delta}_{\text{ITT}} = \bar{Y}_T - \bar{Y}_C$.
   - Diagnostic **CACE** among compliers (when one-sided non-compliance holds and contamination $\kappa \approx 0$):
     $$\hat{\Delta}_{\text{CACE}} = \frac{\bar{Y}_T - \bar{Y}_C}{r_T - r_C}$$
     where $r_T = |E_T|/|A_T|$ and $r_C$ is control-crossover rate (0 in standard placebo-isolated flows), with Delta-method standard error.
   - **Effective Power Re-estimation (Dilution-Adjusted MDE):** Under dilution $r = |E_T|/|A_T|$, the attenuated observable ITT effect is $\text{MDE}_{\text{ITT}} = r \cdot \text{MDE}_{\text{treated}}$, inflating required sample size by $\text{VIF} = \frac{1}{r^2}$!

### Advanced Workflow in UI
- **Sample-Size & Dilution Power Planner** in Experiment Plan Wizard: shows both naive sample size and **Dilution-Adjusted Sample Size ($N \times 1/r^2$)** before launch.
- **ITT vs CACE Diagnostic Panel** on Experiment Results: prevents premature "ship" or false "no effect" conclusions when exposure rates lag behind assignments.

---

## 3. `HawkGuard-SRM++` — Stratified Temporal SRM & Covariate Balance Integrity Guard

### Problem Solved
A single aggregate chi-squared Sample Ratio Mismatch (SRM) test over an entire 14-day experiment misses **canceling drift** (e.g., Week 1 skewed 60/40 toward Control due to a bug, Week 2 fixed or skewed 40/60 toward Treatment → overall 50/50 passes naive SRM while the dataset is corrupted!).

### Proprietary Mechanism
`HawkGuard-SRM++` runs a 3-layer preflight integrity suite:
1. **Stratified Time-Bucketed SRM Decomposition:** Partitions assignments into daily/hourly strata $s = 1 \dots S$, computes per-stratum Pearson $\chi^2_s$ against expected allocation $(p_C, p_T)$:
   $$\chi^2_s = \sum_{k} \frac{(O_{s,k} - E_{s,k})^2}{E_{s,k}}, \quad p_s = P(\chi^2_{K-1} \ge \chi^2_s)$$
   Applies **Bonferroni-Holm step-down correction** across strata $p_{(1)} \le \dots \le p_{(S)}$. Flags `TEMPORAL_SRM_SPIKE` on the exact date/SDK release where allocation broke even if the cumulative sum looks 50/50.
2. **Pre-Assignment Covariate Balance Check (SMD):** Computes Standardized Mean Difference across pre-assignment categorical/numeric traits (`platform`, `plan_tier`, `account_age_bucket`). Any $|\text{SMD}| > 0.10$ triggers `COVARIATE_IMBALANCE` warning/block.
3. **Novelty / Primacy Stability Ratio (Diagnostic Only):** Compares early-exposure conversion slope (days 1–3) vs steady-state slope (days 4+) to warn against novelty bias—strictly isolated from peeking at final p-values before fixed horizon completes.

---

## 4. `HawkMature-Horizon` — Right-Censoring & Late-Event Cohort Maturation Engine

### Problem Solved
Naive cohort tables divide active Day-7 users by *all* signed-up users, including users who signed up only 2 days ago—making the newest cohort appear to crash to 0% retention.

### Proprietary Mechanism
For every cohort cell $(c, h)$ where cohort $c$ entered at $[t_c, t_c + \Delta)$ and horizon is $h$ (e.g., Day 7), given late-event grace window $G$ (default `24h`) and current server UTC time $T_{\text{now}}$:
1. **Strict Maturation Predicate:**
   $$\text{MaturationEnd}(c, h) = (t_c + \Delta) + h + G$$
   - If $T_{\text{now}} \ge \text{MaturationEnd}(c, h)$ → **`MATURE`** (eligible for headline KPIs).
   - If $(t_c + \Delta) + h \le T_{\text{now}} < \text{MaturationEnd}(c, h)$ → **`PROVISIONAL`** (observation elapsed, late-event grace window still open).
   - If $T_{\text{now}} < (t_c + \Delta) + h$ → **`INCOMPLETE / RIGHT-CENSORED`** (never plotted as `0%`; visually hatched and excluded from mature denominators).
2. **Dual Retention Modes:** Computes **Exact-Day ($D_h$)** and **Rolling ($D_{1..h}$)** strictly in separate matrices with explicit eligible denominators.

---

## 5. `HawkVerify-AI` — Deterministic Evidence Reconciliation & Claim Graph Compiler

### Problem Solved
LLMs routinely hallucinate numbers, invert denominators, round up to declare a "winner," or imply causation from observational funnels.

### Proprietary Mechanism
`HawkVerify-AI` operates as a **two-stage deterministic compiler** around any LLM explanation or draft decision brief:
1. **Grounded Input Envelope:** Backend constructs an immutable `EvidenceEnvelope` containing `analysis_run_id`, `metric_contract_id`, `metric_version`, `filters_hash`, `quality_state`, `preflight_status`, `numerator`, `denominator`, `effect`, `ci_95`, `p_value`, and `caveats[]`. Zero raw events or user prompts reach the model.
2. **Numeric & Semantic Assertion Scanner:**
   - Extracts all numeric tokens (`12.4%`, `1,204`, `+2.8 pp`, `p = 0.031`, `[0.4%, 5.2%]`) from the generated draft.
   - Reconciles every token against the exact & rounded values in `EvidenceEnvelope` within declared display precision ($\pm 0.05$ for 1-decimal percentages). Unmatched numbers trigger `HALLUCINATED_NUMBER_BLOCKED`.
   - Scans for **Prohibited Causal / Winner Language** (`"statistically significant winner"`, `"ship immediately"`, `"caused"`, `"proven lift"`) whenever `preflight_status !== "PASS"` or `conclusion ∈ {"inconclusive", "underpowered", "invalid"}`.
   - Emits a structured **Claim Graph** where every surviving statement carries a clickable provenance badge `[run_id · v3 · Valid]` and requires explicit human check-off before saving to a `DecisionRecord`.

---

## 6. `HawkVariance-CUPED` — Safety-Gated Pre-Exposure Variance Reduction Engine

### Problem Solved
Standard CUPED implementations cut variance (`30–50%`) when pre-experiment data is predictive, **but** naive tools adjust outcomes even when pre-assignment covariates failed balance (`|SMD| > 0.10`) or drifted structurally—masking randomization bugs behind artificially narrow confidence intervals.

### Proprietary Mechanism
`HawkVariance-CUPED` (`metrichawk.experiments.statistics.run_hawkvariance_cuped`) couples pooled regression variance reduction directly to `HawkGuard` integrity checks:
1. **Optimal Pooled Coefficient:** Computes $\theta^* = \frac{\widehat{\text{Cov}}(Y_{\text{post}}, X_{\text{pre}})}{\widehat{\text{Var}}(X_{\text{pre}})}$ over immutable pre-assignment covariates and transforms outcomes $\tilde{Y}_i = Y_i - \theta^* (X_i - \bar{X}_{\text{pooled}})$.
2. **Fail-Closed Safety Gates:** Automatically suppresses CUPED (`status = "SUPPRESSED_COVARIATE_IMBALANCE"` or `"NO_VARIANCE_SIGNAL"`) and falls back to unadjusted Welch ITT whenever $|\text{SMD}| > 0.10$, Pearson $|\rho_{XY}| < 0.05$, or arm size $< 10$.
3. **Effective Sample Multiplier:** Reports exact variance reduction $\text{VR} = 1 - \frac{\text{Var}(\tilde{Y})}{\text{Var}(Y)}$ and speed gain $1 / (1 - \text{VR})$ via `POST /api/v1/experiments/cuped`.

---

## 7. `HawkDrift-PSI` — Schema-Normalized Enum & Bucket Distribution Drift Sentinel

### Problem Solved
Even when 100% of telemetry payloads pass JSON Schema validation (`VALID`), upstream client/server changes frequently skew property distributions (e.g., `model_tier` or `duration_bucket` shifting abruptly after a deployment).

### Proprietary Mechanism
`HawkDrift-PSI` (`metrichawk.quality.hawkdrift.compute_hawkdrift_psi`) profiles categorical and discrete-bucket properties while preserving zero-PII isolation (`FORBIDDEN_PROPERTY_NAMES` enforcement):
1. **Laplace-Smoothed Divergence:** Normalizes baseline $P$ and current $Q$ distributions with floor $\epsilon = 10^{-4}$ and computes Population Stability Index ($\text{PSI} = \sum_b (q_b - p_b)\ln(q_b/p_b)$) alongside symmetric Jensen-Shannon Divergence in bits ($\text{JSD}(P \parallel Q) \in [0, 1]$).
2. **Deterministic Gate Propagation:** Classifies shifts into `STABLE` ($\text{PSI} < 0.10$), `MODERATE_SHIFT` ($0.10 \le \text{PSI} < 0.25$), and `SIGNIFICANT_DRIFT` ($\text{PSI} \ge 0.25$, emitting `MARK_PROVISIONAL` to `HawkTrace` lineage) via `POST /api/v1/instrumentation/property-drift`.

---

## 8. `HawkPeek-Alpha` — Always-Valid mSPRT & Lan-DeMets O'Brien-Fleming Sequential Monitor

### Proprietary Mechanism
`HawkPeek-Alpha` (`run_hawkpeek_sequential`) combines Johari et al.’s **Mixture Sequential Probability Ratio Test (mSPRT)** supermartingale ratio $\Lambda_t^{\text{mix}}$ and always-valid p-value $p_t^{\text{av}} = \min_{s \le t} 1/\Lambda_s^{\text{mix}}$ with a **Lan-DeMets O'Brien-Fleming alpha-spending boundary** (`POST /api/v1/experiments/sequential`), preventing continuous peeking from inflating Type-I error while alerting early on catastrophic harm or extreme efficacy.

---

## 9. `HawkPredict-ML` — Shifted-Beta-Geometric (sBG) LTV Forecaster & L2 Propensity Scorer

### Proprietary Mechanism
`fit_sbg_cohort_forecast` fits the **Fader-Hardie Shifted-Beta-Geometric** MLE retention survival curve strictly isolated from observed cohort cells (`model_forecast_only=True`), paired with `fit_logistic_propensity` (L2-regularized L-BFGS-B logistic scoring with exact ROC-AUC, Brier score, and standardized log-odds over non-PII numeric/enum features) via `/api/v1/analytics/sbg-forecast` and `/api/v1/analytics/propensity-score`.

---

## 10. `HawkAttrib-MarkovShapley`, `HawkBandit-MAB` & `HawkAudit-Web`

- **`HawkAttrib-MarkovShapley`** (`compute_markov_shapley_attribution` / `POST /api/v1/experiments/marketing-attribution`): Blends **Absorbing Markov Chain Removal Effect** $(I-Q)^{-1}R$ with **Exact Cooperative Shapley Coalition Values** weighted by `HawkTrace` channel telemetry reliability $w_c \in (0, 1]$.
- **`HawkBandit-MAB`** (`compute_bandit_allocation` / `POST /api/v1/experiments/bandit-allocation`): Fuses Beta-Bernoulli Thompson Sampling + UCB1-Tuned while locking a deterministic `10%` causal baseline floor.
- **`HawkAudit-Web`** (`fetch_and_audit_public_url` / `POST /api/v1/instrumentation/audit-site`): SSRF-guarded, `robots.txt`-compliant public site instrumentation scraper detecting third-party trackers, autocapture risks, and consent gates while synthesizing typed MetricHawk `EventSchemaDraft` contracts.
