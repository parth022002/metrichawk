import pytest

from metrichawk.experiments.preflight import Check, aggregate_preflight
from metrichawk.quality.diagnostics import component_diagnostics


def test_quality_diagnostics_remain_component_based():
    result = component_diagnostics(["accepted", "accepted", "duplicate", "rejected"])
    assert result["accepted"] == 2
    assert result["duplicate"] == 1
    assert result["rejected"] == 1
    assert "quality_score" not in result


def test_preflight_fails_closed_when_check_not_run():
    result = aggregate_preflight([Check("srm", "NOT_RUN", "Not implemented")])
    assert result["status"] == "BLOCKED"


def test_preflight_warning_does_not_claim_winner():
    result = aggregate_preflight([Check("data_quality", "WARNING", "Late data")])
    assert result["status"] == "WARNING"
    assert result["winner_language_allowed"] is False


def test_invalid_preflight_status_rejected():
    with pytest.raises(ValueError):
        aggregate_preflight([Check("srm", "WINNER", "invalid" )])
