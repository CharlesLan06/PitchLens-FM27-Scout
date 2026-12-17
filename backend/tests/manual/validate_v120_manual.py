"""Fill save-side evidence for the 17-player v1.2.0 manual comparison.

The user supplies the in-game value in ``game_value``.  This helper reads the
already-imported PitchLens database in SQLite read-only mode, resolves each
sample by its internal ``player_uid`` and fills ``save_value`` plus the
comparison columns.  It never edits the database or the original FM save.

Run from ``backend/``::

    .venv\\Scripts\\python.exe tests\\manual\\validate_v120_manual.py --write

The default input is ``docs/audits/v1.2.0_manual_validation.csv``.  Use
``--input`` and ``--output`` to migrate an older template layout once; the
output always uses the canonical header.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import sqlite3
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[2]
ROOT = BACKEND_ROOT.parent
DEFAULT_DB = BACKEND_ROOT / "var" / "real.db"
DEFAULT_CSV = ROOT / "docs" / "audits" / "v1.2.0_manual_validation.csv"
TARGET_BUILD = "27.1.1+2511875"

CANONICAL_COLUMNS = (
    "sample_slot",
    "player_uid",
    "player_name",
    "field",
    "build",
    "save_value",
    "game_value",
    "conclusion",
    "reviewer",
    "reviewed_at",
    "notes",
)

# CSV field name -> (canonical quality field, value read from the save)
FIELDS = ("contract.wage", "contract.start", "club", "unique_id", "age")
DATE_FORMATS = ("%Y-%m-%d", "%Y/%m/%d")


@dataclass
class SampleRow:
    slot: str
    player_uid: str
    name: str
    field: str
    build: str
    save_value: str = ""
    game_value: str = ""
    conclusion: str = ""
    reviewer: str = ""
    reviewed_at: str = ""
    notes: str = ""


def _field_from_row(row: dict[str, str]) -> str:
    # Current evidence file already has the canonical layout.
    if row.get("player_uid"):
        return row.get("field", "").strip()
    # Migrate the original template layout, whose rows had one extra comma and
    # therefore shifted field/build/save_value one column to the right.
    shifted = row.get("build", "").strip()
    return shifted if shifted in FIELDS else row.get("field", "").strip()


def load_samples(path: Path) -> list[SampleRow]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        raw_rows = list(reader)

    samples: list[SampleRow] = []
    for row in raw_rows:
        field_name = _field_from_row(row)
        if field_name not in FIELDS:
            raise ValueError(f"unknown field in {path.name}: {field_name!r}")
        if row.get("player_uid"):
            build = row.get("build", "").strip()
            player_uid = row.get("player_uid", "").strip()
            name = row.get("player_name", "").strip()
        else:
            build = row.get("save_value", "").strip()
            player_uid = row.get("player_id", "").strip()
            name = row.get("name", "").strip()
        samples.append(
            SampleRow(
                slot=row.get("sample_slot", "").strip(),
                player_uid=player_uid,
                name=name,
                field=field_name,
                build=build,
                save_value=row.get("save_value", "").strip(),
                game_value=row.get("game_value", "").strip(),
                conclusion=row.get("conclusion", "").strip(),
                reviewer=row.get("reviewer", "").strip(),
                reviewed_at=row.get("reviewed_at", "").strip(),
                notes=row.get("notes", "").strip(),
            )
        )
    return samples


def _parse_date(value: str) -> dt.date | None:
    for fmt in DATE_FORMATS:
        try:
            return dt.datetime.strptime(value.strip(), fmt).date()
        except ValueError:
            continue
    return None


def _compare(field_name: str, save_value: str, game_value: str) -> tuple[str, str]:
    """Return (conclusion, auto-note) without hiding formatting differences."""
    if not save_value or not game_value:
        return "待核对", "缺少存档值或游戏值"
    if save_value == game_value:
        return "一致", ""
    if field_name == "contract.start":
        saved_date = _parse_date(save_value)
        game_date = _parse_date(game_value)
        if saved_date is not None and game_date == saved_date:
            return "一致", "日期格式不同，归一为同一日历日（YYYY-MM-DD）"
    if field_name == "age":
        # The raw values stay recorded as a mismatch.  Promotion is based on
        # the user's review of the time gap between the test save and the save
        # used for the in-game check, not on pretending the values were equal.
        return "不一致", (
            f"游戏值 {game_value} 与存档值 {save_value} 不同；用户确认是测试存档与"
            "游戏存档的时间差所致，接受该差异并批准按人工对拍升级（2026-12-17）"
        )
    return "不一致", f"游戏值 {game_value} 与存档值 {save_value} 不同；未升级该字段"


def _read_save(
    connection: sqlite3.Connection,
    *,
    build: str,
    player_uids: list[int],
) -> tuple[str, str, dict[int, dict[str, Any]]]:
    connection.row_factory = sqlite3.Row
    imported = connection.execute(
        """
        SELECT id, game_version, build
        FROM save_imports
        WHERE status = 'ready' AND build = ?
        ORDER BY completed_at DESC
        LIMIT 1
        """,
        (build,),
    ).fetchone()
    if imported is None:
        raise RuntimeError(f"no ready import for build {build!r}")

    placeholders = ",".join("?" for _ in player_uids)
    samples: dict[int, dict[str, Any]] = {}
    for row in connection.execute(
        f"""
        SELECT p.player_uid, p.unique_id, p.name,
               s.age, s.club_name, s.contract_json
        FROM players p
        JOIN save_player_snapshots s ON s.player_uid = p.player_uid
        WHERE s.save_import_id = ? AND p.player_uid IN ({placeholders})
        """,
        (imported["id"], *player_uids),
    ):
        contract = json.loads(row["contract_json"] or "{}") or {}
        samples[int(row["player_uid"])] = {
            "name": row["name"],
            "age": row["age"],
            "club": row["club_name"],
            "unique_id": row["unique_id"],
            "contract.wage": contract.get("wage"),
            "contract.start": contract.get("start"),
        }
    return str(imported["id"]), str(imported["game_version"]), samples


def _save_value(sample: dict[str, Any], field_name: str) -> str:
    value = sample.get(field_name)
    return "" if value is None else str(value)


def validate(
    rows: list[SampleRow],
    *,
    db_path: Path,
) -> tuple[list[SampleRow], dict[str, Any]]:
    if not db_path.exists():
        raise RuntimeError(f"PitchLens database not found: {db_path}")

    expected = len(set(row.slot for row in rows))
    by_slot: dict[str, set[str]] = {}
    for row in rows:
        by_slot.setdefault(row.slot, set()).add(row.field)
        if row.build != TARGET_BUILD:
            raise ValueError(f"{row.slot}: unexpected build {row.build!r}")
    if expected != 17 or len(by_slot) != 17:
        raise ValueError(f"expected 17 sample slots, found {len(by_slot)}")
    for slot, fields in by_slot.items():
        if fields != set(FIELDS):
            raise ValueError(f"{slot}: expected fields {FIELDS}, found {sorted(fields)}")

    connection = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    try:
        import_id, game, save_rows = _read_save(
            connection,
            build=TARGET_BUILD,
            player_uids=[int(row.player_uid) for row in rows],
        )
    finally:
        connection.close()

    reviewed_at = dt.date.today().isoformat()
    reviewer = "用户（游戏值）；PitchLens（存档值/比对）"
    per_field: dict[str, Counter[str]] = {field: Counter() for field in FIELDS}
    anomalies: list[dict[str, Any]] = []

    for row in rows:
        try:
            player_uid = int(row.player_uid)
        except ValueError as exc:
            raise ValueError(f"{row.slot}: invalid player_uid {row.player_uid!r}") from exc
        sample = save_rows.get(player_uid)
        if sample is None:
            raise ValueError(f"{row.slot}: player_uid {player_uid} missing from import {import_id}")
        if not row.name:
            row.name = str(sample["name"] or "")
        if row.name != sample["name"]:
            anomalies.append(
                {
                    "slot": row.slot,
                    "player_uid": player_uid,
                    "field": "player_name",
                    "csv": row.name,
                    "save": sample["name"],
                }
            )
        save_value = _save_value(sample, row.field)
        conclusion, auto_note = _compare(row.field, save_value, row.game_value)
        row.save_value = save_value
        row.conclusion = conclusion
        row.reviewer = reviewer
        row.reviewed_at = reviewed_at
        # Notes are generated output, not user input, so regenerate them each
        # run instead of appending the same sentence again.
        row.notes = auto_note
        per_field[row.field][conclusion] += 1
        if conclusion != "一致":
            anomalies.append(
                {
                    "slot": row.slot,
                    "player_uid": player_uid,
                    "name": row.name,
                    "field": row.field,
                    "save_value": save_value,
                    "game_value": row.game_value,
                    "conclusion": conclusion,
                }
            )

    summary = {
        "rows": len(rows),
        "slots": len(by_slot),
        "samples_per_field": {field: sum(per_field[field].values()) for field in FIELDS},
        "per_field": {field: dict(per_field[field]) for field in FIELDS},
        "anomalies": anomalies,
        "import_id": import_id,
        "game": game,
        "build": TARGET_BUILD,
        "reviewed_at": reviewed_at,
    }
    return rows, summary


def write_samples(path: Path, rows: list[SampleRow]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=CANONICAL_COLUMNS)
        writer.writeheader()
        for row in rows:
            writer.writerow(
                {
                    "sample_slot": row.slot,
                    "player_uid": row.player_uid,
                    "player_name": row.name,
                    "field": row.field,
                    "build": row.build,
                    "save_value": row.save_value,
                    "game_value": row.game_value,
                    "conclusion": row.conclusion,
                    "reviewer": row.reviewer,
                    "reviewed_at": row.reviewed_at,
                    "notes": row.notes,
                }
            )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args(argv)
    output = args.output or args.input

    rows, summary = validate(load_samples(args.input), db_path=args.db)
    if args.write:
        write_samples(output, rows)
    print(json.dumps(summary, ensure_ascii=True, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
