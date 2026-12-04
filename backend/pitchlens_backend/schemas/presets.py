"""User-owned schema: shortlists, comparison presets, role profiles and weights.

These records survive cache rebuilds.  They deliberately do not use foreign keys
to the player cache: a shortlist stores player uids that may not be present in
the currently imported save.
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ShortlistMemberSchema(BaseModel):
    """One player on a shortlist."""

    model_config = ConfigDict(extra="forbid")

    player_uid: int = Field(ge=0, description="Player uid referenced by the shortlist.")
    added_at: datetime = Field(description="UTC time the player was added (non-null).")
    note: str | None = Field(
        default=None, max_length=1000, description="Optional user note, or null."
    )


class ShortlistSchema(BaseModel):
    """A user shortlist with its members."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=36, description="Shortlist id (non-null).")
    name: str = Field(min_length=1, max_length=120, description="Shortlist name (non-null).")
    description: str | None = Field(
        default=None, max_length=1000, description="Optional description, or null."
    )
    created_at: datetime = Field(description="UTC creation time (non-null).")
    updated_at: datetime = Field(description="UTC update time (non-null).")
    members: list[ShortlistMemberSchema] = Field(
        default_factory=list, description="Shortlist members (may be empty)."
    )


class ComparisonPresetSchema(BaseModel):
    """A saved player comparison configuration."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=36, description="Preset id (non-null).")
    name: str = Field(min_length=1, max_length=120, description="Preset name (non-null).")
    description: str | None = Field(
        default=None, max_length=1000, description="Optional description, or null."
    )
    player_uids: list[int] = Field(
        default_factory=list, description="Players included in the preset (may be empty)."
    )
    weights: dict[str, float] = Field(
        default_factory=dict,
        description="Metric weights, keyed by metric name; empty means default weights.",
    )
    created_at: datetime = Field(description="UTC creation time (non-null).")
    updated_at: datetime = Field(description="UTC update time (non-null).")


class RoleProfileSchema(BaseModel):
    """A role definition with attribute weights.

    ``source``/``license`` are mandatory provenance fields so externally sourced
    role definitions are not silently treated as PitchLens originals.
    """

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=36, description="Role profile id (non-null).")
    code: str = Field(min_length=1, max_length=64, description="Stable role code (non-null).")
    name: str = Field(min_length=1, max_length=120, description="Display name (non-null).")
    description: str | None = Field(
        default=None, max_length=2000, description="Optional description, or null."
    )
    weights: dict[str, float] = Field(
        default_factory=dict, description="Attribute weights, keyed by canonical name."
    )
    source: str | None = Field(
        default=None, max_length=255, description="Provenance, or null for built-ins."
    )
    license: str | None = Field(
        default=None, max_length=64, description="License identifier, or null."
    )
    builtin: bool = Field(default=False, description="Whether the profile ships with PitchLens.")
    created_at: datetime = Field(description="UTC creation time (non-null).")


class CustomWeightsSchema(BaseModel):
    """A user-defined weighting set."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=36, description="Weight set id (non-null).")
    name: str = Field(min_length=1, max_length=120, description="Weight set name (non-null).")
    scope: str = Field(
        min_length=1, max_length=64, description='Scope such as "compare" or "search".'
    )
    weights: dict[str, float] = Field(
        default_factory=dict, description="Metric weights, keyed by canonical field."
    )
    created_at: datetime = Field(description="UTC creation time (non-null).")
    updated_at: datetime = Field(description="UTC update time (non-null).")
