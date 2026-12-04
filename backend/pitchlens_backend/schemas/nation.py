"""Nation schema.

FM27 stores only nation IDs; there is no nation-name table in the save.  The
``name`` field therefore remains null until an external name map is supplied.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class NationSchema(BaseModel):
    """A nation record from the save's game database."""

    model_config = ConfigDict(extra="forbid")

    nation_id: int = Field(ge=0, description="Internal nation id (non-null).")
    database_id: int | None = Field(
        default=None, ge=0, description="Nation id in the game database, or null."
    )
    name: str | None = Field(
        default=None,
        max_length=128,
        description="Display name; null because the save has no nation-name table.",
    )
