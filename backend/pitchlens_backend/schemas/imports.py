"""Save-import schemas: persisted import state and the CLI summary."""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from .enums import ImportStatus


class ImportCountsSchema(BaseModel):
    """Row counts produced by one import."""

    model_config = ConfigDict(extra="forbid")

    players: int = Field(default=0, ge=0, description="Players upserted (non-null).")
    clubs: int = Field(default=0, ge=0, description="Clubs upserted (non-null).")
    nations: int = Field(default=0, ge=0, description="Nations upserted (non-null).")
    snapshots: int = Field(default=0, ge=0, description="Snapshot rows written (non-null).")
    field_quality_rows: int = Field(
        default=0, ge=0, description="field_quality rows written (non-null)."
    )


class QualitySummarySchema(BaseModel):
    """Distribution of field-quality states for one import."""

    model_config = ConfigDict(extra="forbid")

    verified: int = Field(default=0, ge=0, description="Verified field rows (non-null).")
    unconfirmed: int = Field(
        default=0, ge=0, description="Unconfirmed field rows (non-null)."
    )
    missing: int = Field(default=0, ge=0, description="Missing field rows (non-null).")
    not_applicable: int = Field(
        default=0, ge=0, description="Not-applicable field rows (non-null)."
    )


class ImportTimingsSchema(BaseModel):
    """Wall-clock phase timings for an import, in milliseconds."""

    model_config = ConfigDict(extra="forbid")

    copy_ms: float = Field(default=0.0, ge=0, description="Copy + hash phase (non-null).")
    detect_ms: float = Field(default=0.0, ge=0, description="Version detection phase (non-null).")
    nations_ms: float = Field(default=0.0, ge=0, description="Nation phase (non-null).")
    clubs_ms: float = Field(default=0.0, ge=0, description="Club phase (non-null).")
    players_ms: float = Field(default=0.0, ge=0, description="Player phase (non-null).")
    finalize_ms: float = Field(default=0.0, ge=0, description="Finalize phase (non-null).")
    total_ms: float = Field(default=0.0, ge=0, description="End-to-end phase (non-null).")


class SaveImportSchema(BaseModel):
    """Persisted save-import metadata plus the import summary.

    ``duplicate`` is a runtime convenience for the CLI and is not stored as a
    column.  An import with ``known_build=False`` is marked experimental and must
    be surfaced that way by the UI.
    """

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=36, description="Import id (non-null).")
    file_hash: str = Field(
        pattern=r"^[0-9a-f]{64}$", description="SHA-256 of the source save (non-null)."
    )
    file_name: str = Field(
        min_length=1,
        max_length=255,
        description="Source file name only; absolute paths are not persisted.",
    )
    file_size_bytes: int | None = Field(
        default=None, ge=0, description="Source size in bytes, or null."
    )
    game_version: str = Field(
        min_length=1, max_length=32, description="Game family, for example FM27."
    )
    build: str | None = Field(
        default=None, max_length=32, description="Exact build string, or null."
    )
    build_number: int | None = Field(
        default=None, ge=0, description="Numeric build number, or null."
    )
    known_build: bool = Field(
        description="True only when fmsave has a complete layout for this build."
    )
    is_experimental: bool = Field(
        description="True when the import must be presented as experimental data."
    )
    status: ImportStatus = Field(description="Import lifecycle state (non-null).")
    started_at: datetime = Field(description="UTC start time (non-null).")
    completed_at: datetime | None = Field(
        default=None, description="UTC completion time, or null while running."
    )
    error_message: str | None = Field(
        default=None, max_length=8000, description="Failure reason, or null."
    )
    fmsave_version: str | None = Field(
        default=None, max_length=32, description="fmsave version, or null."
    )
    adapter_version: str | None = Field(
        default=None, max_length=32, description="PitchLens adapter version, or null."
    )
    game_date: date | None = Field(
        default=None, description="In-game date reported by the save, or null."
    )
    db_version: str | None = Field(
        default=None, max_length=32, description="Game database version, or null."
    )
    counts: ImportCountsSchema = Field(description="Row counts (non-null).")
    quality: QualitySummarySchema = Field(description="Field-quality distribution (non-null).")
    timings: ImportTimingsSchema = Field(description="Phase timings (non-null).")
    peak_memory_bytes: int | None = Field(
        default=None, ge=0, description="Measured peak memory in bytes, or null."
    )
    warnings: list[str] = Field(
        default_factory=list, description="Non-fatal parser warnings (non-null list)."
    )
    duplicate: bool = Field(
        default=False,
        description="True when an existing ready import with the same hash was returned.",
    )
