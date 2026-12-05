"""Completeness and status checks for the external nation-name map.

The map has exactly one home: the CSV bundled with the backend package
(``pitchlens_backend/resources/nation_name_map.csv``).  ``docs/nation_name_map.md``
is documentation and points at that file.  These tests never touch the real save:
import-time status logic is exercised against a tiny stub state.
"""

from __future__ import annotations

import csv
from pathlib import Path
from types import SimpleNamespace

from pitchlens_backend.schemas.enums import FieldStatus
from pitchlens_backend.services import player_view
from pitchlens_backend.services.import_service import ImportService
from pitchlens_backend.services.nation_mapping import HISTORICAL_NOTE
from pitchlens_backend.services.nation_name_resolver import NationNameResolver

REPO_ROOT = Path(__file__).resolve().parents[2]
MAP_PATH = REPO_ROOT / "backend" / "pitchlens_backend" / "resources" / "nation_name_map.csv"
DOCS = REPO_ROOT / "docs"
DOCS_MAP_CSV = DOCS / "nation_name_map.csv"
DOCS_README = DOCS / "nation_name_map.md"

FM_BASE_NOTE = "source: FM Base 2010 UID list"
EVIDENCE_NOTE = "confirmed via club/player evidence"
CONFIRMED_NOTE = "confirmed by user (FM existing nationality)"
CSV_HISTORICAL_NOTE = "no players or clubs; suspected historical/deprecated entry; unconfirmed"

# The 22 historical/deprecated ids with no players in the reference save.
HISTORICAL_IDS = {
    574,
    575,
    577,
    583,
    584,
    100349,
    103277,
    114502,
    145174,
    208996,
    219003,
    788980,
    788987,
    788995,
    788999,
    5626565,
    5630219,
    13116454,
    29118470,
    52024163,
    62003815,
    82082540,
}


def _load_rows() -> list[dict[str, str]]:
    with MAP_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def test_map_has_a_single_home() -> None:
    assert MAP_PATH.exists()
    assert not DOCS_MAP_CSV.exists(), "docs copy must not shadow the bundled resource"
    assert DOCS_README.exists()
    readme = DOCS_README.read_text(encoding="utf-8")
    assert "backend/pitchlens_backend/resources/nation_name_map.csv" in readme


def test_map_shape_and_counts() -> None:
    rows = _load_rows()
    assert len(rows) == 251
    assert rows[0].keys() == {"nation_database_id", "name", "note"}
    ids = [int(row["nation_database_id"]) for row in rows]
    assert len(set(ids)) == 251, "database ids must be unique"

    named = [row for row in rows if row["name"].strip()]
    unnamed = [row for row in rows if not row["name"].strip()]
    assert len(named) == 229
    assert len(unnamed) == 22

    assert sum(1 for row in named if row["note"] == FM_BASE_NOTE) == 208
    assert sum(1 for row in named if row["note"] == EVIDENCE_NOTE) == 19
    assert sum(1 for row in named if row["note"] == CONFIRMED_NOTE) == 2
    assert sum(1 for row in unnamed if row["note"] == CSV_HISTORICAL_NOTE) == 22


def test_historical_ids_stay_blank() -> None:
    by_id = {int(row["nation_database_id"]): row for row in _load_rows()}
    for database_id in HISTORICAL_IDS:
        assert by_id[database_id]["name"] == ""
        assert by_id[database_id]["note"] == CSV_HISTORICAL_NOTE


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


def test_user_confirmed_nationalities() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    assert resolver.resolve(8162661) == "Monaco"
    assert resolver.resolve(13100103) == "Zanzibar"


def test_resolver_exposes_only_named_entries() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    assert len(resolver) == 229
    assert resolver.resolve(765) == "England"
    assert resolver.resolve(214394) == "Gibraltar"
    for database_id in sorted(HISTORICAL_IDS):
        assert resolver.resolve(database_id) is None


def test_quality_rows_mark_verified_unconfirmed_and_not_applicable() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    service = ImportService(lambda: None, nation_names=resolver)
    state = SimpleNamespace(
        nations=[(0, 765), (1, 574), (2, 214394)],
        nations_with_players={0, 2},
    )

    rows = service._nation_name_quality_rows(state)  # noqa: SLF001 - focused unit test
    by_uid = {row["entity_uid"]: row for row in rows}

    assert by_uid["0"]["status"] == FieldStatus.VERIFIED.value
    assert by_uid["0"]["note"] == "source: external_map"
    assert by_uid["2"]["status"] == FieldStatus.VERIFIED.value
    # 574 is historical: no players, no name -> not applicable, not a data gap.
    assert by_uid["1"]["status"] == FieldStatus.NOT_APPLICABLE.value
    assert by_uid["1"]["note"] == HISTORICAL_NOTE
    # The aggregate is judged on applicable nations only -> verified.
    assert by_uid["*"]["status"] == FieldStatus.VERIFIED.value
    assert by_uid["*"]["note"] == (
        "source: external_map; 2/2 active nations named; 1 historical entries N/A"
    )


def test_aggregate_stays_unconfirmed_when_applicable_nation_is_unnamed() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    service = ImportService(lambda: None, nation_names=resolver)
    # Two active nations, one of them unmapped -> still unconfirmed, not verified.
    state = SimpleNamespace(
        nations=[(0, 765), (1, 999_999)],
        nations_with_players={0, 1},
    )

    rows = service._nation_name_quality_rows(state)  # noqa: SLF001 - focused unit test
    by_uid = {row["entity_uid"]: row for row in rows}
    assert by_uid["1"]["status"] == FieldStatus.UNCONFIRMED.value
    assert by_uid["*"]["status"] == FieldStatus.UNCONFIRMED.value
    assert "1/2 active nations named" in by_uid["*"]["note"]


def test_all_229_active_nations_resolve() -> None:
    resolver = NationNameResolver.from_csv(MAP_PATH)
    rows = _load_rows()
    named_ids = {int(row["nation_database_id"]) for row in rows if row["name"].strip()}
    blank_ids = {int(row["nation_database_id"]) for row in rows if not row["name"].strip()}
    assert len(named_ids) == 229
    assert blank_ids == HISTORICAL_IDS
    assert all(resolver.resolve(database_id) is not None for database_id in named_ids)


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
