"""Wire-level request and response models for the PitchLens RPC backend.

The RPC envelope lives in :mod:`pitchlens_backend.rpc.protocol`; this module only
describes the ``params`` and ``data`` payloads.  Every model forbids unknown
keys so a frontend typo fails loudly instead of being silently ignored.

Design rules encoded here
-------------------------
* Field-level quality is always exposed as a three/four-state value
  (``verified`` / ``unconfirmed`` / ``missing`` / ``not_applicable``); a caller
  must never have to infer it from a null.
* ``player.search`` returns table-shaped rows only.  The full attribute block is
  reserved for ``player.get`` and ``player.compare``.
* Nation labels are always non-empty: a missing ``nation.name`` falls back to an
  explicit ``#<id>`` placeholder (or ``Unknown`` when there is no id at all).
* CA/PA are exposed with ``unconfirmed`` status regardless of the snapshot's
  overall quality badge.
"""

from __future__ import annotations

import math
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .enums import EntityType, FieldStatus, PositionGroup
from .player import ATTRIBUTE_NAMES, POSITION_CODES

SORT_FIELDS = (
    "name",
    "age",
    "ca",
    "pa",
    "club_name",
    "primary_position",
    "player_uid",
)
MAX_PAGE_SIZE = 200

# Shared by the RPC transport and request validation: the wording is shown to
# the user verbatim and must never leak a traceback or silently drop characters.
PATH_DECODE_ERROR = "存档路径包含无法识别的字符，请将存档复制到英文路径后重试"


class RpcErrorCode(str):
    """Stable error codes used by the RPC failure envelope.

    Declared as plain constants (a ``StrEnum`` would leak enum instances into
    JSON) so call sites can compare with ``==`` without importing the enum.
    """

    INVALID_REQUEST = "invalid_request"
    INVALID_PARAMS = "invalid_params"
    METHOD_NOT_FOUND = "method_not_found"
    NOT_FOUND = "not_found"
    CONFLICT = "conflict"
    CANCELLED = "cancelled"
    UNSUPPORTED_VERSION = "unsupported_version"
    IMPORT_FAILED = "import_failed"
    EXPORT_FAILED = "export_failed"
    DATABASE_ERROR = "database_error"
    INTERNAL_ERROR = "internal_error"


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class FieldValue(StrictModel):
    """One value plus its evidence status.

    ``value`` is intentionally permissive: attributes are integers, positions
    include code lists and contract fields include dates/strings.  The evidence
    status, not the value type, is what the UI must trust.
    """

    value: Any = None
    status: FieldStatus
    note: str | None = None
    # How a sentinel transfer value was read from the save (contract.value only).
    # ``placeholder`` means not for sale, ``zero`` stored 0, ``unset`` not yet valued.
    value_state: str | None = None
    # Provenance behind ``verified`` (absent for unverified fields / legacy
    # rows that predate the verification ledger).  Does not add a fifth state.
    verification_source: str | None = None
    verification_label: str | None = None
    evidence_ref: str | None = None
    inherited_from_build: str | None = None


class NationView(StrictModel):
    """Nation reference used by search rows and player details."""

    nation_id: int | None = None
    name: str | None = None
    label: str = Field(min_length=1)
    status: FieldStatus
    note: str | None = None


class ClubView(StrictModel):
    club_uid: int | None = None
    name: str | None = None


class PositionView(StrictModel):
    primary: str | None = None
    group: PositionGroup | None = None


class AbilityRef(StrictModel):
    ca: int | None = None
    pa: int | None = None
    status: FieldStatus = FieldStatus.UNCONFIRMED


# ---------------------------------------------------------------------------
# save.*
# ---------------------------------------------------------------------------


class SaveListParams(StrictModel):
    limit: int = Field(default=50, ge=1, le=500)


class SaveSummaryParams(StrictModel):
    import_id: str | None = Field(default=None, max_length=64)


class SaveDeleteParams(StrictModel):
    import_id: str = Field(min_length=1, max_length=64)


class SaveQualityFieldsParams(StrictModel):
    """Read individual registry-scope field-quality rows for one import.

    ``quality_field_registry`` in ``save.summary`` only contains counts.  This
    narrow read complements it with the field names and evidence notes that the
    import page shows when a quality status card is expanded.
    """

    import_id: str = Field(min_length=1, max_length=64)
    status: FieldStatus
    limit: int = Field(default=10, ge=1, le=50)
    offset: int = Field(default=0, ge=0)


