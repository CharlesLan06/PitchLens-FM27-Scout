"""Small shared value objects used by more than one schema.

Nullability convention for every module under :mod:`pitchlens_backend.schemas`:
a field annotated ``T | None`` is nullable, every other field is non-null.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class CodedValueSchema(BaseModel):
    """An fmsave coded value, flattened into a stable label plus raw code.

    ``label`` is the lower-case symbolic name where fmsave exposes one (for
    example ``"important_player"``); ``raw`` is the untouched integer code.
    """

    model_config = ConfigDict(extra="forbid")

    label: str | None = Field(
        default=None,
        max_length=64,
        description="Lower-case symbolic label, or null when fmsave has no label.",
    )
    raw: int | None = Field(
        default=None,
        description="Raw integer code as stored in the save, or null when absent.",
    )


class NationRefSchema(BaseModel):
    """A nation reference attached to a player.

    The save stores only nation IDs.  ``name`` stays null until an external
    name map is installed; it is never invented from the ID.
    """

    model_config = ConfigDict(extra="forbid")

    nation_id: int | None = Field(
        default=None,
        description="Internal nation id used by the save, or null when unknown.",
    )
    database_id: int | None = Field(
        default=None,
        description="Nation id in the game database, or null when unknown.",
    )
    name: str | None = Field(
        default=None,
        max_length=128,
        description="Display name; null because the save has no nation-name table.",
    )
