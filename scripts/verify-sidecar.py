"""Smoke-test the frozen PitchLens sidecar (used by the Task 4 release build).

Checks, against the PyInstaller onedir executable:
  * the process answers save.list over stdio NDJSON;
  * every stdout line is a protocol message (no log noise);
  * Alembic migrations ran against a fresh database;
  * stdin EOF shuts the process down cleanly.

Usage: python scripts/verify-sidecar.py backend/packaging/dist/pitchlens-backend/pitchlens-backend.exe
"""

from __future__ import annotations

import json
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    exe = Path(sys.argv[1]).resolve()
    if not exe.is_file():
        print(f"sidecar executable not found: {exe}", file=sys.stderr)
        return 2

    tmp = Path(tempfile.mkdtemp(prefix="pitchlens-sidecar-"))
    db = tmp / "smoke.db"
    started = time.perf_counter()
    proc = subprocess.Popen(
        [str(exe), "--db", str(db), "--workers", "2"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        bufsize=1,
        cwd=str(tmp),
    )
    assert proc.stdin and proc.stdout and proc.stderr
    try:
        proc.stdin.write(json.dumps({"id": 1, "method": "save.list", "params": {}}) + "\n")
        proc.stdin.flush()
        first_line = proc.stdout.readline()
        ready = time.perf_counter() - started
        response = json.loads(first_line)
        if response.get("id") != 1 or "data" not in response or not response.get("success"):
            raise SystemExit(f"unexpected save.list response: {first_line!r}")

        # A second method proves the worker pool keeps serving after the first.
        proc.stdin.write(json.dumps({"id": 2, "method": "role.list", "params": {}}) + "\n")
        proc.stdin.flush()
        second_line = proc.stdout.readline()
        second = json.loads(second_line)
        if second.get("id") != 2 or "data" not in second or not second.get("success"):
            raise SystemExit(f"unexpected role.list response: {second_line!r}")

        proc.stdin.close()
        exit_code = proc.wait(timeout=20)
        trailing = proc.stdout.read()
        stderr = proc.stderr.read()
    finally:
        if proc.poll() is None:
            proc.kill()

    stray_stdout = [ln for ln in trailing.splitlines() if ln.strip()]
    if stray_stdout:
        raise SystemExit(f"non-protocol stdout after shutdown: {stray_stdout!r}")

    conn = sqlite3.connect(db)
    try:
        migrations = conn.execute("select count(*) from schema_migrations").fetchone()[0]
        tables = [
            row[0]
            for row in conn.execute(
                "select name from sqlite_master where type='table' order by name"
            )
        ]
    finally:
        conn.close()

    report = {
        "executable": str(exe),
        "exeBytes": exe.stat().st_size,
        "readySeconds": round(ready, 3),
        "saveListOk": True,
        "roleListOk": True,
        "exitCode": exit_code,
        "stdoutProtocolOnly": True,
        "schemaMigrationsRows": migrations,
        "sqliteTables": tables,
        "stderrTail": stderr.strip().splitlines()[-4:],
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    ok = exit_code == 0 and migrations >= 1 and "players" in tables
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

