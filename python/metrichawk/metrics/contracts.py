from pydantic import BaseModel, ConfigDict, Field, field_validator


class MetricContractDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=3, max_length=160)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:_[a-z0-9]+)*$", max_length=120)
    purpose: str = Field(min_length=10)
    owner: str = Field(min_length=2, max_length=255)
    unit: str = Field(min_length=1, max_length=80)
    formula_description: str = Field(min_length=10)
    numerator: str = Field(min_length=3)
    denominator: str = Field(min_length=3)
    eligible_population: str = Field(min_length=5)
    time_window: str = Field(min_length=2, max_length=120)
    timezone: str = "UTC"
    maturity_policy: str = Field(min_length=5)
    known_limitations: str = Field(min_length=5)

    @field_validator("timezone")
    @classmethod
    def timezone_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("timezone is required")
        return value
