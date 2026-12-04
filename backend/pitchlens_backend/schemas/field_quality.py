"""Per-field quality records.

A row answers one question: for this import, entity type and field, what is the
best-supported status?  Aggregate rows use ``entity_uid="*"``; a concrete uid is
used when a specific record could not be decoded or validated.

``not_applicable`` means the format does not publish a meaningful value (FM27's
``potential_range_code``); ``missing`` means the field should exist but no record
carried a value.  Consumers must not collapse the two.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from .enums import EntityType, FieldStatus


class FieldQualitySchema(BaseModel):
    """One quality assertion for an import field or section."""

    model_config = ConfigDict(extra="forbid")

    save_import_id: str = Field(
        min_length=1, max_length=36, description="Owning save import id (non-null)."
    )
    entity_type: EntityType = Field(description="Entity kind (non-null).")
    entity_uid: str = Field(
        min_length=1,
        max_length=64,
        description='Entity uid, or "*" for an import-wide aggregate row.',
    )
    field_name: str = Field(
        min_length=1,
        max_length=128,
        description='Field path within the entity, for example "ability.current".',
    )
    status: FieldStatus = Field(description="Quality status (non-null).")
    note: str | None = Field(
        default=None, max_length=1000, description="Human-readable evidence, or null."
    )
