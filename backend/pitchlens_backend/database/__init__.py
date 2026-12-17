"""Database layer: declarative models, engine/session helpers, Alembic target."""

from __future__ import annotations

from .base import Base
from .models import (
    ALL_TABLES,
    Club,
    ComparisonPreset,
    CustomWeights,
    FieldQuality,
    FieldVerification,
    Nation,
    Player,
    RoleProfile,
    SaveImport,
    SavePlayerSnapshot,
    Shortlist,
    ShortlistMember,
)
from .session import (
    create_db_engine,
    create_session_factory,
    engine_and_factory,
    sqlite_url_for_path,
)

__all__ = [
    "ALL_TABLES",
    "Base",
    "Club",
    "ComparisonPreset",
    "CustomWeights",
    "FieldQuality",
    "FieldVerification",
    "Nation",
    "Player",
    "RoleProfile",
    "SaveImport",
    "SavePlayerSnapshot",
    "Shortlist",
    "ShortlistMember",
    "create_db_engine",
    "create_session_factory",
    "engine_and_factory",
    "sqlite_url_for_path",
]
