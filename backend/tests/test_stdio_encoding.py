"""Regression tests for UTF-8 stdio and non-ASCII save paths.

The frozen Windows sidecar used to expose ``gbk/surrogateescape`` text streams
even when ``PYTHONIOENCODING=utf-8`` was set, so a Chinese save path arrived as
a string with lone surrogates and Pydantic answered
``unable to parse raw data as a unicode string``.  These tests simulate that
exact stdio shape (a GBK text wrapper around a binary pipe) and require the
protocol to keep working on the binary buffer instead.
"""

from __future__ import annotations

import io
import json
import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

from pitchlens_backend.rpc.server import RpcServer
from pitchlens_backend.schemas.rpc import PATH_DECODE_ERROR, SaveImportParams
from rpc_support import make_app

BACKEND_ROOT = Path(__file__).resolve().parents[1]
TEST_ROOT = Path(r"D:\pitchlens-test")


def _ensure_test_root() -> Path:
    if not Path("D:/").exists():  # pragma: no cover - only on non-D machines
        pytest.skip("D: drive is required by the packaging regression plan")
    TEST_ROOT.mkdir(parents=True, exist_ok=True)
    return TEST_ROOT


def _copy(source: Path, target: Path) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        target.write_bytes(source.read_bytes())
    return target


def _serve_binary(app, requests: list[dict]) -> tuple[bytes, list[dict]]:
    """Run RpcServer over GBK text wrappers, exactly like the frozen exe."""
    payload = b"".join(
        json.dumps(item, ensure_ascii=False).encode("utf-8") + b"\n"
        for item in requests
    )
    stdin_buffer = io.BytesIO(payload)
    stdout_buffer = io.BytesIO()
    stdin = io.TextIOWrapper(stdin_buffer, encoding="gbk", errors="surrogateescape")
    stdout = io.TextIOWrapper(stdout_buffer, encoding="gbk", errors="surrogateescape")
    RpcServer(app, stdin=stdin, stdout=stdout, max_workers=1).serve_forever()
    raw = stdout_buffer.getvalue()
    messages = [json.loads(line) for line in raw.decode("utf-8").splitlines() if line]
    return raw, messages


def test_save_import_paths_survive_gbk_text_wrapper(
    rpc_app, synthetic_save, tmp_path: Path
) -> None:
    root = _ensure_test_root()
    targets = [
        _copy(synthetic_save, root / "save.fm"),
        _copy(synthetic_save, root / "测试存档.fm"),
        _copy(synthetic_save, root / "Lan Charles-阿斯顿维拉.fm"),
        _copy(synthetic_save, root / "测试 目录" / "Lan Charles-阿斯顿维拉.fm"),
    ]
    requests = [
        {"id": f"imp-{index}", "method": "save.import", "params": {"path": str(target)}}
        for index, target in enumerate(targets)
    ]
    raw, messages = _serve_binary(rpc_app, requests)

    # Non-ASCII responses must be UTF-8 bytes, never GBK.
    raw.decode("utf-8")
    finals = [message for message in messages if str(message.get("id", "")).startswith("imp-")]
    assert len(finals) == len(targets)
    for index, (message, target) in enumerate(zip(finals, targets, strict=True)):
        assert message["success"] is True, message
        assert message["data"]["counts"]["players"] > 0
        # Identical bytes dedupe by hash, so later imports point at save.fm.
        expected_name = target.name if index == 0 else targets[0].name
        assert message["data"]["file_name"] == expected_name
        assert "unable to parse raw data" not in json.dumps(message)

    # Every path resolved to the same deduplicated import row.
    assert len({message["data"]["id"] for message in finals}) == 1


def test_invalid_utf8_line_returns_actionable_error_and_keeps_serving(rpc_app) -> None:
    payload = b"\xff\xfe\n" + json.dumps(
        {"id": "ok", "method": "save.list", "params": {}}, ensure_ascii=False
    ).encode("utf-8") + b"\n"
    stdout_buffer = io.BytesIO()
    stdin = io.TextIOWrapper(io.BytesIO(payload), encoding="gbk", errors="surrogateescape")
    stdout = io.TextIOWrapper(stdout_buffer, encoding="gbk", errors="surrogateescape")
    RpcServer(rpc_app, stdin=stdin, stdout=stdout, max_workers=1).serve_forever()
    messages = [json.loads(line) for line in stdout_buffer.getvalue().decode("utf-8").splitlines()]

    assert messages[0]["success"] is False
    assert messages[0]["error"]["code"] == "invalid_request"
    assert PATH_DECODE_ERROR in messages[0]["error"]["message"]
    assert "Traceback" not in messages[0]["error"]["message"]
    assert messages[1]["id"] == "ok" and messages[1]["success"] is True


def test_save_import_params_decode_bytes_and_reject_lossy_input() -> None:
    path = "D:\\Football Manager\\Lan Charles-阿斯顿维拉.fm"
    assert SaveImportParams.model_validate({"path": path.encode("utf-8")}).path == path

    with pytest.raises(ValidationError) as excinfo:
        SaveImportParams.model_validate({"path": b"\xff\xfe"})
    assert PATH_DECODE_ERROR in str(excinfo.value)

    with pytest.raises(ValidationError) as excinfo:
        SaveImportParams.model_validate({"path": "\udcff"})
    assert PATH_DECODE_ERROR in str(excinfo.value)


def test_module_entrypoint_uses_utf8_even_with_gbk_environment(tmp_path: Path) -> None:
    root = _ensure_test_root()
    database = root / f"entrypoint-{tmp_path.name}.db"
    payload = json.dumps(
        {
            "id": "cjk",
            "method": "save.import",
            "params": {"path": "D:\\pitchlens-test\\missing-测试.fm"},
        },
        ensure_ascii=False,
    ).encode("utf-8") + b"\n"
    env = {
        key: value
        for key, value in __import__("os").environ.items()
        if key not in {"PYTHONIOENCODING", "PYTHONUTF8"}
    }
    env["PYTHONIOENCODING"] = "gbk"
    proc = subprocess.run(
        [sys.executable, "-m", "pitchlens_backend.rpc", "--db", str(database)],
        input=payload,
        capture_output=True,
        timeout=180,
        cwd=str(BACKEND_ROOT),
        env=env,
    )
    assert proc.returncode == 0, proc.stderr.decode("utf-8", "replace")
    message = json.loads(proc.stdout.decode("utf-8"))
    assert message["success"] is False
    assert message["error"]["code"] == "not_found"
    assert "missing-测试.fm" in message["error"]["message"]
    assert "unable to parse raw data" not in message["error"]["message"]
