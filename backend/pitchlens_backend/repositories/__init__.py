"""Data-access layer.

Every database write in the RPC surface goes through one of these repositories.
Handlers stay free of SQL so the persistence policy is auditable in one place.
"""

from .base import Repository
from .club_repository import ClubRepository
from .comparison_preset_repository import ComparisonPresetRepository
from .errors import ConflictError, RecordNotFoundError, RepositoryError
from .player_repository import PlayerRepository
from .save_repository import SaveRepository
from .shortlist_repository import ShortlistRepository

__all__ = [
    "ClubRepository",
    "ComparisonPresetRepository",
    "ConflictError",
    "PlayerRepository",
    "RecordNotFoundError",
    "Repository",
    "RepositoryError",
    "SaveRepository",
    "ShortlistRepository",
]
