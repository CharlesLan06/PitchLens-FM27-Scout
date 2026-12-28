"""Adapter tests: fmsave objects must be normalized into the schema contract."""

from __future__ import annotations

import pytest

from pitchlens_backend.parser.errors import SectionDecodeError
from pitchlens_backend.parser.fmsave_adapter import FmSaveAdapter
from pitchlens_backend.schemas.enums import EntityType, FieldStatus
from pitchlens_backend.schemas.player import ATTRIBUTE_NAMES, POSITION_CODES, PlayerSchema


def test_synthetic_save_normalizes_players_clubs_and_nations(synthetic_save):
    with FmSaveAdapter.open(synthetic_save) as adapter:
        assert adapter.version.known_build is True
        assert adapter.version.build == "26.3.2+2329565"
        nations = list(adapter.iter_nations())
        clubs = list(adapter.iter_clubs())
        players = [PlayerSchema.model_validate(row) for row in adapter.iter_players()]

    assert len(nations) == 251
    assert len(clubs) == 3
    assert len(players) == 4
    assert {player.player_uid for player in players} == {900001, 900002, 900003, 900004}
    for player in players:
        attribute_count = sum(
            len(group) for group in player.attributes.model_dump().values()
        )
        assert attribute_count == len(ATTRIBUTE_NAMES)
        assert len(player.positions.ratings) == len(POSITION_CODES)
        assert player.data_quality.known_build is True
        assert player.ability.status is FieldStatus.UNCONFIRMED

    pim = next(player for player in players if player.player_uid == 900002)
    # The engine sentinel -8 for potential_range_code is normalized to null.
    assert pim.ability.potential_range_code is None
    assert pim.ability.potential is None


def test_field_evidence_marks_potential_range_code_not_applicable(synthetic_save):
    with FmSaveAdapter.open(synthetic_save) as adapter:
        list(adapter.iter_nations())
        list(adapter.iter_clubs())
        list(adapter.iter_players())
        evidence = {
            (item.entity, item.field_name): item
            for item in adapter.aggregate_field_evidence()
        }
        sections = adapter.section_evidence()

    assert len(evidence) == 52 + 18 + 13 + 3
    range_code = evidence[(EntityType.PLAYER, "ability.potential_range_code")]
    assert range_code.status is FieldStatus.NOT_APPLICABLE
    assert range_code.present == 0
    assert range_code.total == 4
    assert evidence[(EntityType.PLAYER, "ability.current")].status is FieldStatus.UNCONFIRMED
    assert evidence[(EntityType.PLAYER, "ability.potential")].status is FieldStatus.UNCONFIRMED
    assert evidence[(EntityType.PLAYER, "attributes.crossing")].status is FieldStatus.VERIFIED
    assert evidence[(EntityType.PLAYER, "contract.wage")].status is FieldStatus.UNCONFIRMED
    club_uid = evidence[(EntityType.CLUB, "uid")]
    assert club_uid.present == 3
    assert club_uid.status is not FieldStatus.MISSING
    assert all(section.status is FieldStatus.MISSING for section in sections)


def test_metadata_only_save_records_section_error(metadata_only_save):
    with FmSaveAdapter.open(metadata_only_save) as adapter:
        with pytest.raises(SectionDecodeError) as excinfo:
            list(adapter.iter_players())
        assert excinfo.value.section == "players"
        assert "players" in adapter.section_errors
        assert "no 'game_db' section" in adapter.section_errors["players"]


def test_unknown_build_warning_is_retained(real_save):
    with FmSaveAdapter.open(real_save) as adapter:
        # Opening is metadata-only; the warning is emitted by the reader itself.
        assert adapter.version.known_build is False
        assert adapter.version.is_experimental is True


def test_adapter_preserves_transfer_value_state_and_coded_contract_values(synthetic_save):
    with FmSaveAdapter.open(synthetic_save) as adapter:
        list(adapter.iter_nations())
        list(adapter.iter_clubs())
        players = {row["player_uid"]: row for row in adapter.iter_players()}

    real = players[900001]["contract"]
    assert real["value"] == 4_500_000
    assert real["value_state"] == "ok"

    placeholder = players[900003]["contract"]
    assert placeholder["value"] is None
    assert placeholder["value_state"] == "placeholder"
    assert placeholder["squad_status"] == {"label": "impact_sub", "raw": 5}
    assert placeholder["kind"] == {"label": "unknown", "raw": 2}

    zero = players[900004]["contract"]
    assert zero["value"] is None
    assert zero["value_state"] == "zero"

    unset = players[900002]["contract"]
    assert unset["value_state"] == "unset"
