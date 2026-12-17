"""Unit tests for the explicit manual-verification override list."""

from __future__ import annotations

import pytest

from pitchlens_backend.parser.fmsave_adapter import FieldEvidence
from pitchlens_backend.schemas.enums import EntityType, FieldStatus
from pitchlens_backend.services.field_validation import (
    MANUAL_VERIFICATIONS,
    REFERENCE,
    V120_REFERENCE,
    apply_manual_verifications,
    apply_source_verifications,
    manual_note,
)

GAME = "FM27"
BUILD = "27.1.1+2511875"


def _evidence(
    field_name: str,
    *,
    status: FieldStatus = FieldStatus.UNCONFIRMED,
    entity: EntityType = EntityType.PLAYER,
    note: str | None = "adapter",
) -> FieldEvidence:
    return FieldEvidence(
        entity=entity,
        field_name=field_name,
        status=status,
        present=42347,
        total=42347,
        note=note,
    )


def test_registered_build_upgrades_ca_and_pa() -> None:
    evidence = [
        _evidence("ability.current"),
        _evidence("ability.potential"),
        _evidence("attributes.finishing"),
    ]
    upgraded = apply_manual_verifications(evidence, game=GAME, build=BUILD)
    by_field = {item.field_name: item for item in upgraded}
    assert by_field["ability.current"].status is FieldStatus.VERIFIED
    assert by_field["ability.potential"].status is FieldStatus.VERIFIED
    assert by_field["attributes.finishing"].status is FieldStatus.UNCONFIRMED
    assert "adapter" in by_field["ability.current"].note
    assert "docs/ca_pa_validation.md" in by_field["ability.current"].note


def test_v120_manual_sample_upgrades_only_the_matching_fields() -> None:
    evidence = [
        _evidence("contract.wage"),
        _evidence("contract.start"),
        _evidence("club_name"),
        _evidence("unique_id"),
        _evidence("age"),
    ]
    upgraded = apply_manual_verifications(evidence, game=GAME, build=BUILD)
    by_field = {item.field_name: item for item in upgraded}

    for field_name in ("contract.wage", "contract.start", "club_name", "unique_id", "age"):
        assert by_field[field_name].status is FieldStatus.VERIFIED
        assert "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed" in by_field[field_name].note
        assert V120_REFERENCE in by_field[field_name].note

    # Age matched 15/17 exactly; the two +1 differences were reviewed and
    # accepted by the user as the time gap between the two saves.  Keep that
    # rationale in the promoted note so the evidence is not overstated.
    assert "15/17" in by_field["age"].note
    assert "时间差" in by_field["age"].note
    assert "用户确认" in by_field["age"].note


def test_other_build_is_untouched() -> None:
    evidence = [
        _evidence("ability.current"),
        _evidence("contract.wage"),
        _evidence("contract.start"),
        _evidence("club_name"),
        _evidence("unique_id"),
        _evidence("age"),
    ]
    result = apply_manual_verifications(evidence, game=GAME, build="27.2.0+999999")
    assert all(item.status is FieldStatus.UNCONFIRMED for item in result)
    assert all(item.note == "adapter" for item in result)


def test_other_game_is_untouched() -> None:
    evidence = [_evidence("ability.potential")]
    result = apply_manual_verifications(evidence, game="FM26", build=BUILD)
    assert result[0].status is FieldStatus.UNCONFIRMED


@pytest.mark.parametrize("status", [FieldStatus.MISSING, FieldStatus.NOT_APPLICABLE])
def test_non_unconfirmed_statuses_are_not_upgraded(status: FieldStatus) -> None:
    evidence = [_evidence("ability.current", status=status)]
    result = apply_manual_verifications(evidence, game=GAME, build=BUILD)
    assert result[0].status is status


def test_non_player_entities_are_not_upgraded() -> None:
    evidence = [
        _evidence("ability.current", entity=EntityType.NATION),
        _evidence("ability.potential", entity=EntityType.CLUB),
    ]
    result = apply_manual_verifications(evidence, game=GAME, build=BUILD)
    assert all(item.status is FieldStatus.UNCONFIRMED for item in result)


def test_manual_note_points_at_validation_document() -> None:
    note = manual_note("ability.current", game=GAME, build=BUILD)
    assert note is not None
    assert "docs/ca_pa_validation.md" in note
    assert manual_note("ability.current", game=GAME, build="0") is None
    for field_name in ("contract.wage", "contract.start", "club_name", "unique_id"):
        field_note = manual_note(field_name, game=GAME, build=BUILD)
        assert field_note is not None
        assert V120_REFERENCE in field_note
        assert manual_note(field_name, game=GAME, build="0") is None
    age_note = manual_note("age", game=GAME, build=BUILD)
    assert age_note is not None
    assert "时间差" in age_note
    assert manual_note("age", game=GAME, build="0") is None


def test_override_list_is_scoped_to_the_validated_build() -> None:
    assert {item.field_name for item in MANUAL_VERIFICATIONS} == {
        "ability.current",
        "ability.potential",
        "contract.wage",
        "contract.start",
        "club_name",
        "unique_id",
        "age",
    }
    assert {item.game for item in MANUAL_VERIFICATIONS} == {"FM27"}
    assert {item.build for item in MANUAL_VERIFICATIONS} == {"27.1.1+2511875"}
    assert REFERENCE == "docs/ca_pa_validation.md"
    assert V120_REFERENCE == "docs/v1.2.0_manual_validation.md"


def test_source_promotion_is_scoped_to_probed_build() -> None:
    evidence = [
        _evidence("contract.value"),
        _evidence("contract.wage"),
        _evidence("contract.start"),
    ]
    result = apply_source_verifications(evidence, game=GAME, build=BUILD)
    by_field = {item.field_name: item for item in result}
    assert by_field["contract.value"].status is FieldStatus.VERIFIED
    assert "Player.transfer_value" in by_field["contract.value"].note
    assert by_field["contract.wage"].status is FieldStatus.UNCONFIRMED
    assert by_field["contract.start"].status is FieldStatus.UNCONFIRMED


@pytest.mark.parametrize(
    ("game", "build"), [("FM27", "27.2.0+999999"), ("FM26", BUILD)]
)
def test_source_promotion_does_not_leak_to_other_builds(game: str, build: str) -> None:
    result = apply_source_verifications(
        [_evidence("contract.value")], game=game, build=build
    )
    assert result[0].status is FieldStatus.UNCONFIRMED
    assert result[0].note == "adapter"


def test_source_promotion_never_turns_missing_into_verified() -> None:
    result = apply_source_verifications(
        [_evidence("contract.value", status=FieldStatus.MISSING)],
        game=GAME,
        build=BUILD,
    )
    assert result[0].status is FieldStatus.MISSING
