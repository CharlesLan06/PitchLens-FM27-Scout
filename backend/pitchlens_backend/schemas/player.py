"""Player-facing Pydantic schemas.

These schemas are the boundary between the fmsave adapter and the database.
The adapter produces plain dictionaries; the import service validates them into
these models before writing rows.  No fmsave type is allowed to appear here.

Nullability convention: ``T | None`` is nullable, everything else is non-null.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .common import CodedValueSchema, NationRefSchema
from .enums import FieldStatus, PositionGroup

# ---------------------------------------------------------------------------
# Canonical vocabularies
# ---------------------------------------------------------------------------

POSITION_CODES: tuple[str, ...] = (
    "GK",
    "SW",
    "DL",
    "DC",
    "DR",
    "DM",
    "ML",
    "MC",
    "MR",
    "AML",
    "AMC",
    "AMR",
    "STC",
    "WBL",
    "WBR",
)

POSITION_GROUP_OF: dict[str, PositionGroup] = {
    "GK": PositionGroup.GOALKEEPER,
    "SW": PositionGroup.DEFENDER,
    "DL": PositionGroup.DEFENDER,
    "DC": PositionGroup.DEFENDER,
    "DR": PositionGroup.DEFENDER,
    "WBL": PositionGroup.DEFENDER,
    "WBR": PositionGroup.DEFENDER,
    "DM": PositionGroup.MIDFIELDER,
    "ML": PositionGroup.MIDFIELDER,
    "MC": PositionGroup.MIDFIELDER,
    "MR": PositionGroup.MIDFIELDER,
    "AML": PositionGroup.ATTACKER,
    "AMC": PositionGroup.ATTACKER,
    "AMR": PositionGroup.ATTACKER,
    "STC": PositionGroup.ATTACKER,
}

ATTRIBUTE_GROUPS: dict[str, tuple[str, ...]] = {
    "technical": (
        "crossing",
        "dribbling",
        "finishing",
        "heading",
        "long_shots",
        "marking",
        "off_the_ball",
        "passing",
        "penalty_taking",
        "tackling",
        "first_touch",
        "technique",
        "corners",
        "free_kick_taking",
        "long_throws",
    ),
    "goalkeeping": (
        "handling",
        "aerial_reach",
        "command_of_area",
        "communication",
        "kicking",
        "throwing",
        "one_on_ones",
        "reflexes",
        "eccentricity",
        "rushing_out",
        "punching",
    ),
    "mental": (
        "vision",
        "anticipation",
        "decisions",
        "positioning",
        "flair",
        "teamwork",
        "work_rate",
        "leadership",
        "bravery",
        "aggression",
        "determination",
        "composure",
        "concentration",
    ),
    "physical": (
        "acceleration",
        "strength",
        "stamina",
        "pace",
        "jumping_reach",
        "balance",
        "agility",
        "natural_fitness",
    ),
    "hidden": (
        "dirtiness",
        "consistency",
        "important_matches",
        "injury_proneness",
        "versatility",
    ),
}

ATTRIBUTE_NAMES: tuple[str, ...] = tuple(
    name for group in ATTRIBUTE_GROUPS.values() for name in group
)

#: Attributes copied into snapshot columns for cheap Task 2B filtering.  The
#: canonical value remains ``attributes_json``; these columns are derived.
HOT_ATTRIBUTES: tuple[str, ...] = (
    "pace",
    "passing",
    "finishing",
    "tackling",
    "vision",
    "work_rate",
)

assert len(ATTRIBUTE_NAMES) == 52, "the Gate 1 contract covers exactly 52 attributes"


def _validate_attribute_group(
    group: str, expected: tuple[str, ...], value: dict[str, int | None]
) -> dict[str, int | None]:
    expected_set = set(expected)
    actual_set = set(value)
    if actual_set != expected_set:
        missing = sorted(expected_set - actual_set)
        extra = sorted(actual_set - expected_set)
        raise ValueError(
            f"attributes.{group} must contain exactly the {len(expected)} canonical "
            f"fields (missing={missing}, extra={extra})"
        )
    for name, rating in value.items():
        if rating is not None and not 0 <= rating <= 20:
            raise ValueError(f"attributes.{group}.{name} must be 0..20, got {rating!r}")
    return value


class AttributesSchema(BaseModel):
    """The 52 visible/hidden attributes, grouped as the game presents them.

    All five groups are part of the contract.  The task description names
    technical/mental/physical; goalkeeping and hidden are kept separate because
    the verified 52-field set includes them, and folding them into the other
    groups would misrepresent the data.
    """

    model_config = ConfigDict(extra="forbid")

    technical: dict[str, int | None] = Field(
        description="15 technical attributes; keys are exactly ATTRIBUTE_GROUPS['technical']."
    )
    goalkeeping: dict[str, int | None] = Field(
        description="11 goalkeeping attributes; keys are exactly ATTRIBUTE_GROUPS['goalkeeping']."
    )
    mental: dict[str, int | None] = Field(
        description="13 mental attributes; keys are exactly ATTRIBUTE_GROUPS['mental']."
    )
    physical: dict[str, int | None] = Field(
        description="8 physical attributes; keys are exactly ATTRIBUTE_GROUPS['physical']."
    )
    hidden: dict[str, int | None] = Field(
        description="5 hidden attributes; keys are exactly ATTRIBUTE_GROUPS['hidden']."
    )

    @field_validator("technical")
    @classmethod
    def _technical(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        return _validate_attribute_group("technical", ATTRIBUTE_GROUPS["technical"], value)

    @field_validator("goalkeeping")
    @classmethod
    def _goalkeeping(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        return _validate_attribute_group(
            "goalkeeping", ATTRIBUTE_GROUPS["goalkeeping"], value
        )

    @field_validator("mental")
    @classmethod
    def _mental(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        return _validate_attribute_group("mental", ATTRIBUTE_GROUPS["mental"], value)

    @field_validator("physical")
    @classmethod
    def _physical(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        return _validate_attribute_group("physical", ATTRIBUTE_GROUPS["physical"], value)

    @field_validator("hidden")
    @classmethod
    def _hidden(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        return _validate_attribute_group("hidden", ATTRIBUTE_GROUPS["hidden"], value)

    def flattened(self) -> dict[str, int | None]:
        """Return all 52 attributes keyed by bare name (no group)."""
        result: dict[str, int | None] = {}
        for group in ATTRIBUTE_GROUPS:
            result.update(getattr(self, group))
        return result


def flatten_attribute_mapping(raw: Any) -> dict[str, int | None]:
    """Return the 52 attributes keyed by bare name.

    Storage keeps ``attributes_json`` grouped by technical/goalkeeping/mental/
    physical/hidden.  Older rows and test fixtures may already be flat, so both
    shapes are accepted here: a reader must never silently lose every attribute.
    """
    if not isinstance(raw, dict):
        return {}
    if any(group in raw for group in ATTRIBUTE_GROUPS):
        flat: dict[str, int | None] = {}
        for group, names in ATTRIBUTE_GROUPS.items():
            values = raw.get(group)
            if isinstance(values, dict):
                flat.update({name: values.get(name) for name in names})
        return flat
    return {name: raw.get(name) for name in ATTRIBUTE_NAMES}


def grouped_attribute_mapping(flat: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Wrap a flat attribute mapping in the grouped storage shape."""
    return {
        group: {name: flat.get(name) for name in names}
        for group, names in ATTRIBUTE_GROUPS.items()
    }


