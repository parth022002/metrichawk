"""Deterministic HMAC-SHA256 demo/internal experiment assignment.

Assignment is immutable once persisted and strictly separate from exposure.
"""

from __future__ import annotations

import hashlib
import hmac
from collections.abc import Iterable


def assign_variant_hmac(
    *,
    experiment_id: str,
    subject_key: str,
    allocation: dict[str, int | float],
    salt: str,
) -> str:
    """Deterministically map (experiment_id, subject_key) to a variant bucket [0..9999].

    `allocation` must sum to 100 (e.g., {"control": 50, "treatment": 50}).
    """
    if not salt or len(salt) < 8:
        raise ValueError("Server assignment salt must be at least 8 characters")
    if not allocation:
        raise ValueError("Allocation map cannot be empty")

    total = sum(float(v) for v in allocation.values())
    if abs(total - 100.0) > 1e-6:
        raise ValueError(f"Variant allocation must sum to 100%, got {total}")

    msg = f"{experiment_id}:{subject_key}".encode()
    digest = hmac.new(salt.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    bucket = int(digest[:8], 16) % 10_000  # 0 .. 9999

    cumulative = 0.0
    ordered_items: list[tuple[str, float]] = [(str(k), float(v)) for k, v in allocation.items()]
    for idx, (variant, pct) in enumerate(ordered_items):
        if pct < 0:
            raise ValueError(f"Negative allocation for variant '{variant}'")
        cumulative += pct * 100.0  # out of 10_000 basis points
        if bucket < cumulative or idx == len(ordered_items) - 1:
            return variant

    return ordered_items[-1][0]


def detect_exposure_anomalies(
    assignments: Iterable[tuple[str, str]],
    exposures: Iterable[tuple[str, str]],
) -> dict:
    """Compare immutable assignment records against separate exposure records.

    Detects:
    - unexposed_assigned_count (dilution)
    - un_assigned_exposed_count (exposure without valid assignment)
    - dual_exposed_subjects (cross-variant contamination)
    - mismatched_exposure_subjects (exposed to different variant than assigned)
    """
    assigned_map: dict[str, str] = {}
    for subject_key, variant in assignments:
        assigned_map[subject_key] = variant

    exposed_variants_by_subject: dict[str, set[str]] = {}
    for subject_key, variant in exposures:
        exposed_variants_by_subject.setdefault(subject_key, set()).add(variant)

    dual_exposed: list[str] = []
    mismatched: list[str] = []
    unassigned_exposed: list[str] = []

    for subject_key, variants in exposed_variants_by_subject.items():
        if len(variants) > 1:
            dual_exposed.append(subject_key)
        if subject_key not in assigned_map:
            unassigned_exposed.append(subject_key)
        elif any(v != assigned_map[subject_key] for v in variants):
            mismatched.append(subject_key)

    valid_exposed_subjects = {
        s
        for s, vs in exposed_variants_by_subject.items()
        if len(vs) == 1 and s in assigned_map and next(iter(vs)) == assigned_map[s]
    }
    total_assigned = len(assigned_map)
    contamination_rate = (len(dual_exposed) + len(mismatched)) / total_assigned if total_assigned > 0 else 0.0

    return {
        "total_assigned": total_assigned,
        "total_exposed_subjects": len(exposed_variants_by_subject),
        "valid_exposed_subjects": len(valid_exposed_subjects),
        "dual_exposed_count": len(dual_exposed),
        "mismatched_exposure_count": len(mismatched),
        "unassigned_exposed_count": len(unassigned_exposed),
        "contamination_rate_pct": round(contamination_rate * 100, 3),
        "quarantined_subjects": sorted(set(dual_exposed) | set(mismatched)),
    }
