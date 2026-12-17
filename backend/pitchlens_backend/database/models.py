"""Database tables for the PitchLens cache and user data.

Design notes
------------
* ``save_imports`` is the unit of atomicity.  A ready import with a given file
  hash is never duplicated (SQLite partial unique index), so re-importing the
  same save is idempotent.
* ``save_player_snapshots`` is per-import data: the unique constraint is
  ``(save_import_id, player_uid)``.  ``players`` is a small current-identity
  directory used by user data and cross-save matching.
* Hot filter columns (age, ca, pa, club_uid, positions) are indexed together
  with ``save_import_id`` because every product query is scoped to one import.
* ``attributes_json`` is canonical.  Six high-frequency attributes are also
  materialized as plain columns for cheap filtering in Task 2B; the service
  writes them from the same validated schema, never independently.
* ``field_quality`` has a composite primary key, so every assertion about a
  field is unique per import.  Aggregate rows use ``entity_uid="*"``.
* User data (shortlists, presets, role profiles, custom weights) deliberately has
  no foreign keys into the rebuildable player cache.
"""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from ..schemas.enums import FieldStatus, ImportStatus
from .base import Base

_FIELD_STATUS_SQL = ", ".join(f"'{status.value}'" for status in FieldStatus)
_IMPORT_STATUS_SQL = ", ".join(f"'{status.value}'" for status in ImportStatus)


class SaveImport(Base):
    """One attempt to import a save file."""

    __tablename__ = "save_imports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    game_version: Mapped[str] = mapped_column(String(32), nullable=False)
    build: Mapped[str | None] = mapped_column(String(32))
    build_number: Mapped[int | None] = mapped_column(Integer)
    known_build: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_experimental: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    error_message: Mapped[str | None] = mapped_column(Text)
    fmsave_version: Mapped[str | None] = mapped_column(String(32))
    adapter_version: Mapped[str | None] = mapped_column(String(32))
    game_date: Mapped[date | None] = mapped_column(Date)
    db_version: Mapped[str | None] = mapped_column(String(32))
    counts_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    quality_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    timings_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    warnings_json: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    peak_memory_bytes: Mapped[int | None] = mapped_column(BigInteger)

    __table_args__ = (
        CheckConstraint(
            f"status IN ({_IMPORT_STATUS_SQL})", name="status_valid"
        ),
        Index("ix_save_imports_file_hash", "file_hash"),
        Index("ix_save_imports_status", "status"),
        Index(
            "ux_save_imports_ready_hash",
            "file_hash",
            unique=True,
            sqlite_where=text("status = 'ready'"),
        ),
    )


class Player(Base):
    """Current player identity directory (small relative to snapshots)."""

    __tablename__ = "players"

    player_uid: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=False
    )
    unique_id: Mapped[int | None] = mapped_column(BigInteger)
    name: Mapped[str | None] = mapped_column(String(255))
    first_seen_import_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="SET NULL")
    )
    last_seen_import_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    __table_args__ = (
        Index("ix_players_unique_id", "unique_id"),
        Index("ix_players_name", "name"),
    )


class Nation(Base):
    """Nation directory.  Names are null until an external map is installed."""

    __tablename__ = "nations"

    nation_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=False
    )
    database_id: Mapped[int | None] = mapped_column(BigInteger)
    name: Mapped[str | None] = mapped_column(String(128))
    last_seen_import_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="SET NULL")
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    __table_args__ = (Index("ix_nations_name", "name"),)


class Club(Base):
    """Club directory from the save."""

    __tablename__ = "clubs"

    club_uid: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=False
    )
    unique_id: Mapped[int | None] = mapped_column(BigInteger)
    name: Mapped[str | None] = mapped_column(String(255))
    short_name: Mapped[str | None] = mapped_column(String(64))
    nation_id: Mapped[int | None] = mapped_column(BigInteger)
    fa_nation_id: Mapped[int | None] = mapped_column(BigInteger)
    city_id: Mapped[int | None] = mapped_column(BigInteger)
    reputation: Mapped[int | None] = mapped_column(Integer)
    last_league_position: Mapped[int | None] = mapped_column(Integer)
    parent_club_uid: Mapped[int | None] = mapped_column(BigInteger)
    parent_club_name: Mapped[str | None] = mapped_column(String(255))
    teams_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list
    )
    gender_json: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    last_seen_import_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="SET NULL")
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    __table_args__ = (
        Index("ix_clubs_name", "name"),
        Index("ix_clubs_nation_id", "nation_id"),
        Index("ix_clubs_unique_id", "unique_id"),
    )


