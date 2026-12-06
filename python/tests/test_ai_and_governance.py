from metrichawk.ai.explainer import EvidenceExplainer, reconcile_explanation_claims
from metrichawk.governance.exports import build_scoped_csv, sanitize_csv_cell

RESULT_OBJ = {
    "result_id": "res_001",
    "analysis_run_id": "run_001",
    "metric_version": 3,
    "filters_hash": "flt_abc",
    "result": {
        "preflight_status": "PASS",
        "conclusion": "Valid",
        "control_rate_pct": 30.0,
        "treatment_rate_pct": 34.21,
        "itt_absolute_lift_pp": 4.21,
        "itt_ci_low_pp": 2.12,
        "itt_ci_high_pp": 6.3,
        "itt_p_value": 0.0001,
    },
}


def test_hawkverify_ai_accepts_reconciled_numbers():
    draft = (
        "Control rate was 30.0% and treatment rate was 34.21%, an ITT lift of 4.21 pp "
        "(95% CI [2.12, 6.30], p=0.0001)."
    )
    out = reconcile_explanation_claims(
        draft_text=draft,
        result_object=RESULT_OBJ,
        preflight_status="PASS",
        conclusion="Valid",
    )
    assert out["overall_verified"] is True


def test_hawkverify_ai_blocks_hallucinated_numbers_and_unsafe_winner_claims():
    hallucinated = "Treatment jumped to 49.9% and is a statistically significant winner!"
    out = reconcile_explanation_claims(
        draft_text=hallucinated,
        result_object=RESULT_OBJ,
        preflight_status="BLOCKED",
        conclusion="Blocked",
    )
    assert out["overall_verified"] is False
    claim = out["claims"][0]
    assert "49.9" in claim["unmatched_numbers"]
    assert "statistically significant winner" in claim["prohibited_phrases"]


def test_deterministic_brief_generator_produces_verified_output():
    explainer = EvidenceExplainer()
    brief = explainer.generate_deterministic_brief(
        result_object=RESULT_OBJ,
        question="What happened to 7-day activation?",
    )
    assert brief["verification"]["overall_verified"] is True
    assert "run_001" in brief["disclosure"]


def test_sec010_csv_formula_injection_neutralized():
    assert sanitize_csv_cell("=cmd|'/C calc'!A0") == "'=cmd|'/C calc'!A0"
    assert sanitize_csv_cell("+1+1") == "'+1+1"
    assert sanitize_csv_cell("@SUM(A1:A2)") == "'@SUM(A1:A2)"
    csv_out = build_scoped_csv(
        headers=["Event", "Note"],
        rows=[["signup_completed", "=HYPERLINK(\"http://evil\")"]],
        metadata={"environment": "development"},
    )
    assert "'=HYPERLINK" in csv_out
