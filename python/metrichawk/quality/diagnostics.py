from collections import Counter
from collections.abc import Iterable

VALID_EVENT_STATES = {"accepted", "rejected", "duplicate", "late", "unknown", "missing_property"}


def component_diagnostics(statuses: Iterable[str]) -> dict[str, int | str]:
    """Return separate component counts; intentionally never calculates a composite health score."""
    counts = Counter(statuses)
    return {status: int(counts.get(status, 0)) for status in sorted(VALID_EVENT_STATES)} | {
        "interpretation": "component_counts_only"
    }
