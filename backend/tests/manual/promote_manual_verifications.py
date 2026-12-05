"""One-off maintenance: apply the manual CA/PA verification to an existing import.

The import service applies ``services/field_validation.py`` at import time.  This
script repeats the same promotion in place for the already imported ``real.db``
so the import id and the measured benchmark rows stay valid.

Run from ``backend/``::

    .venv\\Scripts\\python.exe tests\\manual\\promote_manual_verifications.py
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from pitchlens_backend.services.field_validation import (  # noqa: E402
    MANUAL_VERIFICATIONS,
    REFERENCE,
    manual_note,
)

DEFAULT_DB = BACKEND_ROOT / "var" / "real.db"


def _latest_ready(connection: sqlite3.Connection):
    return connection.execute(
        """
        SELECT id, game_version, build, quality_json
        FROM save_imports
        WHERE status = 'ready'
        ORDER BY completed_at DESC
        LIMIT 1
        """
    ).fetchone()


def promote(db_path: Path) -> dict[str, int]:
    if not db_path.exists():
        raise SystemExit(f"database not found: {db_path}")

    connection = sqlite3.connect(str(db_path))
    connection.row_factory = sqlite3.Row
    try:
        row = _latest_ready(connection)
        if row is None:
            raise SystemExit("no ready import found")
        game, build = row["game_version"], row["build"]
        targets = [
            item
            for item in MANUAL_VERIFICATIONS
            if item.game == game and item.build == build
        ]
        if not targets:
            raise SystemExit(
                f"no manual verification registered for game={game!r} build={build!r}"
            )

        promoted = 0
        for item in targets:
            note = manual_note(item.field_name, game=game, build=build) or item.note
            cursor = connection.execute(
                """
                UPDATE field_quality
                SET status = 'verified',
                    note = COALESCE(note || '; ', '') || ?
                WHERE save_import_id = ?
                  AND entity_type = 'player'
                  AND entity_uid = '*'
                  AND field_name = ?
                  AND status = 'unconfirmed'
                """,
                (note, row["id"], item.field_name),
            )
            promoted += cursor.rowcount

        counts = {
            status: count
            for status, count in connection.execute(
                """
                SELECT status, COUNT(*)
                FROM field_quality
                WHERE save_import_id = ?
                GROUP BY status
                """,
                (row["id"],),
            ).fetchall()
        }
        quality = json.loads(row["quality_json"] or "{}")
        quality.update(
            {
                name: counts.get(name, 0)
                for name in ("verified", "unconfirmed", "missing", "not_applicable")
            }
        )
        connection.execute(
            "UPDATE save_imports SET quality_json = ? WHERE id = ?",
            (json.dumps(quality), row["id"]),
        )
        connection.commit()
        result = {"promoted": promoted, "import_id": row["id"]}
        result.update(
            {name: counts.get(name, 0) for name in quality if isinstance(quality[name], int)}
        )
        return result
    finally:
        connection.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    args = parser.parse_args(argv)
    result = promote(args.db)
    print(f"import {result['import_id']}")
    print(f"promoted rows: {result['promoted']}")
    print(
        "quality: verified={verified} unconfirmed={unconfirmed} "
        "missing={missing} not_applicable={not_applicable}".format(**result)
    )
    print(f"reference: {REFERENCE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
