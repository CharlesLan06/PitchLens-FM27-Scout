"""Domain errors raised by the PitchLens parser and import service.

These exceptions deliberately hide fmsave implementation types from callers
above the adapter layer.  The original exception is chained for logs but is not
part of the public API.
"""

from __future__ import annotations


class PitchLensError(Exception):
    """Base class for expected PitchLens failures."""


class SaveNotFoundError(PitchLensError):
    """The requested save path does not exist or is not a regular file."""


class SaveCopyError(PitchLensError):
    """The save could not be copied into the controlled temporary directory."""


class SaveChangedDuringCopyError(PitchLensError):
    """The source hash changed between hashing and copying.

    The import aborts rather than parse a torn or concurrently modified save.
    """


class VersionDetectionError(PitchLensError):
    """The save opened but its version metadata could not be read."""


class UnsupportedSaveVersionError(PitchLensError):
    """The game/build is outside the supported or experimental import policy."""

    def __init__(self, message: str, *, game: str | None = None, build: str | None = None):
        super().__init__(message)
        self.game = game
        self.build = build


class SectionDecodeError(PitchLensError):
    """A required save section could not be fully decoded."""

    def __init__(self, section: str, message: str):
        super().__init__(f"failed to decode section {section!r}: {message}")
        self.section = section
        self.detail = message


class ImportFailedError(PitchLensError):
    """An import failed and a ``failed`` row was recorded.

    ``import_id`` points at the failed ``save_imports`` row so callers can load
    the exact error and per-field evidence.
    """

    def __init__(self, import_id: str, message: str):
        super().__init__(message)
        self.import_id = import_id


class ImportCancelledError(PitchLensError):
    """The caller cancelled the import before it committed.

    The partial transaction is rolled back and the import is recorded as
    ``failed`` with a ``cancelled`` marker in its error message, so a cancelled
    import can never be mistaken for a ready one.
    """

    def __init__(self, message: str = "import cancelled by caller"):
        super().__init__(message)
