"""Governance helpers: SEC-010 CSV formula-injection neutralization and scoped export builder."""

from __future__ import annotations

import csv
import io
import re
from collections.abc import Iterable
from typing import Any

_FORMULA_PREFIX_RE = re.compile(r"^[=+\-@\t\r]")


def sanitize_csv_cell(value: Any) -> str:
    """Neutralize spreadsheet formula injection vectors (`=`, `+`, `-`, `@`, tab, CR)."""
    if value is None:
        return ""
    text = str(value)
    if _FORMULA_PREFIX_RE.match(text):
        return f"'{text}"
    return text


def build_scoped_csv(
    *,
    headers: list[str],
    rows: Iterable[Iterable[Any]],
    metadata: dict[str, str],
) -> str:
    """Render an export CSV with embedded scope metadata comments and SEC-010 cell sanitization."""
    buf = io.StringIO()
    for key, val in metadata.items():
        buf.write(f"# {sanitize_csv_cell(key)}: {sanitize_csv_cell(val)}\n")

    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow([sanitize_csv_cell(h) for h in headers])
    for row in rows:
        writer.writerow([sanitize_csv_cell(cell) for cell in row])
    return buf.getvalue()
