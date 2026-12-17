"""Canonical field registry for the fmsave adapter.

The registry does three jobs:

* it declares every field the import contract stores;
* it maps each canonical field to one or more fmsave paths so quality status can
  come from fmsave's public ``field_status`` registry rather than from guesses;
* it records fields that are *not applicable* to a build (rather than missing).
"""

from __future__ import annotations

from dataclasses import dataclass

import fmsave

from ..schemas.enums import EntityType, FieldStatus
from ..schemas.player import ATTRIBUTE_NAMES, POSITION_CODES

#: Identifier of this canonical field-mapping registry.  It is part of every
#: field signature so a mapping change invalidates inherited verification.
FIELD_MAPPING_ID = "pitchlens.field_mapping.v1"

#: Fields that the format does not publish a meaningful value for.
#: Status is ``not_applicable`` when the field has no observed values.
NOT_APPLICABLE_FIELDS: dict[str, str] = {
    "ability.potential_range_code": (
        "FM27 does not publish a meaningful potential range code; the field is not "
        "applicable rather than missing."
    ),
}

POSITION_PATHS: tuple[str, ...] = tuple(
    f"positions.{code.lower()}" for code in POSITION_CODES
)


@dataclass(frozen=True)
class FieldSpec:
    """One canonical field and the fmsave paths that back it."""

    entity: EntityType
    field: str
    model: type | None
    paths: tuple[str, ...] = ()
    forced_status: FieldStatus | None = None

    @property
    def full_name(self) -> str:
        return f"{self.entity.value}.{self.field}"

    def registry_status(self) -> FieldStatus:
        """Return the best-supported status from fmsave's public registry."""
        if self.forced_status is not None:
            return self.forced_status
        if self.model is None or not self.paths:
            return FieldStatus.MISSING
        statuses: list[str] = []
        for path in self.paths:
            try:
                statuses.append(fmsave.field_status(self.model, path))
            except KeyError:
                # An unregistered path is unconfirmed, never verified.
                return FieldStatus.UNCONFIRMED
        if any(status != "verified" for status in statuses):
            return FieldStatus.UNCONFIRMED
        return FieldStatus.VERIFIED


def _player(field: str, *paths: str) -> FieldSpec:
    return FieldSpec(EntityType.PLAYER, field, fmsave.Player, paths or (field,))


def _attribute(name: str) -> FieldSpec:
    return FieldSpec(
        EntityType.PLAYER,
        f"attributes.{name}",
        fmsave.Attributes,
        (name,),
    )


PLAYER_FIELD_SPECS: tuple[FieldSpec, ...] = (
    _player("uid"),
    _player("unique_id"),
    _player("name"),
    _player("age"),
    _player("nation_id"),
    _player("club_uid"),
    _player("club_name"),
    FieldSpec(
        EntityType.PLAYER,
        "positions",
        fmsave.Player,
        ("natural_positions", "accomplished_positions", *POSITION_PATHS),
    ),
    *(_attribute(name) for name in ATTRIBUTE_NAMES),
    _player("ability.current"),
    _player("ability.potential"),
    _player("ability.potential_range_code"),
    _player("contract.wage"),
    _player("contract.value"),
    _player("contract.start"),
    _player("contract.end"),
    _player("contract.squad_status"),
    _player("contract.kind"),
    _player("contract.on_loan"),
)

CLUB_FIELD_SPECS: tuple[FieldSpec, ...] = tuple(
    FieldSpec(EntityType.CLUB, field, fmsave.Club, (field,))
    for field in (
        "uid",
        "unique_id",
        "name",
        "short_name",
        "nation_id",
        "fa_nation_id",
        "city_id",
        "reputation",
        "last_league_position",
        "parent_club_uid",
        "parent_club_name",
        "teams",
        "gender",
    )
)

NATION_FIELD_SPECS: tuple[FieldSpec, ...] = (
    FieldSpec(EntityType.NATION, "nation_id", fmsave.Nation, ("nation_id",)),
    FieldSpec(EntityType.NATION, "database_id", fmsave.Nation, ("database_id",)),
    # The save has no nation-name table; this is genuinely missing, not n/a.
    FieldSpec(EntityType.NATION, "name", None),
)

ALL_FIELD_SPECS: tuple[FieldSpec, ...] = (
    *PLAYER_FIELD_SPECS,
    *CLUB_FIELD_SPECS,
    *NATION_FIELD_SPECS,
)

SPEC_BY_KEY: dict[tuple[EntityType, str], FieldSpec] = {
    (spec.entity, spec.field): spec for spec in ALL_FIELD_SPECS
}

#: Quality fields that must exist in the Gate 1 quality report.
GATE1_ATTRIBUTE_FIELDS: tuple[str, ...] = tuple(
    f"attributes.{name}" for name in ATTRIBUTE_NAMES
)
