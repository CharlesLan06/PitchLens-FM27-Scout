"""The schema is the product data contract; these tests pin its invariants."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from pitchlens_backend.schemas.enums import FieldStatus, ImportStatus
from pitchlens_backend.schemas.field_quality import FieldQualitySchema
from pitchlens_backend.schemas.player import (
    ATTRIBUTE_GROUPS,
    ATTRIBUTE_NAMES,
    HOT_ATTRIBUTES,
    POSITION_CODES,
    AbilitySchema,
    AttributesSchema,
)


def test_attribute_contract_is_52_unique_fields():
    assert len(ATTRIBUTE_GROUPS["technical"]) == 15
    assert len(ATTRIBUTE_GROUPS["goalkeeping"]) == 11
    assert len(ATTRIBUTE_GROUPS["mental"]) == 13
    assert len(ATTRIBUTE_GROUPS["physical"]) == 8
    assert len(ATTRIBUTE_GROUPS["hidden"]) == 5
    assert len(ATTRIBUTE_NAMES) == 52
    assert len(set(ATTRIBUTE_NAMES)) == 52
    assert set(HOT_ATTRIBUTES) <= set(ATTRIBUTE_NAMES)


def test_position_contract_is_15_codes():
    assert len(POSITION_CODES) == 15
    assert {"GK", "DL", "DC", "DR", "STC"} <= set(POSITION_CODES)


def test_field_quality_enum_includes_not_applicable():
    assert {status.value for status in FieldStatus} == {
        "verified",
        "unconfirmed",
        "missing",
        "not_applicable",
    }
    assert {status.value for status in ImportStatus} == {"running", "ready", "failed"}


def test_field_quality_row_accepts_not_applicable():
    row = FieldQualitySchema(
        save_import_id="00000000-0000-0000-0000-000000000000",
        entity_type="player",
        entity_uid="*",
        field_name="ability.potential_range_code",
        status=FieldStatus.NOT_APPLICABLE,
        note="FM27 does not publish it",
    )
    assert row.status is FieldStatus.NOT_APPLICABLE


def _grouped_values(value: int | None = 10) -> dict[str, dict[str, int | None]]:
    return {
        group: {name: value for name in names}
        for group, names in ATTRIBUTE_GROUPS.items()
    }


def test_attributes_require_all_keys():
    values = _grouped_values()
    parsed = AttributesSchema.model_validate(values)
    assert parsed.model_dump() == values
    with pytest.raises(ValidationError):
        AttributesSchema.model_validate({**values, "not_a_real_attribute": 1})
    missing = {group: dict(names) for group, names in values.items()}
    missing["technical"].pop(ATTRIBUTE_NAMES[0])
    with pytest.raises(ValidationError):
        AttributesSchema.model_validate(missing)


def test_attribute_values_are_0_to_20_or_null():
    values = _grouped_values()
    values["technical"][ATTRIBUTE_NAMES[0]] = None
    assert AttributesSchema.model_validate(values)
    values["technical"][ATTRIBUTE_NAMES[0]] = 21
    with pytest.raises(ValidationError):
        AttributesSchema.model_validate(values)


def test_ability_defaults_to_unconfirmed():
    ability = AbilitySchema()
    assert ability.current is None
    assert ability.potential is None
    assert ability.status is FieldStatus.UNCONFIRMED


def test_ability_rejects_out_of_range_values():
    with pytest.raises(ValidationError):
        AbilitySchema(current=201)
    with pytest.raises(ValidationError):
        AbilitySchema(potential=-1)
