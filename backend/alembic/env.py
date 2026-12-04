"""Alembic environment for PitchLens.

The database URL comes from ``PITCHLENS_DATABASE_URL`` when set (the CLI and
tests set it), otherwise from ``alembic.ini``.  ``schema_migrations`` is the
version table, matching the Task 2A table contract.
"""

from __future__ import annotations

import os

from alembic import context
from sqlalchemy import pool

from pitchlens_backend.database import models  # noqa: F401  (register tables)
from pitchlens_backend.database.base import Base
from pitchlens_backend.database.session import create_db_engine

config = context.config
target_metadata = Base.metadata


def _database_url() -> str:
    return os.environ.get("PITCHLENS_DATABASE_URL") or config.get_main_option(
        "sqlalchemy.url"
    )


def _configure(**kwargs: object) -> None:
    context.configure(
        target_metadata=target_metadata,
        compare_type=True,
        compare_server_default=True,
        render_as_batch=True,
        version_table="schema_migrations",
        **kwargs,
    )


def run_migrations_offline() -> None:
    """Emit SQL without connecting to a database."""
    _configure(
        url=_database_url(),
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations against a live SQLite database."""
    engine = create_db_engine(_database_url())
    with engine.connect() as connection:
        _configure(connection=connection)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
