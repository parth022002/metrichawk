import pytest
from pydantic import ValidationError

from metrichawk.metrics.contracts import MetricContractDraft

VALID = {
    "name": "Activation Rate",
    "slug": "activation_rate",
    "purpose": "Measure eligible users completing the approved activation action.",
    "owner": "product-analytics",
    "unit": "percentage",
    "formula_description": "Activated eligible users divided by eligible new users.",
    "numerator": "Distinct eligible users with activation event in the window.",
    "denominator": "Distinct eligible new users in the signup cohort.",
    "eligible_population": "New signups meeting the approved inclusion criteria.",
    "time_window": "7 days from signup",
    "timezone": "UTC",
    "maturity_policy": "Wait for the full 7-day window and late-event policy.",
    "known_limitations": "Definition must be validated against the host user value journey.",
}


def test_contract_draft_requires_explicit_definition_fields():
    contract = MetricContractDraft.model_validate(VALID)
    assert contract.slug == "activation_rate"


def test_contract_rejects_unstructured_extra_fields():
    with pytest.raises(ValidationError):
        MetricContractDraft.model_validate({**VALID, "client_approved": True})
