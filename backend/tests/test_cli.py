"""The CLI is the acceptance surface for Task 2A."""

from __future__ import annotations

import json
from pathlib import Path

from pitchlens_backend.cli import main


def test_cli_import_and_duplicate(tmp_path: Path, synthetic_save, capsys):
    database = tmp_path / "cli.db"
    argv = ["--db", str(database), "import-save", str(synthetic_save), "--json"]

    assert main(argv) == 0
    first = json.loads(capsys.readouterr().out)
    assert first["status"] == "ready"
    assert first["duplicate"] is False
    assert first["counts"]["players"] == 4
    assert first["quality"]["not_applicable"] >= 1

    assert main(argv) == 0
    second = json.loads(capsys.readouterr().out)
    assert second["duplicate"] is True
    assert second["id"] == first["id"]


def test_cli_missing_source_returns_error(tmp_path: Path, capsys):
    database = tmp_path / "cli.db"
    assert (
        main(
            [
                "--db",
                str(database),
                "import-save",
                str(tmp_path / "missing.fm"),
            ]
        )
        == 1
    )
    assert "does not exist" in capsys.readouterr().err
