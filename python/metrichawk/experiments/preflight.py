from dataclasses import dataclass


@dataclass(frozen=True)
class Check:
    name: str
    status: str
    detail: str


def aggregate_preflight(checks: list[Check]) -> dict:
    """Fail-closed gate aggregation; callers must supply evidence-backed check results."""
    allowed = {"PASS", "WARNING", "BLOCKED", "NOT_RUN"}
    invalid = [check.name for check in checks if check.status not in allowed]
    if invalid:
        raise ValueError(f"Unsupported preflight status for checks: {', '.join(invalid)}")
    if any(check.status in {"BLOCKED", "NOT_RUN"} for check in checks):
        overall = "BLOCKED"
    elif any(check.status == "WARNING" for check in checks):
        overall = "WARNING"
    else:
        overall = "PASS"
    return {
        "status": overall,
        "checks": [check.__dict__ for check in checks],
        "winner_language_allowed": False if overall != "PASS" else None,
        "interpretation_note": "PASS is not an automatic ship recommendation; human review is required.",
    }
