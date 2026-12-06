"""Shared pytest fixtures for the PitchLens backend."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from pitchlens_backend.database import models  # noqa: E402,F401  (register tables)
from pitchlens_backend.database.base import Base  # noqa: E402
from pitchlens_backend.database.session import (  # noqa: E402
    create_db_engine,
    create_session_factory,
    sqlite_url_for_path,
)
from pitchlens_backend.services.import_service import ImportConfig, ImportService  # noqa: E402

FIXTURES = Path(__file__).resolve().parent / "fixtures"
SYNTHETIC_SAVE = FIXTURES / "fm26_synthetic_career.fm"
METADATA_ONLY_SAVE = FIXTURES / "fm27_metadata_only.fm"
REAL_SAVE = Path(
    os.environ.get(
        "PITCHLENS_REAL_SAVE",
        str(Path(__file__).resolve().parent / "poc_parser" / "tmp_saves" / "real-save.fm"),
    )
)


@pytest.fixture
def engine(tmp_path: Path):
    database = tmp_path / "test.db"
    db_engine = create_db_engine(sqlite_url_for_path(database))
    Base.metadata.create_all(db_engine)
    yield db_engine
    db_engine.dispose()


@pytest.fixture
def session_factory(engine):
    return create_session_factory(engine)


@pytest.fixture
def service(engine, tmp_path: Path):
    return ImportService(
        create_session_factory(engine),
        config=ImportConfig(chunk_size=2, temp_root=tmp_path / "temp"),
    )


@pytest.fixture
def synthetic_save() -> Path:
    assert SYNTHETIC_SAVE.is_file(), f"missing fixture: {SYNTHETIC_SAVE}"
    return SYNTHETIC_SAVE


@pytest.fixture
def metadata_only_save() -> Path:
    assert METADATA_ONLY_SAVE.is_file(), f"missing fixture: {METADATA_ONLY_SAVE}"
    return METADATA_ONLY_SAVE


@pytest.fixture
def real_save() -> Path:
    if not REAL_SAVE.is_file():
        pytest.skip(f"real save not available: {REAL_SAVE}")
    return REAL_SAVE


# -- Task 2B: seeded RPC databases (no save file involved) ------------------


@pytest.fixture
def rpc_app(tmp_path: Path):
    from rpc_support import make_app

    app = make_app(tmp_path)
    yield app
    app.close()


@pytest.fixture
def rpc_app_named(tmp_path: Path):
    from rpc_support import make_app

    app = make_app(tmp_path, named_nations=True)
    yield app
    app.close()
