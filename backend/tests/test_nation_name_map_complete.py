"""Completeness and status checks for the external nation-name map.

These tests use the real `docs/nation_name_map.csv` (227/251 filled) but never
the real save: the import-time status logic is exercised with a tiny stub state.
"""

from __future__ import annotations

import csv
from pathlib import Path
from types import SimpleNamespace

from pitchlens_backend.schemas.enums import FieldStatus
from pitchlens_backend.services import player_view
from pitchlens_backend.services.import_service import ImportService
from pitchlens_backend.services.nation_name_resolver import NationNameResolver

DOCS = Path(__file__).resolve().parents[2] / "docs"
MAP_PATH = DOCS / "nation_name_map.csv"

FM_BASE_NOTE = "source: FM Base 2010 UID list"
EVIDENCE_NOTE = "confirmed via club/player evidence"
HISTORICAL_NOTE = "no players or clubs; suspected historical/deprecated entry; unconfirmed"
UNKNOWN_8162661 = "1 player Edoardo Cavaliere (Reggiana); source unverified"
UNKNOWN_13100103 = "1 player Charles Tariku; club name suggests Horn of Africa; source unverified"


def _load_rows() -> list[dict[str, str]]:
    with MAP_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def test_map_shape_and_counts() -> None:
    rows = _load_rows()
    assert len(rows) == 251
    assert rows[0].keys() == {"nation_database_id", "name", "note"}
    ids = [int(row["nation_database_id"]) for row in rows]
    assert len(set(ids)) == 251, "database ids must be unique"

    named = [row for row in rows if row["name"].strip()]
    unnamed = [row for row in rows if not row["name"].strip()]
    assert len(named) == 227
    assert len(unnamed) == 24

    assert sum(1 for row in named if row["note"] == FM_BASE_NOTE) == 208
    assert sum(1 for row in named if row["note"] == EVIDENCE_NOTE) == 19
    assert sum(1 for row in unnamed if row["note"] == HISTORICAL_NOTE) == 22
    assert sum(1 for row in unnamed if row["note"] == UNKNOWN_8162661) == 1
    assert sum(1 for row in unnamed if row["note"] == UNKNOWN_13100103) == 1


def test_confirmed_names_are_present() -> None:
    by_id = {int(row["nation_database_id"]): row for row in _load_rows()}
    for database_id, name in [
        (367, "Cuba"),
        (765, "England"),
        (771, "Germany"),
        (802, "Serbia"),
        (1435, "Australia"),
        (62002127, "Montenegro"),
        (214394, "Gibraltar"),
        (217945, "Kosovo"),
        (917510, "Réunion"),
        (82082526, "Saint Barthélemy"),
    ]:
        assert by_id[database_id]["name"] == name
        assert by_id[database_id]["note"] in (FM_BASE_NOTE, EVIDENCE_NOTE)


def test_resolver_exposes_only_named_entries() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    assert len(resolver) == 227
    assert resolver.resolve(765) == "England"
    assert resolver.resolve(214394) == "Gibraltar"
    for database_id in (574, 8162661, 13100103):
        assert resolver.resolve(database_id) is None


def test_quality_rows_mark_verified_and_unconfirmed() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    service = ImportService(lambda: None, nation_names=resolver)
    state = SimpleNamespace(nations=[(0, 765), (1, 574), (2, 214394)])

    rows = service._nation_name_quality_rows(state)  # noqa: SLF001 - focused unit test
    by_uid = {row["entity_uid"]: row for row in rows}

    assert by_uid["0"]["status"] == FieldStatus.VERIFIED.value
    assert by_uid["0"]["note"] == "source: external_map"
    assert by_uid["2"]["status"] == FieldStatus.VERIFIED.value
    assert by_uid["1"]["status"] == FieldStatus.UNCONFIRMED.value
    assert by_uid["1"]["note"] == "source: external_map, missing in map"
    assert by_uid["*"]["status"] == FieldStatus.UNCONFIRMED.value
    assert by_uid["*"]["note"] == "source: external_map (2/3 resolved)"


def test_placeholder_label_fallback() -> None:
    unmapped = player_view.nation_view(238, None)
    assert unmapped["name"] is None
    assert unmapped["label"] == "#238"
    assert unmapped["status"] == FieldStatus.MISSING.value

    mapped = player_view.nation_view(765, "England", FieldStatus.VERIFIED)
    assert mapped["label"] == "England"
    assert mapped["status"] == FieldStatus.VERIFIED.value

    blank = player_view.nation_view(765, "   ", FieldStatus.VERIFIED)
    assert blank["label"] == "#765"
    assert blank["status"] == FieldStatus.MISSING.value
