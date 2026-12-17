"""CSV / XLSX writers for player exports."""

from __future__ import annotations

import csv
import json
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
    # Added with the verification ledger so sources can be traced in exports.
    "unique_id",
    "contract_start_date",
    "ca_verification_source",
    "pa_verification_source",
    "age_verification_source",
    "club_name_verification_source",
    "unique_id_verification_source",
    "contract_start_verification_source",
    "contract_wage_verification_source",
    "contract_value_verification_source",
    "field_verification_sources",
)

#: export column -> canonical field key in the verification ledger.
FIELD_SOURCE_COLUMNS: tuple[tuple[str, str], ...] = (
    ("ca_verification_source", "player.ability.current"),
    ("pa_verification_source", "player.ability.potential"),
    ("age_verification_source", "player.age"),
    ("club_name_verification_source", "player.club_name"),
    ("unique_id_verification_source", "player.unique_id"),
    ("contract_start_verification_source", "player.contract.start"),
    ("contract_wage_verification_source", "player.contract.wage"),
    ("contract_value_verification_source", "player.contract.value"),
)


def _contract_field(contract: dict[str, Any], key: str) -> Any:
    return contract.get(key)


def attach_verification_sources(
    row: dict[str, Any], provenance: dict[str, dict[str, Any]] | None
) -> dict[str, Any]:
    """Attach verification provenance columns to one export row.

    Sources are only emitted for fields whose value is actually present and
    whose ledger state is ``verified``.  Unverified fields never get a source.
    """
    row = dict(row)
    if not provenance:
        for column, _key in FIELD_SOURCE_COLUMNS:
            row[column] = None
        row["field_verification_sources"] = None
        return row
    contract = row.get("contract_json") or {}
    attributes = flatten_attribute_mapping(row.get("attributes_json"))

    def is_present(field_key: str) -> bool:
        if field_key == "player.ability.current":
            return row.get("ca") is not None
        if field_key == "player.ability.potential":
            return row.get("pa") is not None
        if field_key == "player.age":
            return row.get("age") is not None
        if field_key == "player.club_name":
            return bool(row.get("club_name"))
        if field_key == "player.unique_id":
            return row.get("unique_id") is not None
        if field_key == "player.positions":
            return row.get("primary_position") is not None
        if field_key == "player.name":
            return bool(row.get("name"))
        if field_key.startswith("player.contract."):
            return _contract_field(contract, field_key.rsplit(".", 1)[-1]) is not None
        if field_key.startswith("player.attributes."):
            return attributes.get(field_key.rsplit(".", 1)[-1]) is not None
        return False

    sources: dict[str, str] = {}
    for field_key, info in provenance.items():
        if info.get("verification_state") != "verified":
            continue
        source = info.get("verification_source")
        if not source:
            continue
        if is_present(field_key):
            sources[field_key] = str(source)
    for column, field_key in FIELD_SOURCE_COLUMNS:
        row[column] = sources.get(field_key)
    row["field_verification_sources"] = (
        json.dumps(sources, ensure_ascii=False, sort_keys=True) if sources else None
    )
    return row


def export_columns(include_attributes: bool) -> list[str]:
    columns = list(BASE_COLUMNS)
    if include_attributes:
        columns.extend(ATTRIBUTE_NAMES)
    return columns


def _expand(row: dict[str, Any], include_attributes: bool) -> list[Any]:
    contract = row.get("contract_json") or {}
    derived = {
        "contract_start_date": contract.get("start"),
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
    "FIELD_SOURCE_COLUMNS",
    "attach_verification_sources",
    "export_columns",
    "write_csv",
    "write_players",
    "write_xlsx",
]
