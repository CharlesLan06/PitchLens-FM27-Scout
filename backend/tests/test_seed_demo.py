"""The desktop demo seed must use the same nation-mapping path as real imports."""

from __future__ import annotations

import json
import sqlite3
import subprocess
import sys
from pathlib import Path

from pitchlens_backend.schemas.player import ATTRIBUTE_GROUPS

REPO_ROOT = Path(__file__).resolve().parents[2]
SEED = REPO_ROOT / "apps" / "desktop" / "scripts" / "seed_demo_db.py"


def test_demo_seed_uses_shared_nation_mapping(tmp_path: Path) -> None:
    db = tmp_path / "demo.db"
    result = subprocess.run(
        [sys.executable, str(SEED), "--db", str(db)],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
    )
    assert result.returncode == 0, result.stderr

    with sqlite3.connect(db) as connection:
        named, total = connection.execute(
            "SELECT SUM(name IS NOT NULL), COUNT(*) FROM nations"
        ).fetchone()
        assert (named, total) == (12, 13)

        per_nation, aggregate = connection.execute(
            "SELECT "
            "SUM(entity_type='nation' AND entity_uid!='*' AND field_name='name'), "
            "SUM(entity_type='nation' AND entity_uid='*') "
            "FROM field_quality WHERE save_import_id='demo-known-import'"
        ).fetchone()
        assert (per_nation, aggregate) == (13, 3)

        registry = dict(
            connection.execute(
                "SELECT status, COUNT(*) FROM field_quality "
                "WHERE save_import_id='demo-known-import' AND entity_uid='*' "
                "GROUP BY status"
            ).fetchall()
        )
        assert registry == {
            "verified": 61,
            "unconfirmed": 24,
            "not_applicable": 1,
        }

        raw_attributes = connection.execute(
            "SELECT attributes_json FROM save_player_snapshots "
            "WHERE save_import_id='demo-known-import' AND player_uid=900001"
        ).fetchone()[0]
        attributes = json.loads(raw_attributes)
        assert set(attributes) == set(ATTRIBUTE_GROUPS)
        assert sum(len(group) for group in attributes.values()) == 52
        assert all(
            len(attributes[group]) == len(names)
            for group, names in ATTRIBUTE_GROUPS.items()
        )
