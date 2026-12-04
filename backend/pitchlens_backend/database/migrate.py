"""Alembic configuration shared by the CLI, the RPC server and packaging.

The migration scripts live at ``backend/alembic`` next to the ``backend/alembic.ini``
file, outside the importable package.  When PitchLens is frozen with PyInstaller
(Task 4, onedir) that directory sits in ``sys._MEIPASS`` instead of next to
``pitchlens_backend``, so every caller resolves the paths through
:func:`alembic_root`.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config as AlembicConfig

from .session import sqlite_url_for_path

PACKAGE_ROOT = Path(__file__).resolve().parents[2]


def alembic_root() -> Path:
    """Directory containing ``alembic.ini`` and ``alembic/``."""
    if getattr(sys, "frozen", False):
        bundle = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        return bundle
    return PACKAGE_ROOT


def alembic_config(
    db_path: str | Path,
    *,
    ini_path: str | Path | None = None,
    script_dir: str | Path | None = None,
) -> AlembicConfig:
    root = alembic_root()
    ini = Path(ini_path) if ini_path is not None else root / "alembic.ini"
    script_location = (
        Path(script_dir) if script_dir is not None else root / "alembic"
    )
    if not ini.is_file():
        raise FileNotFoundError(
            f"alembic.ini not found at {ini}; the backend bundle is incomplete"
        )
    if not script_location.is_dir():
        raise FileNotFoundError(
            f"alembic script directory not found at {script_location}"
        )
    cfg = AlembicConfig(str(ini))
    cfg.set_main_option("script_location", str(script_location))
    cfg.set_main_option("sqlalchemy.url", sqlite_url_for_path(Path(db_path)))
    return cfg


def upgrade_database(db_path: str | Path) -> Path:
    """Run all Alembic migrations (idempotent).  Returns the resolved path."""
    resolved = Path(db_path).expanduser().resolve()
    resolved.parent.mkdir(parents=True, exist_ok=True)
    # env.py prefers this variable, which keeps the running process consistent
    # even when a caller supplies a relative path.
    os.environ["PITCHLENS_DATABASE_URL"] = sqlite_url_for_path(resolved)
    command.upgrade(alembic_config(resolved), "head")
    return resolved


__all__ = ["PACKAGE_ROOT", "alembic_config", "alembic_root", "upgrade_database"]
