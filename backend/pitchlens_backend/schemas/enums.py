"""Shared enumerations for the PitchLens data contract.

The persisted database stores the string values of these enums in ``VARCHAR``
columns with ``CHECK`` constraints.  Keeping the values stable is part of the
schema contract; add new members only through an Alembic migration.
"""

from __future__ import annotations

from enum import StrEnum


class FieldStatus(StrEnum):
    """Quality state of a single field in an imported save.

    ``not_applicable`` is deliberately distinct from ``missing``: a field is
    not applicable when the game/database format does not publish a meaningful
    value for it (for example FM27's ``potential_range_code``).  Consumers must
    not render an ``unconfirmed`` field as verified.
    """

    VERIFIED = "verified"
    UNCONFIRMED = "unconfirmed"
    MISSING = "missing"
    NOT_APPLICABLE = "not_applicable"


class ImportStatus(StrEnum):
    """Lifecycle state of a save import."""

    RUNNING = "running"
    READY = "ready"
    FAILED = "failed"


class EntityType(StrEnum):
    """Entity kind used by the per-field quality table."""

    PLAYER = "player"
    CLUB = "club"
    NATION = "nation"
    SECTION = "section"


class SupportTier(StrEnum):
    """How much confidence fmsave's layout coverage gives a save build."""

    SUPPORTED = "supported"
    EXPERIMENTAL = "experimental"
    UNSUPPORTED = "unsupported"


class PositionGroup(StrEnum):
    """Coarse position grouping used for filtering."""

    GOALKEEPER = "goalkeeper"
    DEFENDER = "defender"
    MIDFIELDER = "midfielder"
    ATTACKER = "attacker"
    UNKNOWN = "unknown"
