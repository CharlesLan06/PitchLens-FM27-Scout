"""CSV / XLSX writers for player exports."""

from __future__ import annotations

import csv
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

from ..schemas.player import ATTRIBUTE_NAMES, flatten_attribute_mapping

BASE_COLUMNS = (
    "player_uid",
    "name",
    "age",
    "nation_id",
    "nation_name",
    "club_uid",
    "club_name",
    "primary_position",
    "position_group",
    "ca",
    "pa",
    "quality_status",
    "contract_end_date",
    # Financial fields stay in the save's stored unit.  Column names say
    # "_raw" so a CSV/XLSX consumer cannot mistake them for game currency.
    "contract_wage_raw",
    "contract_transfer_value_raw",
)


def export_columns(include_attributes: bool) -> list[str]:
    columns = list(BASE_COLUMNS)
    if include_attributes:
        columns.extend(ATTRIBUTE_NAMES)
    return columns


def _expand(row: dict[str, Any], include_attributes: bool) -> list[Any]:
    contract = row.get("contract_json") or {}
    derived = {
        "contract_end_date": contract.get("expiry"),
        "contract_wage_raw": contract.get("wage"),
        "contract_transfer_value_raw": contract.get("value"),
    }
    values: list[Any] = [
        derived.get(name) if derived.get(name) is not None else row.get(name)
        for name in BASE_COLUMNS
    ]
    if include_attributes:
        attributes = flatten_attribute_mapping(row.get("attributes_json"))
        values.extend(attributes.get(name) for name in ATTRIBUTE_NAMES)
    return values


def write_csv(
    path: Path,
    rows: Iterable[dict[str, Any]],
    *,
    include_attributes: bool = True,
) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    columns = export_columns(include_attributes)
    count = 0
    # utf-8-sig keeps accented player names readable when opened in Excel.
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(columns)
        for row in rows:
            writer.writerow(_expand(row, include_attributes))
            count += 1
    return count


def write_xlsx(
    path: Path,
    rows: Iterable[dict[str, Any]],
    *,
    include_attributes: bool = True,
) -> int:
    from openpyxl import Workbook

    path.parent.mkdir(parents=True, exist_ok=True)
    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet("Players")
    sheet.append(export_columns(include_attributes))
    count = 0
    for row in rows:
        sheet.append(_expand(row, include_attributes))
        count += 1
    workbook.save(path)
    return count


def write_players(
    path: Path,
    rows: Iterator[dict[str, Any]],
    *,
    format: str,
    include_attributes: bool = True,
) -> int:
    if format == "csv":
        return write_csv(path, rows, include_attributes=include_attributes)
    if format == "xlsx":
        return write_xlsx(path, rows, include_attributes=include_attributes)
    raise ValueError(f"unsupported export format: {format!r}")


__all__ = [
    "BASE_COLUMNS",
    "export_columns",
    "write_csv",
    "write_players",
    "write_xlsx",
]
