"""CSV / XLSX export: columns, filters, overwrite, default directory."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest
from openpyxl import load_workbook

from pitchlens_backend.repositories.errors import ConflictError
from pitchlens_backend.services.exporters import BASE_COLUMNS, export_columns
from rpc_support import IMPORT_ID, dispatch


def _csv(app, destination: Path, **params) -> dict:
    params.setdefault("import_id", IMPORT_ID)
    params["destination"] = str(destination)
    return dispatch(app, "export.players_csv", params)


def _read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def test_csv_export(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "players.csv"
    result = _csv(rpc_app, destination, include_attributes=False)
    assert destination.is_file()
    assert result["format"] == "csv"
    assert result["row_count"] == 6
    assert result["size_bytes"] > 0
    assert result["columns"] == list(BASE_COLUMNS)
    rows = _read_csv(destination)
    assert len(rows) == 6
    assert list(rows[0]) == list(BASE_COLUMNS)
    assert rows[0]["name"] == "Aaron Anchor"
    assert rows[0]["nation_name"] == ""  # missing name stays empty in a file
    assert rows[0]["contract_end_date"] == "2027-06-30"
    assert rows[0]["contract_wage_raw"] == "11001"
    assert rows[0]["contract_transfer_value_raw"] == "510010"
    assert "contract_wage_raw" in BASE_COLUMNS


def test_csv_export_includes_attributes(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "players_full.csv"
    result = _csv(rpc_app, destination, include_attributes=True)
    assert result["columns"] == list(export_columns(True))
    assert len(result["columns"]) == len(BASE_COLUMNS) + 52
    rows = _read_csv(destination)
    assert rows[0]["finishing"]
    frost = next(row for row in rows if row["player_uid"] == "1006")
    assert frost["finishing"] == ""


def test_csv_export_honours_filters(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "alpha.csv"
    result = _csv(rpc_app, destination, include_attributes=False, club_name="alpha")
    assert result["row_count"] == 2
    assert {row["club_name"] for row in _read_csv(destination)} == {"Alpha FC"}


def test_csv_export_player_subset(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "subset.csv"
    result = _csv(
        rpc_app, destination, include_attributes=False, player_uids=[1001, 1005]
    )
    assert result["row_count"] == 2
    assert {row["player_uid"] for row in _read_csv(destination)} == {"1001", "1005"}


def test_xlsx_export(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "players.xlsx"
    result = dispatch(
        rpc_app,
        "export.players_xlsx",
        {
            "import_id": IMPORT_ID,
            "destination": str(destination),
            "include_attributes": True,
        },
    )
    assert destination.is_file()
    assert result["format"] == "xlsx"
    assert result["row_count"] == 6
    workbook = load_workbook(destination, read_only=True)
    sheet = workbook["Players"]
    rows = list(sheet.iter_rows(values_only=True))
    assert rows[0] == tuple(export_columns(True))
    assert len(rows) == 7
    workbook.close()


def test_overwrite_requires_flag(rpc_app, tmp_path: Path) -> None:
    destination = tmp_path / "twice.csv"
    _csv(rpc_app, destination, include_attributes=False)
    with pytest.raises(ConflictError):
        _csv(rpc_app, destination, include_attributes=False)
    again = _csv(rpc_app, destination, include_attributes=False, overwrite=True)
    assert again["row_count"] == 6


def test_default_export_directory(rpc_app) -> None:
    result = dispatch(
        rpc_app,
        "export.players_csv",
        {"import_id": IMPORT_ID, "include_attributes": False},
    )
    path = Path(result["path"])
    assert path.is_file()
    assert path.parent == rpc_app.export_dir
    assert path.name.startswith("pitchlens_players_")


def test_filter_and_uids_are_exclusive(rpc_app, tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        dispatch(
            rpc_app,
            "export.players_csv",
            {
                "import_id": IMPORT_ID,
                "destination": str(tmp_path / "x.csv"),
                "club_name": "alpha",
                "player_uids": [1001],
            },
        )