class SavePlayerSnapshot(Base):
    """A player's state at the time of one save import."""

    __tablename__ = "save_player_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    save_import_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="CASCADE"), nullable=False
    )
    player_uid: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("players.player_uid", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str | None] = mapped_column(String(255))
    age: Mapped[int | None] = mapped_column(Integer)
    nation_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("nations.nation_id", ondelete="SET NULL")
    )
    club_uid: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("clubs.club_uid", ondelete="SET NULL")
    )
    club_name: Mapped[str | None] = mapped_column(String(255))
    primary_position: Mapped[str | None] = mapped_column(String(8))
    position_group: Mapped[str | None] = mapped_column(String(16))
    positions_json: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    ca: Mapped[int | None] = mapped_column(Integer)
    pa: Mapped[int | None] = mapped_column(Integer)
    attributes_json: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    contract_json: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    # Nullable typed projection of contract.expiry: missing stays NULL, never 0.
    contract_end_date: Mapped[date | None] = mapped_column(Date)
    quality_status: Mapped[str] = mapped_column(String(16), nullable=False)
    pace: Mapped[int | None] = mapped_column(Integer)
    passing: Mapped[int | None] = mapped_column(Integer)
    finishing: Mapped[int | None] = mapped_column(Integer)
    tackling: Mapped[int | None] = mapped_column(Integer)
    vision: Mapped[int | None] = mapped_column(Integer)
    work_rate: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    __table_args__ = (
        Index(
            "ux_save_player_snapshots_import_player",
            "save_import_id",
            "player_uid",
            unique=True,
        ),
        CheckConstraint(
            f"quality_status IN ({_FIELD_STATUS_SQL})", name="quality_status_valid"
        ),
        Index(
            "ix_save_player_snapshots_import_age", "save_import_id", "age"
        ),
        Index(
            "ix_save_player_snapshots_import_ca", "save_import_id", "ca"
        ),
        Index(
            "ix_save_player_snapshots_import_pa", "save_import_id", "pa"
        ),
        Index(
            "ix_save_player_snapshots_import_club_uid",
            "save_import_id",
            "club_uid",
        ),
        Index(
            "ix_save_player_snapshots_import_primary_position",
            "save_import_id",
            "primary_position",
        ),
        Index(
            "ix_save_player_snapshots_import_position_group",
            "save_import_id",
            "position_group",
        ),
        Index(
            "ix_save_player_snapshots_import_nation_id",
            "save_import_id",
            "nation_id",
        ),
        # Ordered, case-insensitive listing (default table sort).  Without it
        # SQLite sorts the whole 42k-row import on every first page and deep
        # offset pages exceed the 300 ms budget.
        Index(
            "ix_save_player_snapshots_import_name",
            "save_import_id",
            text("name COLLATE NOCASE"),
            "player_uid",
        ),
    )


class FieldQuality(Base):
    """Per-import quality assertion for one entity field or section."""

    __tablename__ = "field_quality"

    save_import_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="CASCADE"), primary_key=True
    )
    entity_type: Mapped[str] = mapped_column(String(16), primary_key=True)
    entity_uid: Mapped[str] = mapped_column(String(64), primary_key=True)
    field_name: Mapped[str] = mapped_column(String(128), primary_key=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint(
            f"status IN ({_FIELD_STATUS_SQL})", name="status_valid"
        ),
        Index("ix_field_quality_import_status", "save_import_id", "status"),
    )


_VERIFICATION_SOURCE_SQL = (
    "'fmsave_verified', 'manual_spotcheck', 'inherited_build', 'user_override'"
)


