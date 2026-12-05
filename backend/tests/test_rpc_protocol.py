"""RPC transport: framing, error mapping, stdout cleanliness, progress, cancel."""

from __future__ import annotations

import io
import json
import subprocess
import sys
from pathlib import Path

from pitchlens_backend.rpc.server import RpcServer
from rpc_support import IMPORT_ID, run_rpc

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _feed(app, text: str, *, workers: int = 1) -> list[dict]:
    stdout = io.StringIO()
    RpcServer(
        app, stdin=io.StringIO(text), stdout=stdout, max_workers=workers
    ).serve_forever()
    return [json.loads(line) for line in stdout.getvalue().splitlines() if line.strip()]


def test_success_response_shape(rpc_app) -> None:
    messages = run_rpc(rpc_app, [{"id": "a", "method": "save.list", "params": {}}])
    assert len(messages) == 1
    message = messages[0]
    assert message["id"] == "a"
    assert message["success"] is True
    assert set(message) == {"id", "success", "data"}
    assert message["data"]["imports"][0]["id"] == IMPORT_ID
    assert message["data"]["count"] == 1


def test_unknown_method(rpc_app) -> None:
    message = run_rpc(rpc_app, [{"id": "m", "method": "nope.nothing", "params": {}}])[0]
    assert message["success"] is False
    assert message["error"]["code"] == "method_not_found"


def test_invalid_json_line(rpc_app) -> None:
    message = _feed(rpc_app, "{definitely not json}\n")[0]
    assert message["id"] is None
    assert message["success"] is False
    assert message["error"]["code"] == "invalid_request"


def test_invalid_params(rpc_app) -> None:
    message = run_rpc(
        rpc_app,
        [{"id": "p", "method": "player.search", "params": {"page_size": 999}}],
    )[0]
    assert message["success"] is False
    assert message["error"]["code"] == "invalid_params"
    assert "page_size" in message["error"]["message"]


def test_stdout_contains_protocol_only(rpc_app) -> None:
    messages = _feed(
        rpc_app,
        json.dumps({"id": "1", "method": "save.list", "params": {}})
        + "\n"
        + json.dumps({"id": "2", "method": "save.summary", "params": {"import_id": IMPORT_ID}})
        + "\n",
        workers=2,
    )
    assert [message["id"] for message in messages] == ["1", "2"]
    for message in messages:
        assert message["success"] is True
        assert set(message) == {"id", "success", "data"}


def test_cancel_notification_is_silent(rpc_app) -> None:
    messages = run_rpc(
        rpc_app,
        [
            {"method": "cancel", "params": {"request_id": "does-not-exist"}},
            {"id": "after", "method": "save.list", "params": {}},
        ],
    )
    assert [message.get("id") for message in messages] == ["after"]


def test_progress_notifications_and_successful_import(rpc_app, synthetic_save) -> None:
    messages = run_rpc(
        rpc_app,
        [{"id": "imp", "method": "save.import", "params": {"path": str(synthetic_save)}}],
    )
    progress = [
        message
        for message in messages
        if message.get("method") == "progress" and message["params"]["request_id"] == "imp"
    ]
    assert progress, "long-running import must report progress"
    percents = [message["params"]["percent"] for message in progress]
    assert percents == sorted(percents)
    assert percents[-1] == 100
    assert all(0 <= percent <= 100 for percent in percents)
    assert all(message["params"]["stage"] for message in progress)

    finals = [message for message in messages if message.get("id") == "imp"]
    assert len(finals) == 1
    assert finals[0]["success"] is True
    data = finals[0]["data"]
    assert data["status"] == "ready"
    assert data["counts"]["players"] > 0
    summary = run_rpc(
        rpc_app,
        [{"id": "s", "method": "save.summary", "params": {"import_id": data["id"]}}],
    )[0]
    assert summary["success"] is True
    assert summary["data"]["counts"]["players"] == data["counts"]["players"]
    registry = summary["data"]["quality_field_registry"]
    assert sum(registry.values()) == 86
    assert sum(summary["data"]["quality"].values()) == 337


def test_cancel_stops_import(rpc_app, synthetic_save) -> None:
    messages = run_rpc(
        rpc_app,
        [
            {"id": "imp", "method": "save.import", "params": {"path": str(synthetic_save)}},
            {"method": "cancel", "params": {"request_id": "imp"}},
        ],
        workers=1,
    )
    finals = [message for message in messages if message.get("id") == "imp"]
    assert len(finals) == 1
    assert finals[0]["success"] is False
    assert finals[0]["error"]["code"] == "cancelled"


def test_rpc_entrypoint_subprocess(tmp_path: Path) -> None:
    database = tmp_path / "cli.db"
    proc = subprocess.run(
        [sys.executable, "-m", "pitchlens_backend.rpc", "--db", str(database)],
        input=json.dumps({"id": "1", "method": "save.list", "params": {}}) + "\n",
        capture_output=True,
        text=True,
        timeout=180,
        cwd=str(BACKEND_ROOT),
    )
    assert proc.returncode == 0, proc.stderr
    lines = [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]
    assert lines[0]["success"] is True
    assert lines[0]["data"]["count"] == 0
    assert "rpc server ready" in proc.stderr
    assert database.is_file()
