"""SQLite engine and session construction.

The backend targets SQLite only.  Pragmas are applied on every new DBAPI
connection:

* ``foreign_keys=ON`` makes cascades and the import's FK dependencies real;
* ``journal_mode=WAL`` keeps readers from blocking the writer;
* ``synchronous=NORMAL`` is the standard WAL durability/speed trade-off;
* ``busy_timeout`` avoids spurious "database is locked" failures during import.

The import service itself uses one transaction and Core inserts; it never loads
ORM entities into a session identity map.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker


def sqlite_url_for_path(path: str | Path) -> str:
    """Return a SQLAlchemy SQLite URL for a filesystem path."""
    resolved = Path(path).expanduser().resolve()
    return f"sqlite:///{resolved.as_posix()}"


def is_sqlite_url(url: str) -> bool:
    return url.startswith("sqlite:")


def create_db_engine(url: str, *, echo: bool = False) -> Engine:
    """Create an engine with PitchLens' SQLite pragmas configured."""
    if not is_sqlite_url(url):
        raise ValueError(f"PitchLens only supports SQLite, got {url!r}")
    engine = create_engine(
        url,
        echo=echo,
        future=True,
        connect_args={"check_same_thread": False, "timeout": 30},
    )
    event.listen(engine, "connect", _configure_sqlite)
    return engine


def _configure_sqlite(dbapi_connection: Any, _connection_record: Any) -> None:
    if not isinstance(dbapi_connection, sqlite3.Connection):
        return
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=30000")
        try:
            cursor.execute("PRAGMA journal_mode=WAL")
        except sqlite3.OperationalError:
            # In-memory databases cannot switch journal modes; that is fine.
            pass
        cursor.execute("PRAGMA synchronous=NORMAL")
    finally:
        cursor.close()


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Create a session factory suitable for short service transactions."""
    return sessionmaker(
        bind=engine,
        class_=Session,
        expire_on_commit=False,
        autoflush=False,
        future=True,
    )


def engine_and_factory(
    url: str, *, echo: bool = False
) -> tuple[Engine, sessionmaker[Session]]:
    engine = create_db_engine(url, echo=echo)
    return engine, create_session_factory(engine)
