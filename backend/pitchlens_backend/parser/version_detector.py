"""Save version detection and support-tier policy.

Detection reads only save metadata (no tables), so it is cheap enough to run
before any expensive decoding.  The policy is deliberately conservative:

* a build in fmsave's known-build set is ``supported``;
* an unknown FM27 build is ``experimental`` (Gate 1: 27.1.1+2511875);
* any other unknown build is ``unsupported`` and the import is refused.

``unverified_fields`` lists the canonical fields whose meaning fmsave marks
unconfirmed for the detected game.  It is populated even for supported builds
because CA/PA remain unconfirmed until the separate sampling task.
"""

from __future__ import annotations

import warnings as warnings_module
from dataclasses import dataclass
from datetime import date

import fmsave

from ..schemas.enums import FieldStatus, SupportTier
from .errors import UnsupportedSaveVersionError, VersionDetectionError
from .mapping import ALL_FIELD_SPECS


@dataclass(frozen=True)
class VersionInfo:
    """Version metadata plus the fields that are not verified."""

    game: str
    build: str | None
    build_number: int | None
    known_build: bool
    db_version: str | None
    game_date: date | None
    save_name: str | None
    sections: int
    support_tier: SupportTier
    unverified_fields: tuple[str, ...]
    warnings: tuple[str, ...] = ()

    @property
    def is_experimental(self) -> bool:
        return self.support_tier is SupportTier.EXPERIMENTAL

    @property
    def is_supported(self) -> bool:
        return self.support_tier is SupportTier.SUPPORTED


def support_tier_for(game: str, build: str | None, known_build: bool) -> SupportTier:
    """Apply the Gate 1 build policy."""
    if known_build:
        return SupportTier.SUPPORTED
    if game.upper() == "FM27":
        return SupportTier.EXPERIMENTAL
    return SupportTier.UNSUPPORTED


def unverified_field_names() -> tuple[str, ...]:
    """Canonical fields whose fmsave meaning is unconfirmed or unregistered."""
    names: list[str] = []
    for spec in ALL_FIELD_SPECS:
        if spec.registry_status() in (FieldStatus.UNCONFIRMED, FieldStatus.MISSING):
            # MISSING here means "no fmsave path"; it is still not verified.
            if spec.registry_status() is FieldStatus.MISSING and not spec.paths:
                continue
            names.append(spec.full_name)
    return tuple(sorted(names))


def detect_save_version(
    save: fmsave.Save, *, open_warnings: tuple[str, ...] = ()
) -> VersionInfo:
    """Build a :class:`VersionInfo` from an already-open save (metadata only)."""
    try:
        info = save.info
    except (fmsave.SaveClosedError, fmsave.SaveChangedError) as exc:
        raise VersionDetectionError(f"cannot read save metadata: {exc}") from exc

    game = str(info.game)
    build = info.build
    known_build = bool(info.known_build)
    tier = support_tier_for(game, build, known_build)
    try:
        sections = len(info.sections)
    except TypeError:
        sections = 0

    return VersionInfo(
        game=game,
        build=build,
        build_number=info.build_number,
        known_build=known_build,
        db_version=info.db_version,
        game_date=info.game_date,
        save_name=info.save_name,
        sections=sections,
        support_tier=tier,
        unverified_fields=unverified_field_names(),
        warnings=open_warnings,
    )


def detect_file_version(path: str | object) -> VersionInfo:
    """Open ``path`` read-only, detect its version, and close it again."""
    captured: list[str] = []
    try:
        with warnings_module.catch_warnings(record=True) as caught:
            warnings_module.simplefilter("always")
            save = fmsave.open(path)
            warnings_module.simplefilter("default")
    except fmsave.UnsupportedGameError as exc:
        raise UnsupportedSaveVersionError(str(exc)) from exc
    except (fmsave.NotAFmSaveError, fmsave.CorruptSaveError) as exc:
        raise VersionDetectionError(f"not a readable FM save: {exc}") from exc
    except fmsave.SaveChangedError as exc:
        raise VersionDetectionError(f"save changed while opening: {exc}") from exc

    for entry in caught:
        captured.append(f"{entry.category.__name__}: {entry.message}")

    try:
        version = detect_save_version(save, open_warnings=tuple(captured))
    finally:
        save.close()

    if version.support_tier is SupportTier.UNSUPPORTED:
        raise UnsupportedSaveVersionError(
            f"{version.game} build {version.build or 'unknown'} is not supported; "
            "only known builds and experimental FM27 builds may be imported",
            game=version.game,
            build=version.build,
        )
    return version