class QualityFieldRow(StrictModel):
    entity_type: EntityType
    field_name: str
    status: FieldStatus
    note: str | None = None
    verification_source: str | None = None
    verification_label: str | None = None
    evidence_ref: str | None = None
    inherited_from_build: str | None = None
    field_signature: str | None = None


class SaveQualityFieldsResult(StrictModel):
    import_id: str
    scope: Literal["registry"] = "registry"
    status: FieldStatus
    total: int = Field(ge=0)
    limit: int = Field(ge=1)
    offset: int = Field(ge=0)
    items: list[QualityFieldRow] = Field(default_factory=list)


class SaveImportParams(StrictModel):
    path: str = Field(min_length=1, max_length=4096)
    nation_map: str | None = Field(default=None, max_length=4096)

    @field_validator("path", "nation_map", mode="before")
    @classmethod
    def _decode_path_bytes(cls, value: object) -> object:
        """Accept UTF-8 bytes (older clients) but never lossy-decode.

        ``sys.stdin`` in a frozen Windows build can hand back bytes or a string
        with lone surrogates when the locale is cp936; both are rejected here
        with an actionable Chinese message instead of Pydantic's English one.
        """
        if isinstance(value, bytes):
            try:
                return value.decode("utf-8")
            except UnicodeDecodeError as exc:
                raise ValueError(PATH_DECODE_ERROR) from exc
        if isinstance(value, str):
            try:
                value.encode("utf-8")
            except UnicodeEncodeError as exc:
                raise ValueError(PATH_DECODE_ERROR) from exc
        return value


# ---------------------------------------------------------------------------
# player.search
# ---------------------------------------------------------------------------


