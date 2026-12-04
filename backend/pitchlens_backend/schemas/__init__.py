"""Pydantic schemas: the stable data contract of the PitchLens backend."""

from __future__ import annotations

from .club import ClubSchema, TeamSchema
from .common import CodedValueSchema, NationRefSchema
from .enums import EntityType, FieldStatus, ImportStatus, PositionGroup, SupportTier
from .field_quality import FieldQualitySchema
from .imports import (
    ImportCountsSchema,
    ImportTimingsSchema,
    QualitySummarySchema,
    SaveImportSchema,
)
from .nation import NationSchema
from .player import (
    ATTRIBUTE_GROUPS,
    ATTRIBUTE_NAMES,
    HOT_ATTRIBUTES,
    POSITION_CODES,
    POSITION_GROUP_OF,
    AbilitySchema,
    AttributesSchema,
    ContractSchema,
    PlayerDataQualitySchema,
    PlayerSchema,
    PositionsSchema,
    as_json_dict,
    empty_attributes,
    empty_ratings,
)
from .presets import (
    ComparisonPresetSchema,
    CustomWeightsSchema,
    RoleProfileSchema,
    ShortlistMemberSchema,
    ShortlistSchema,
)

__all__ = [
    "ATTRIBUTE_GROUPS",
    "ATTRIBUTE_NAMES",
    "HOT_ATTRIBUTES",
    "POSITION_CODES",
    "POSITION_GROUP_OF",
    "AbilitySchema",
    "AttributesSchema",
    "ClubSchema",
    "CodedValueSchema",
    "ComparisonPresetSchema",
    "ContractSchema",
    "CustomWeightsSchema",
    "EntityType",
    "FieldQualitySchema",
    "FieldStatus",
    "ImportCountsSchema",
    "ImportStatus",
    "ImportTimingsSchema",
    "NationRefSchema",
    "NationSchema",
    "PlayerDataQualitySchema",
    "PlayerSchema",
    "PositionGroup",
    "PositionsSchema",
    "QualitySummarySchema",
    "RoleProfileSchema",
    "SaveImportSchema",
    "ShortlistMemberSchema",
    "ShortlistSchema",
    "SupportTier",
    "TeamSchema",
    "as_json_dict",
    "empty_attributes",
    "empty_ratings",
]
