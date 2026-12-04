"""Synthetic save builders for the FM27 parser POC.

These builders never touch a real save. They write small, deliberately fake FM files into a
caller-supplied directory so the POC and its error-handling tests can run without a real
Football Manager 27 save on the machine.

Provenance:
  * The container format and the FM27 metadata layout recipes come from the upstream fmsave
    test fixtures (MIT, https://github.com/rhiever/fmsave), vendored under ``upstream_fixtures``.
  * ``build_fm26_career`` uses the upstream synthetic career fixture (4 players, 3 clubs).
    That save is FM26, not FM27: it exercises fmsave's player/attribute/contract decode paths
    end to end, and every report labels it "模拟数据测试 / simulated".

Nothing in this module imports fmsave, so a wrong offset inside fmsave cannot hide here.
"""

from __future__ import annotations

import os
import struct
import sys
import types
from pathlib import Path

FIXTURES = Path(__file__).resolve().parent / "upstream_fixtures"


def _ensure_fixture_package() -> None:
    """Expose ``upstream_fixtures`` as the package ``tests.fixtures`` that career.py expects."""
    if "tests.fixtures" in sys.modules:
        return
    for name in ("tests", "tests.fixtures"):
        module = types.ModuleType(name)
        module.__path__ = [str(FIXTURES)]
        module.__package__ = name
        sys.modules[name] = module


def _container():
    _ensure_fixture_package()
    from tests.fixtures import container  # noqa: PLC0415 - deliberately late

    return container


def _fm27_summary(c, version: str, managers: int = 1) -> bytes:
    """An FM27 ``save_game_summary`` body, same recipe as the upstream fixtures."""
    payload = c.length_prefixed("EXAMPLE,SETUP") + c.length_prefixed(version)
    payload += struct.pack("<I", 1) + c.length_prefixed("Example Division")
    payload += bytes(7) + bytes((managers,))
    for index in range(managers):
        payload += c.length_prefixed(f"Manager Example {index}")
        payload += c.length_prefixed(f"Club Example {index}")
        payload += struct.pack("<I", 5100 + index)
    payload += c.packed_date(61, 2031, 12)
    return c.section_body(".dat", 31, payload)


def _fm27_game_info(c, build_number: int) -> bytes:
    return c.game_info_body(
        db_version="26.2.0+0",
        build_numbers=(2329565, build_number, build_number),
        schema=47,
        game_date_offset=167 + 7,
        late_build_number_offset=167 + 215,
        migration_names=("EXAMPLE_PATCH_fm27",),
        filenames=(),
    )


def build_fm27_metadata(
    path: Path,
    *,
    build: str = "27.0.0+2486695",
    build_number: int = 2486695,
    extra_sections: tuple = (),
) -> Path:
    """A metadata-only FM27 container: summary + game_info, optionally extra sections.

    It opens as FM27 and reports the requested build, but it has no ``game_db`` section, so
    any table reader fails with CorruptSaveError. That makes it a safe fixture for the
    "opens, but is incomplete" and "unverified build" cases.
    """
    c = _container()
    sections = [
        c.SectionFrame("save_game_summary", _fm27_summary(c, build)),
        c.SectionFrame("game_info", _fm27_game_info(c, build_number)),
        *extra_sections,
    ]
    fragment = c.build_container_fragment(sections)
    path.parent.mkdir(parents=True, exist_ok=True)
    fragment.write(path)
    return path


def build_fm27_with_large_section(path: Path, *, gap_mb: int = 64) -> Path:
    """An FM27 metadata container carrying a large decompressed section.

    Used to show that ``open()`` reads only the header and directory: a big decompressed
    payload does not inflate opening memory. Not a large real save.

    The payload must not be trivially compressible: fmsave rejects parts whose decompressed
    size exceeds 64x (32x overall), so zeros would be treated as a damaged save rather than
    exercising open-time memory. Random bytes keep the ratio near 1.
    """
    c = _container()
    payload = os.urandom(gap_mb * 1024 * 1024)
    section = c.SectionFrame("memory_pools", c.section_body(".dat", 3, payload))
    return build_fm27_metadata(path, extra_sections=(section,))


def build_unsupported_version(path: Path) -> Path:
    """A save whose summary claims an unsupported game version (FM25)."""
    return build_fm27_metadata(path, build="25.3.0+1234567", build_number=1234567)


def build_unverified_fm27(path: Path) -> Path:
    """An FM27 build fmsave has no registered layout for."""
    return build_fm27_metadata(path, build="27.1.0+3000001", build_number=3000001)


def build_fm26_career(path: Path) -> Path:
    """The upstream synthetic FM26 career save (4 players, 3 clubs). FM26, not FM27."""
    _ensure_fixture_package()
    from tests.fixtures.career import career_fragment  # noqa: PLC0415 - deliberately late

    path.parent.mkdir(parents=True, exist_ok=True)
    career_fragment().write(path)
    return path