class FieldVerification(Base):
    """Field-level verification ledger with traceable provenance.

    ``save_import_id IS NULL`` rows are build anchors: evidence gathered once
    for a build (manual spot-check or a fmsave-registry verification).  Later
    imports inherit only from those anchors when the field signature matches.
    Per-import rows (``save_import_id`` set) record the resolved state/source
    of every registry field, including ``user_override`` which never acts as
    an inheritance anchor.
    """

    __tablename__ = "field_verifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    save_import_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("save_imports.id", ondelete="CASCADE"), nullable=True
    )
    game: Mapped[str] = mapped_column(String(16), nullable=False)
    build: Mapped[str] = mapped_column(String(64), nullable=False)
    build_number: Mapped[int] = mapped_column(Integer, nullable=False)
    field_key: Mapped[str] = mapped_column(String(160), nullable=False)
    verification_state: Mapped[str] = mapped_column(String(24), nullable=False)
    verification_source: Mapped[str | None] = mapped_column(String(24))
    evidence_ref: Mapped[str | None] = mapped_column(String(512))
    inherited_from_build: Mapped[str | None] = mapped_column(String(64))
    field_signature: Mapped[str | None] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        CheckConstraint(
            f"verification_state IN ({_FIELD_STATUS_SQL})",
            name="verification_state_valid",
        ),
        CheckConstraint(
            "verification_source IS NULL OR verification_source IN ("
            + _VERIFICATION_SOURCE_SQL
            + ")",
            name="verification_source_valid",
        ),
        Index(
            "uq_field_verifications_anchor",
            "game",
            "build",
            "field_key",
            unique=True,
            sqlite_where=text("save_import_id IS NULL"),
        ),
        Index(
            "uq_field_verifications_import_field",
            "save_import_id",
            "field_key",
            unique=True,
            sqlite_where=text("save_import_id IS NOT NULL"),
        ),
        Index("ix_field_verifications_import_state", "save_import_id", "verification_state"),
    )


class Shortlist(Base):
    """A user shortlist; not part of the rebuildable cache."""

    __tablename__ = "shortlists"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class ShortlistMember(Base):
    """Membership row for a shortlist."""

    __tablename__ = "shortlist_members"

    shortlist_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("shortlists.id", ondelete="CASCADE"), primary_key=True
    )
    player_uid: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    added_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    note: Mapped[str | None] = mapped_column(Text)


class ComparisonPreset(Base):
    """A saved comparison configuration."""

    __tablename__ = "comparison_presets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    player_uids_json: Mapped[list[int]] = mapped_column(JSON, nullable=False, default=list)
    weights_json: Mapped[dict[str, float]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    # Optional extra context captured with the preset so it can be restored
    # exactly (Task 3B.3): the role profile used for scoring, and the save
    # import the players came from.  Both are loosely coupled strings: the
    # preset must stay loadable if the role list or the import changes.
    role_profile: Mapped[str | None] = mapped_column(String(64))
    save_import_id: Mapped[str | None] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class RoleProfile(Base):
    """A role definition and its attribute weights, with provenance."""

    __tablename__ = "role_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    code: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    weights_json: Mapped[dict[str, float]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    source: Mapped[str | None] = mapped_column(String(255))
    license: Mapped[str | None] = mapped_column(String(64))
    builtin: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class CustomWeights(Base):
    """A user-defined weighting set."""

    __tablename__ = "custom_weights"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    scope: Mapped[str] = mapped_column(String(64), nullable=False)
    weights_json: Mapped[dict[str, float]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    __table_args__ = (
        UniqueConstraint("name", "scope", name="uq_custom_weights_name_scope"),
    )


ALL_TABLES = (
    SaveImport.__table__,
    Player.__table__,
    Nation.__table__,
    Club.__table__,
    SavePlayerSnapshot.__table__,
    FieldQuality.__table__,
    Shortlist.__table__,
    ShortlistMember.__table__,
    ComparisonPreset.__table__,
    RoleProfile.__table__,
    CustomWeights.__table__,
    FieldVerification.__table__,
)