class PositionsSchema(BaseModel):
    """Natural/accomplished positions plus the 15 numeric position ratings."""

    model_config = ConfigDict(extra="forbid")

    natural: list[str] = Field(
        default_factory=list,
        description="Natural position codes (upper-case), possibly empty.",
    )
    accomplished: list[str] = Field(
        default_factory=list,
        description="Accomplished position codes (upper-case), possibly empty.",
    )
    primary_position: str | None = Field(
        default=None, description="Highest-priority natural position code, or null."
    )
    group: PositionGroup = Field(
        default=PositionGroup.UNKNOWN,
        description="Coarse group derived from the primary position.",
    )
    ratings: dict[str, int | None] = Field(
        description="Exactly the 15 POSITION_CODES, keyed lower-case, values 0..20 or null."
    )

    @field_validator("natural", "accomplished")
    @classmethod
    def _position_codes(cls, value: list[str]) -> list[str]:
        seen: set[str] = set()
        result: list[str] = []
        for code in value:
            normalized = code.upper()
            if normalized not in POSITION_GROUP_OF:
                raise ValueError(f"unknown position code {code!r}")
            if normalized not in seen:
                seen.add(normalized)
                result.append(normalized)
        return result

    @field_validator("ratings")
    @classmethod
    def _ratings(cls, value: dict[str, int | None]) -> dict[str, int | None]:
        expected = {code.lower() for code in POSITION_CODES}
        actual = set(value)
        if actual != expected:
            raise ValueError(
                "positions.ratings must contain exactly the 15 position codes "
                f"(missing={sorted(expected - actual)}, extra={sorted(actual - expected)})"
            )
        for code, rating in value.items():
            if rating is not None and not 0 <= rating <= 20:
                raise ValueError(f"positions.ratings.{code} must be 0..20, got {rating!r}")
        return value

    @field_validator("primary_position")
    @classmethod
    def _primary_position(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.upper()
        if normalized not in POSITION_GROUP_OF:
            raise ValueError(f"unknown primary position code {value!r}")
        return normalized


class AbilitySchema(BaseModel):
    """Current/potential ability.

    Gate 1 requires CA/PA to remain ``unconfirmed`` until a separate in-game
    sampling task verifies them.  The default here is fail-safe: a producer that
    forgets to set a status does not accidentally claim verification.
    """

    model_config = ConfigDict(extra="forbid")

    current: int | None = Field(
        default=None, ge=0, le=200, description="Current ability (CA), or null."
    )
    potential: int | None = Field(
        default=None, ge=0, le=200, description="Potential ability (PA), or null."
    )
    potential_range_code: int | None = Field(
        default=None,
        ge=0,
        le=255,
        description=(
            "Raw potential-range code. Nullable and not meaningful in FM27; "
            "field_quality marks it not_applicable."
        ),
    )
    status: FieldStatus = Field(
        default=FieldStatus.UNCONFIRMED,
        description="CA/PA verification state; never default to verified.",
    )


class ContractSchema(BaseModel):
    """Contract and transfer-value details.  Every financial field may be null.

    FM27 leaves wage/start unconfirmed and stores no value for many players;
    null means unknown, never zero.  Monetary integers are exported in the
    save's stored unit (not converted or presented as game currency).
    """

    model_config = ConfigDict(extra="forbid")

    wage: int | None = Field(
        default=None,
        ge=0,
        description="Weekly wage in save-stored units (unconverted), or null.",
    )
    value: int | None = Field(
        default=None,
        ge=0,
        description="Transfer value in save-stored units (unconverted), or null.",
    )
    value_state: Literal["ok", "unset", "placeholder", "zero"] | None = Field(
        default=None,
        description=(
            "How fmsave read the transfer value: ok (a real value), placeholder "
            "(the 300,000,000 sentinel meaning not for sale), zero (stored 0), or "
            "unset (not valued yet). Null for legacy rows without the state."
        ),
    )
    start: date | None = Field(default=None, description="Contract start date, or null.")
    expiry: date | None = Field(
        default=None, description="Contract end/expiry date, or null when unsupported."
    )
    squad_status: CodedValueSchema | None = Field(
        default=None, description="Squad status coded value, or null."
    )
    kind: CodedValueSchema | None = Field(
        default=None, description="Contract kind coded value, or null."
    )
    on_loan: bool | None = Field(
        default=None, description="Whether the contract is a loan, or null when unknown."
    )


class PlayerDataQualitySchema(BaseModel):
    """Compact per-player quality summary derived from the field registry.

    The authoritative per-field states live in the ``field_quality`` table; this
    object is a denormalized convenience for consumers that need a quick badge.
    """

    model_config = ConfigDict(extra="forbid")

    source_game: str = Field(min_length=1, description="Game family, for example FM27.")
    source_build: str | None = Field(
        default=None, description="Exact build string, or null when absent."
    )
    known_build: bool = Field(
        description="True only when fmsave has a complete layout for this build."
    )
    identity_status: FieldStatus = Field(
        description="Worst status among identity fields (uid/name/age/nation)."
    )
    attributes_status: FieldStatus = Field(
        description="Worst status among the 52 attribute fields."
    )
    ability_status: FieldStatus = Field(
        description="Status of CA/PA; unconfirmed until the sampling task completes."
    )
    contract_status: FieldStatus = Field(
        description="Worst status among contract fields, or not_applicable if no contract."
    )
    positions_status: FieldStatus = Field(
        description="Status of the position ratings."
    )
    notes: list[str] = Field(
        default_factory=list, description="Human-readable caveats for this player."
    )


class PlayerSchema(BaseModel):
    """Normalized player record produced by the adapter for one save import.

    ``unique_id`` is the cross-save matching key and is nullable because some
    records do not carry one.  ``club_uid``/``club_name`` are both nullable for
    free agents.  ``contract`` is null when the player has neither a contract nor
    a transfer value.
    """

    model_config = ConfigDict(extra="forbid")

    player_uid: int = Field(ge=0, description="fmsave per-save player uid (non-null).")
    unique_id: int | None = Field(
        default=None, ge=0, description="Cross-save unique id, or null."
    )
    name: str | None = Field(
        default=None,
        max_length=255,
        description="Display name; null for empty-shell records without a name.",
    )
    age: int | None = Field(
        default=None, ge=0, le=120, description="Age in years, or null when unknown."
    )
    nation: NationRefSchema | None = Field(
        default=None, description="Nation reference, or null when the save has none."
    )
    club_uid: int | None = Field(
        default=None, ge=0, description="Current club uid, or null for free agents."
    )
    club_name: str | None = Field(
        default=None, max_length=255, description="Current club display name, or null."
    )
    positions: PositionsSchema = Field(description="Position data (non-null).")
    attributes: AttributesSchema = Field(description="All 52 attributes (non-null).")
    ability: AbilitySchema = Field(description="CA/PA block (non-null).")
    contract: ContractSchema | None = Field(
        default=None, description="Contract block, or null when none is stored."
    )
    data_quality: PlayerDataQualitySchema = Field(
        description="Per-player quality summary (non-null)."
    )

    def hot_attribute_values(self) -> dict[str, int | None]:
        """Return the materialized hot attributes for snapshot columns."""
        flat = self.attributes.flattened()
        return {name: flat[name] for name in HOT_ATTRIBUTES}


def empty_attributes() -> dict[str, dict[str, int | None]]:
    """Build an all-null attribute payload with every canonical key present."""
    return {group: {name: None for name in names} for group, names in ATTRIBUTE_GROUPS.items()}


def empty_ratings() -> dict[str, int | None]:
    """Build an all-null position-rating payload with every code present."""
    return {code.lower(): None for code in POSITION_CODES}


def as_json_dict(model: BaseModel) -> dict[str, Any]:
    """Serialize a nested Pydantic model to JSON-compatible Python values."""
    return model.model_dump(mode="json")
