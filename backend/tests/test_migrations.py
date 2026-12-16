"""Alembic must be able to build the whole schema from an empty database."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from alembic import command

from pitchlens_backend.cli import alembic_config
from pitchlens_backend.database.session import sqlite_url_for_path

EXPECTED_TABLES = {
    "save_imports",
    "players",
    "save_player_snapshots",
    "clubs",
    "nations",
    "field_quality",
    "shortlists",
    "shortlist_members",
    "comparison_presets",
    "role_profiles",
    "custom_weights",
    "schema_migrations",
}


def test_upgrade_builds_schema_and_indexes(tmp_path: Path, monkeypatch):
    database = tmp_path / "migrated.db"
    monkeypatch.setenv("PITCHLENS_DATABASE_URL", sqlite_url_for_path(database))
    command.upgrade(alembic_config(database), "head")

    with sqlite3.connect(database) as connection:
        tables = {
            row[0]
            for row in connection.execute("select name from sqlite_master where type='table'")
        }
        assert EXPECTED_TABLES <= tables
        assert connection.execute("select version_num from schema_migrations").fetchone() == (
            "c4e8a1f2d6b0",
        )

        preset_columns = {
            row[1] for row in connection.execute("pragma table_info('comparison_presets')")
        }
        assert {"role_profile", "save_import_id"} <= preset_columns
        snapshot_columns = {
            row[1] for row in connection.execute("pragma table_info('save_player_snapshots')")
        }
        assert "contract_end_date" in snapshot_columns
        nullable = {
            row[1]: row[3]
            for row in connection.execute("pragma table_info('save_player_snapshots')")
        }
        assert nullable["contract_end_date"] == 0  # notnull=0 -> nullable

        snapshot_indexes = {
            row[1]
            for row in connection.execute("pragma index_list('save_player_snapshots')")
        }
        assert {
            "ix_save_player_snapshots_import_age",
            "ix_save_player_snapshots_import_ca",
            "ix_save_player_snapshots_import_pa",
            "ix_save_player_snapshots_import_club_uid",
            "ix_save_player_snapshots_import_primary_position",
            "ix_save_player_snapshots_import_position_group",
        } <= snapshot_indexes
        unique_indexes = {
            row[1]
            for row in connection.execute("pragma index_list('save_player_snapshots')")
            if row[2] == 1
        }
        assert "ux_save_player_snapshots_import_player" in unique_indexes

        partial_sql = connection.execute(
            "select sql from sqlite_master where name='ux_save_imports_ready_hash'"
        ).fetchone()[0]
        assert "status = 'ready'" in partial_sql


def test_upgrade_is_idempotent(tmp_path: Path, monkeypatch):
    database = tmp_path / "migrated.db"
    monkeypatch.setenv("PITCHLENS_DATABASE_URL", sqlite_url_for_path(database))
    config = alembic_config(database)
    command.upgrade(config, "head")
    command.upgrade(config, "head")
    with sqlite3.connect(database) as connection:
        assert connection.execute("select count(*) from schema_migrations").fetchone()[0] == 1
