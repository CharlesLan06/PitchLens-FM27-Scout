"""Club and team schemas."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from .common import CodedValueSchema


class TeamSchema(BaseModel):
    """One team entry attached to a club."""

    model_config = ConfigDict(extra="forbid")

    team_id: int | None = Field(default=None, description="Team id, or null.")
    slot: int | None = Field(default=None, description="Team slot index, or null.")
    club_uid: int | None = Field(default=None, description="Owning club uid, or null.")
    is_affiliate: bool | None = Field(
        default=None, description="Whether the team is an affiliate, or null."
    )


class ClubSchema(BaseModel):
    """Normalized club record.  Empty clubs can legitimately have null fields."""

    model_config = ConfigDict(extra="forbid")

    club_uid: int = Field(ge=0, description="fmsave club uid (non-null).")
    unique_id: int | None = Field(
        default=None, ge=0, description="Cross-save unique id, or null."
    )
    name: str | None = Field(
        default=None, max_length=255, description="Club display name, or null."
    )
    short_name: str | None = Field(
        default=None, max_length=64, description="Short display name, or null."
    )
    nation_id: int | None = Field(default=None, description="Nation id, or null.")
    fa_nation_id: int | None = Field(
        default=None, description="Football-association nation id, or null."
    )
    city_id: int | None = Field(default=None, description="City id, or null.")
    reputation: int | None = Field(
        default=None, ge=0, description="Club reputation value, or null."
    )
    last_league_position: int | None = Field(
        default=None, description="Last league position, or null."
    )
    parent_club_uid: int | None = Field(
        default=None, ge=0, description="Parent club uid, or null."
    )
    parent_club_name: str | None = Field(
        default=None, max_length=255, description="Parent club name, or null."
    )
    teams: list[TeamSchema] = Field(
        default_factory=list, description="Teams owned by the club; may be empty."
    )
    gender: CodedValueSchema | None = Field(
        default=None, description="Club gender coded value, or null."
    )
