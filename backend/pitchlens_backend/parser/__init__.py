"""Version adapter layer around fmsave.

Only this package imports fmsave.  Everything above it consumes PitchLens
schemas and domain errors.
"""

from __future__ import annotations

from .errors import (
    ImportFailedError,
    PitchLensError,
    SaveChangedDuringCopyError,
    SaveCopyError,
    SaveNotFoundError,
    SectionDecodeError,
    UnsupportedSaveVersionError,
    VersionDetectionError,
)
from .fmsave_adapter import ADAPTER_VERSION, CoverageTracker, FieldEvidence, FmSaveAdapter
from .mapping import (
    ALL_FIELD_SPECS,
    CLUB_FIELD_SPECS,
    GATE1_ATTRIBUTE_FIELDS,
    NATION_FIELD_SPECS,
    NOT_APPLICABLE_FIELDS,
    PLAYER_FIELD_SPECS,
    FieldSpec,
)
from .version_detector import VersionInfo, detect_file_version, detect_save_version

__all__ = [
    "ADAPTER_VERSION",
    "ALL_FIELD_SPECS",
    "CLUB_FIELD_SPECS",
    "CoverageTracker",
    "FieldEvidence",
    "FieldSpec",
    "FmSaveAdapter",
    "GATE1_ATTRIBUTE_FIELDS",
    "ImportFailedError",
    "NATION_FIELD_SPECS",
    "NOT_APPLICABLE_FIELDS",
    "PLAYER_FIELD_SPECS",
    "PitchLensError",
    "SaveChangedDuringCopyError",
    "SaveCopyError",
    "SaveNotFoundError",
    "SectionDecodeError",
    "UnsupportedSaveVersionError",
    "VersionDetectionError",
    "VersionInfo",
    "detect_file_version",
    "detect_save_version",
]