class PlayerFilters(StrictModel):
    """Filters shared by search and export (no pagination)."""

    query: str | None = Field(default=None, max_length=100)
    age_min: int | None = Field(default=None, ge=0, le=120)
    age_max: int | None = Field(default=None, ge=0, le=120)
    nation_ids: list[int] | None = Field(default=None, max_length=100)
    nation_name: str | None = Field(default=None, max_length=100)
    club_ids: list[int] | None = Field(default=None, max_length=100)
    club_name: str | None = Field(default=None, max_length=100)
    positions: list[str] | None = Field(default=None, max_length=len(POSITION_CODES))
    position_groups: list[PositionGroup] | None = Field(
        default=None, max_length=len(PositionGroup)
    )
    ca_min: int | None = Field(default=None, ge=0, le=200)
    ca_max: int | None = Field(default=None, ge=0, le=200)
    pa_min: int | None = Field(default=None, ge=0, le=200)
    pa_max: int | None = Field(default=None, ge=0, le=200)

    @field_validator("query", "nation_name", "club_name")
    @classmethod
    def _empty_to_none(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @field_validator("positions")
    @classmethod
    def _canonical_positions(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        canonical: list[str] = []
        for item in value:
            code = item.strip().upper()
            if code not in POSITION_CODES:
                raise ValueError(f"unknown position code: {item!r}")
            if code not in canonical:
                canonical.append(code)
        return canonical or None

    @field_validator("nation_ids", "club_ids")
    @classmethod
    def _dedupe_int_ids(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        for item in value:
            if item < 0:
                raise ValueError("ids must be non-negative")
        return list(dict.fromkeys(value)) or None

    @model_validator(mode="after")
    def _check_ranges(self) -> "PlayerFilters":
        for low_name, high_name in (
            ("age_min", "age_max"),
            ("ca_min", "ca_max"),
            ("pa_min", "pa_max"),
        ):
            low = getattr(self, low_name)
            high = getattr(self, high_name)
            if low is not None and high is not None and low > high:
                raise ValueError(f"{low_name} must be <= {high_name}")
        return self


class PlayerSearchParams(PlayerFilters):
    import_id: str | None = Field(default=None, max_length=64)
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=50, ge=1, le=MAX_PAGE_SIZE)
    sort_by: Literal[
        "name",
        "age",
        "ca",
        "pa",
        "club_name",
        "primary_position",
        "player_uid",
    ] = "name"
    sort_dir: Literal["asc", "desc"] = "asc"


class PlayerListItem(StrictModel):
    player_uid: int
    name: str | None = None
    age: int | None = None
    nation: NationView
    club: ClubView
    position: PositionView
    ability: AbilityRef
    quality_status: FieldStatus


class PlayerSearchResult(StrictModel):
    import_id: str
    total: int
    page: int
    page_size: int
    page_count: int
    items: list[PlayerListItem]
    elapsed_ms: float
    warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# player.get
# ---------------------------------------------------------------------------


class PlayerGetParams(StrictModel):
    player_uid: int = Field(ge=0)
    import_id: str | None = Field(default=None, max_length=64)


class PositionScoreRow(StrictModel):
    """Editorial position fit; never an official game rating.

    ``score_0_20`` is null when any required input is missing or N/A, and
    ``status`` is ``unconfirmed`` when any contributing input is unconfirmed.
    """

    code: str
    name: str
    description: str
    score_0_20: float | None = None
    score_0_100: float | None = None
    coverage: float
    status: FieldStatus
    missing: list[str] = Field(default_factory=list)
    unconfirmed: list[str] = Field(default_factory=list)
    not_applicable: list[str] = Field(default_factory=list)
    weights: dict[str, float]
    source: str
    basis: str


class PlayerDetail(StrictModel):
    player_uid: int
    unique_id: int | None = None
    import_id: str
    name: str | None = None
    age: int | None = None
    nation: NationView
    club: ClubView
    positions: dict[str, FieldValue]
    attributes: dict[str, FieldValue]
    position_scores: list[PositionScoreRow] = Field(default_factory=list)
    ability: dict[str, FieldValue]
    contract: dict[str, FieldValue] | None = None
    contract_status: FieldStatus
    data_quality: dict[str, object]
    missing_fields: list[str]
    unverified_fields: list[str]
    warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# player.compare
# ---------------------------------------------------------------------------


def _normalise_weights(value: dict[str, float] | None) -> dict[str, float] | None:
    """Validate custom attribute weights and return them ordered by attribute."""
    if value is None:
        return None
    unknown = [key for key in value if key not in ATTRIBUTE_NAMES]
    if unknown:
        raise ValueError(f"unknown attribute weight(s): {', '.join(sorted(unknown))}")
    clean: dict[str, float] = {}
    for key in ATTRIBUTE_NAMES:
        if key not in value:
            continue
        raw = value[key]
        if not isinstance(raw, (int, float)) or isinstance(raw, bool):
            raise ValueError(f"weight for {key!r} must be a number")
        number = float(raw)
        if not math.isfinite(number) or number < 0:
            raise ValueError(f"weight for {key!r} must be a finite non-negative number")
        if number > 0:
            clean[key] = number
    if not clean or sum(clean.values()) <= 0:
        raise ValueError("at least one positive attribute weight is required")
    return clean


class PlayerCompareParams(StrictModel):
    player_uids: list[int] = Field(min_length=2, max_length=6)
    import_id: str | None = Field(default=None, max_length=64)
    weights: dict[str, float] | None = None
    role_profile: str | None = Field(default=None, max_length=64)
    include_ability: bool = True

    @field_validator("player_uids")
    @classmethod
    def _unique_uids(cls, value: list[int]) -> list[int]:
        if any(uid < 0 for uid in value):
            raise ValueError("player_uids must be non-negative")
        if len(set(value)) != len(value):
            raise ValueError("player_uids must be unique")
        return value

    @field_validator("weights")
    @classmethod
    def _weights(
        cls, value: dict[str, float] | None
    ) -> dict[str, float] | None:
        return _normalise_weights(value)

    @model_validator(mode="after")
    def _weight_source(self) -> "PlayerCompareParams":
        if self.weights is not None and self.role_profile is not None:
            raise ValueError("weights and role_profile are mutually exclusive")
        return self


# comparison output ---------------------------------------------------------


class PlayerHead(StrictModel):
    player_uid: int
    name: str | None = None
    age: int | None = None
    nation_label: str | None = None
    club_name: str | None = None
    primary_position: str | None = None


class MetricRow(StrictModel):
    key: str
    label: str
    group: str
    unit: str
    values: dict[str, int | None]
    statuses: dict[str, FieldStatus]
    baseline_deltas: dict[str, int | None]
    min_value: int | None = None
    max_value: int | None = None
    mean: float | None = None
    ranks: dict[str, int] = Field(default_factory=dict)
    spread: int | None = None
    leader_uids: list[int] = Field(default_factory=list)
    low_uids: list[int] = Field(default_factory=list)


class AbilityComparisonRow(StrictModel):
    ca: FieldValue
    pa: FieldValue
    snapshot_quality: FieldStatus


class AttributeGroupRow(StrictModel):
    """Backend-defined comparison grouping in canonical display order."""

    id: str
    metrics: list[str]


class Contribution(StrictModel):
    attribute: str
    weight: float
    value: int
    points: float


class WeightedScore(StrictModel):
    score_0_20: float | None = None
    score_0_100: float | None = None
    coverage: float
    contributions: list[Contribution] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)


class WeightingInfo(StrictModel):
    source: Literal["equal", "custom", "role_profile"]
    profile_code: str | None = None
    weights: dict[str, float]


class ComparisonResult(StrictModel):
    players: list[PlayerHead]
    baseline_uid: int
    metrics: list[MetricRow]
    attribute_groups: list[AttributeGroupRow] = Field(default_factory=list)
    ability: dict[str, AbilityComparisonRow]
    weighting: WeightingInfo
    scores: dict[str, WeightedScore]
    position_scores: dict[str, list[PositionScoreRow]] = Field(default_factory=dict)
    missing_fields: dict[str, list[str]]
    unverified_fields: dict[str, list[str]]
    warnings: list[str] = Field(default_factory=list)
    elapsed_ms: float


# ---------------------------------------------------------------------------
# shortlists
# ---------------------------------------------------------------------------


class ShortlistCreateParams(StrictModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)


class ShortlistListParams(StrictModel):
    include_members: bool = False


class ShortlistGetParams(StrictModel):
    shortlist_id: str = Field(min_length=1, max_length=64)
    include_members: bool = True


class ShortlistAddMemberParams(StrictModel):
    shortlist_id: str = Field(min_length=1, max_length=64)
    player_uid: int = Field(ge=0)
    note: str | None = Field(default=None, max_length=500)


class ShortlistRemoveMemberParams(StrictModel):
    shortlist_id: str = Field(min_length=1, max_length=64)
    player_uid: int = Field(ge=0)


class ShortlistDeleteParams(StrictModel):
    shortlist_id: str = Field(min_length=1, max_length=64)


class ShortlistMemberView(StrictModel):
    player_uid: int
    name: str | None = None
    note: str | None = None
    added_at: datetime


class ShortlistView(StrictModel):
    id: str
    name: str
    description: str | None = None
    created_at: datetime
    updated_at: datetime
    member_count: int = 0
    members: list[ShortlistMemberView] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# comparison presets
# ---------------------------------------------------------------------------


class PresetSaveParams(StrictModel):
    preset_id: str | None = Field(default=None, max_length=64)
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    player_uids: list[int] = Field(min_length=2, max_length=6)
    weights: dict[str, float] | None = None
    # Optional restore context (Task 3B.3): the role profile used for scoring
    # and the save import the listed players were picked from.  Both are
    # additive optional fields, so the existing callers stay valid.
    role_profile: str | None = Field(default=None, max_length=64)
    save_import_id: str | None = Field(default=None, max_length=64)

    @field_validator("player_uids")
    @classmethod
    def _unique_uids(cls, value: list[int]) -> list[int]:
        if any(uid < 0 for uid in value):
            raise ValueError("player_uids must be non-negative")
        if len(set(value)) != len(value):
            raise ValueError("player_uids must be unique")
        return value

    @field_validator("weights")
    @classmethod
    def _weights(
        cls, value: dict[str, float] | None
    ) -> dict[str, float] | None:
        return _normalise_weights(value)


class PresetListParams(StrictModel):
    pass


class PresetDeleteParams(StrictModel):
    preset_id: str = Field(min_length=1, max_length=64)


class ComparisonPresetView(StrictModel):
    id: str
    name: str
    description: str | None = None
    player_uids: list[int]
    weights: dict[str, float] | None = None
    role_profile: str | None = None
    save_import_id: str | None = None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# exports
# ---------------------------------------------------------------------------


class ExportParams(PlayerFilters):
    import_id: str | None = Field(default=None, max_length=64)
    player_uids: list[int] | None = Field(default=None, max_length=1000)
    destination: str | None = Field(default=None, max_length=4096)
    overwrite: bool = False
    include_attributes: bool = True

    @field_validator("player_uids")
    @classmethod
    def _unique_uids(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        if any(uid < 0 for uid in value):
            raise ValueError("player_uids must be non-negative")
        return list(dict.fromkeys(value)) or None

    @model_validator(mode="after")
    def _exclusive_selection(self) -> "ExportParams":
        if self.player_uids is not None and self._has_filters():
            raise ValueError("player_uids cannot be combined with search filters")
        return self

    def _has_filters(self) -> bool:
        return any(
            getattr(self, name) is not None
            for name in (
                "query",
                "age_min",
                "age_max",
                "nation_ids",
                "nation_name",
                "club_ids",
                "club_name",
                "positions",
                "position_groups",
                "ca_min",
                "ca_max",
                "pa_min",
                "pa_max",
            )
        )


class ExportResult(StrictModel):
    path: str
    file_name: str
    format: Literal["csv", "xlsx"]
    row_count: int
    size_bytes: int
    columns: list[str]
    include_attributes: bool
    elapsed_ms: float
    import_id: str


# ---------------------------------------------------------------------------
# role scoring
# ---------------------------------------------------------------------------


class RoleListParams(StrictModel):
    pass


class RoleProfileView(StrictModel):
    code: str
    name: str
    description: str
    weights: dict[str, float]
    source: str
    license: str
    builtin: bool = True


class RoleScoreParams(StrictModel):
    player_uids: list[int] = Field(min_length=1, max_length=6)
    role_code: str = Field(min_length=1, max_length=64)
    import_id: str | None = Field(default=None, max_length=64)
    weights: dict[str, float] | None = None

    @field_validator("player_uids")
    @classmethod
    def _unique_uids(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value):
            raise ValueError("player_uids must be unique")
        return value

    @field_validator("weights")
    @classmethod
    def _weights(
        cls, value: dict[str, float] | None
    ) -> dict[str, float] | None:
        return _normalise_weights(value)


class PlayerRoleScore(StrictModel):
    player_uid: int
    name: str | None = None
    role_code: str
    score_0_20: float | None = None
    score_0_100: float | None = None
    coverage: float
    contributions: list[Contribution] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)


class RoleScoreResult(StrictModel):
    role: RoleProfileView
    scores: list[PlayerRoleScore]
    elapsed_ms: float


# ---------------------------------------------------------------------------
# My Club / tactics catalogue
# ---------------------------------------------------------------------------


class TacticsCatalogParams(StrictModel):
    pass


class ClubSearchParams(StrictModel):
    import_id: str | None = Field(default=None, max_length=64)
    query: str | None = Field(default=None, max_length=100)
    limit: int = Field(default=12, ge=1, le=30)


class ClubSquadParams(StrictModel):
    import_id: str | None = Field(default=None, max_length=64)
    club_uid: int | None = Field(default=None, ge=0)
    club_name: str | None = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def _need_club(self) -> "ClubSquadParams":
        if self.club_uid is None and not (self.club_name or "").strip():
            raise ValueError("club_uid or club_name is required")
        return self


__all__ = [
    "AbilityComparisonRow",
    "AbilityRef",
    "ClubSearchParams",
    "ClubSquadParams",
    "ClubView",
    "ComparisonPresetView",
    "ComparisonResult",
    "Contribution",
    "ExportParams",
    "ExportResult",
    "FieldValue",
    "MetricRow",
    "NationView",
    "PlayerCompareParams",
    "PlayerDetail",
    "PlayerFilters",
    "PlayerGetParams",
    "PlayerHead",
    "PlayerListItem",
    "PlayerSearchParams",
    "PlayerSearchResult",
    "PositionView",
    "PresetDeleteParams",
    "PresetListParams",
    "PresetSaveParams",
    "RoleListParams",
    "RoleProfileView",
    "RoleScoreParams",
    "RoleScoreResult",
    "RpcErrorCode",
    "QualityFieldRow",
    "SaveImportParams",
    "SaveListParams",
    "SaveQualityFieldsParams",
    "SaveQualityFieldsResult",
    "SaveSummaryParams",
    "ShortlistAddMemberParams",
    "ShortlistCreateParams",
    "ShortlistDeleteParams",
    "ShortlistGetParams",
    "ShortlistListParams",
    "ShortlistMemberView",
    "ShortlistRemoveMemberParams",
    "ShortlistView",
    "TacticsCatalogParams",
    "WeightedScore",
    "WeightingInfo",
]
