"""Task 1.4 error-handling tests for the FM27 parser POC.

Every case is built from synthetic fixtures in a temp directory. No real save is used, so
the report must be read as "代码级测试 + 模拟数据测试", never as real-save validation.

Cases:
  1  file_not_found              missing path
  2  not_a_save                  a text file renamed to .fm
  3  empty_file                  zero bytes
  4  truncated_container         synthetic FM27 with its trailer cut off
  5  corrupted_frame             synthetic FM27 with flipped bytes inside a compressed frame
  6  unsupported_game_version    summary claims FM25
  7  unverified_fm27_build       FM27 27.1.0+3000001 (no registered layout)
  8  incomplete_save_no_game_db  metadata-only FM27 (opens, tables cannot)
  9  changed_while_open          append a byte after open() -> SaveChangedError
 10  locked_by_another_process   Windows share-mode-0 handle held over the file -> copy fails
 11  large_section_open_memory   FM27 container with a 64 MiB decompressed section
 12  source_integrity            original file hash unchanged after every case

Output: results/error_handling/error_handling.json (+ console summary).
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wintypes
import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import tracemalloc
import warnings
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

import fmsave

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import fm27_poc  # noqa: E402
import synthetic  # noqa: E402

CASES: list[dict[str, Any]] = []


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record(
    case_id: str,
    purpose: str,
    expected: str,
    setup: str,
    action: Callable[[], Any],
) -> dict[str, Any]:
    """Run one case, capture whatever happened, and grade it against the expectation."""
    started = time.perf_counter()
    actual: dict[str, Any] = {}
    try:
        value = action()
        actual = {"outcome": "returned", "value": value}
        passed = True
    except Exception as exc:  # noqa: BLE001 - the case is the error
        actual = {
            "outcome": "raised",
            "error_type": type(exc).__name__,
            "message": str(exc)[:500],
        }
        actual_error = type(exc).__name__
        passed = actual_error in expected.split("|")
    if actual["outcome"] == "returned":
        returned = value if isinstance(value, dict) else {}
        actual_error = returned.get("error_type") or returned.get("reader_error")
        if expected == "opens":
            passed = actual_error is None
        else:
            passed = actual_error is not None and actual_error in expected.split("|")
    entry = {
        "id": case_id,
        "purpose": purpose,
        "setup": setup,
        "expected": expected,
        "actual": actual,
        "passed": bool(passed),
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
        "test_class": "模拟数据测试 / 代码级测试（非真实 FM27 存档）",
    }
    CASES.append(entry)
    return entry


def expect_metadata_only_tables_fail(path: Path) -> dict[str, Any]:
    """Open, then show that every table reader fails on a save with no game_db."""
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        save = fmsave.open(path)
        try:
            info = fm27_poc._info_to_dict(save.info)
            try:
                save.players()
            except Exception as exc:  # noqa: BLE001
                return {
                    "info": info,
                    "warning_categories": [w.category.__name__ for w in caught],
                    "reader_error": type(exc).__name__,
                    "reader_message": str(exc)[:300],
                }
            raise AssertionError("players() unexpectedly succeeded on a metadata-only save")
        finally:
            save.close()


def expect_changed_while_open(path: Path) -> dict[str, Any]:
    """Decoded tables are cached; the size/mtime check only fires when a reader re-reads."""
    save = fmsave.open(path)
    try:
        clubs_before = len(save.clubs())
        with path.open("ab") as handle:
            handle.write(b"\x00")
        cached_clubs_after = len(save.clubs())
        try:
            save.players()
        except fmsave.SaveChangedError as exc:
            return {
                "clubs_before": clubs_before,
                "cached_clubs_after_append": cached_clubs_after,
                "error_type": type(exc).__name__,
                "fresh_reader_error": type(exc).__name__,
                "message": str(exc)[:300],
                "note": "Save 按 size+mtime 指纹校验，但已解码的 Table 直接返回缓存，只有新的 reader 才会重读并发现变化",
            }
        raise AssertionError("players() succeeded after the file changed on disk")
    finally:
        save.close()


def expect_locked_copy_fails(source: Path, target: Path) -> dict[str, Any]:
    """Hold the file with dwShareMode=0 (what a game writing a save looks like), then copy."""
    kernel32 = ctypes.windll.kernel32
    create_file = kernel32.CreateFileW
    create_file.restype = wintypes.HANDLE
    create_file.argtypes = [
        wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID,
        wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE,
    ]
    GENERIC_READ = 0x80000000
    OPEN_EXISTING = 3
    FILE_ATTRIBUTE_NORMAL = 0x80
    handle = create_file(str(source), GENERIC_READ, 0, None, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, None)
    if handle == wintypes.HANDLE(-1).value:
        return {"skipped": True, "reason": f"CreateFileW failed: {ctypes.GetLastError()}"}
    try:
        try:
            shutil.copy2(source, target)
        except OSError as exc:
            return {
                "error_type": type(exc).__name__,
                "winerror": getattr(exc, "winerror", None),
                "message": str(exc)[:300],
                "copy_blocked": True,
            }
        raise AssertionError("copy succeeded while the file was held with share mode 0")
    finally:
        kernel32.CloseHandle(handle)


def expect_large_section_open(path: Path, gap_mb: int) -> dict[str, Any]:
    """opening a container whose section decompresses to gap_mb must stay cheap."""
    tracemalloc.start()
    started = time.perf_counter()
    detection = fm27_poc.detect_version(path)
    elapsed = round((time.perf_counter() - started) * 1000, 2)
    current, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    return {
        "file_size_bytes": path.stat().st_size,
        "decompressed_section_mb": gap_mb,
        "open_elapsed_ms": elapsed,
        "tracemalloc_peak_mb": round(peak / (1024 * 1024), 3),
        "game": detection["info"]["game"],
        "sections": detection["info"]["section_count"],
    }


def main() -> int:
    root = Path(__file__).resolve().parent / "results" / "error_handling"
    root.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="pitchlens_err_"))
    integrity_targets: dict[str, str] = {}
    try:
        # 1-3: simple bad inputs
        missing = work / "does_not_exist.fm"
        record("file_not_found", "不存在的路径", "FileNotFoundError", "path never created",
               lambda: fm27_poc.detect_version(missing))

        text_file = work / "not_a_save.fm"
        text_file.write_text("this is not a football manager save", encoding="utf-8")
        integrity_targets[str(text_file)] = sha256(text_file)
        record("not_a_save", "普通文本伪装成 .fm", "NotAFmSaveError", "12-byte UTF-8 text file",
               lambda: fm27_poc.detect_version(text_file))

        empty = work / "empty.fm"
        empty.write_bytes(b"")
        integrity_targets[str(empty)] = sha256(empty)
        record("empty_file", "0 字节文件", "NotAFmSaveError", "empty file",
               lambda: fm27_poc.detect_version(empty))

        # 4-5: container damage
        good = synthetic.build_fm27_metadata(work / "good_fm27.fm")
        integrity_targets[str(good)] = sha256(good)

        truncated = work / "truncated.fm"
        truncated.write_bytes(good.read_bytes()[:-40])
        record("truncated_container", "截断 trailer 的存档", "CorruptSaveError", "last 40 bytes removed",
               lambda: fm27_poc.detect_version(truncated))

        corrupted = work / "corrupted.fm"
        payload = bytearray(good.read_bytes())
        for offset in range(120, 160):
            payload[offset] ^= 0xFF
        corrupted.write_bytes(bytes(payload))
        record("corrupted_frame", "压缩帧内容被破坏", "CorruptSaveError", "bytes 120..160 flipped",
               lambda: fm27_poc.detect_version(corrupted))

        # 6: unsupported version
        fm25 = synthetic.build_unsupported_version(work / "fm25.fm")
        record("unsupported_game_version", "FM25 版本号", "UnsupportedGameError", "summary says 25.3.0+1234567",
               lambda: fm27_poc.detect_version(fm25))

        # 7: FM27 but unregistered build
        unverified = synthetic.build_unverified_fm27(work / "fm27_unverified.fm")
        record("unverified_fm27_build", "FM27 未注册 build（27.1.0+3000001）",
               "opens", "summary says 27.1.0+3000001",
               lambda: fm27_poc.detect_version(unverified))

        # 8: opens but has no game_db
        metadata_only = synthetic.build_fm27_metadata(work / "metadata_only.fm")
        record("incomplete_save_no_game_db", "只有元数据、没有 game_db 的 FM27",
               "CorruptSaveError", "summary + game_info only",
               lambda: expect_metadata_only_tables_fail(metadata_only))

        # 9: file changes after open. career.fm is mutated on purpose here, so it is not
        # part of the "fixtures stayed unchanged" integrity check below.
        career = synthetic.build_fm26_career(work / "career.fm")
        record("changed_while_open", "打开后文件被追加写入", "SaveChangedError",
               "one byte appended to a copy after open()",
               lambda: expect_changed_while_open(career))

        # 10: Windows sharing violation
        locked = synthetic.build_fm26_career(work / "locked.fm")
        record("locked_by_another_process", "文件被独占持有（模拟游戏正在写入）",
               "PermissionError", "CreateFileW(dwShareMode=0) held, then copy2",
               lambda: expect_locked_copy_fails(locked, work / "locked_copy.fm"))

        # 11: large decompressed section, open-time memory
        large = synthetic.build_fm27_with_large_section(work / "large.fm", gap_mb=64)
        record("large_section_open_memory", "64 MiB 解压 section 的打开内存", "opens",
               "FM27 metadata container + 64 MiB compressible section",
               lambda: expect_large_section_open(large, 64))

        # 12: integrity
        changed = []
        for path_text, digest in integrity_targets.items():
            path = Path(path_text)
            if not path.exists():
                changed.append({"path": path_text, "state": "missing"})
            elif sha256(path) != digest:
                changed.append({"path": path_text, "state": "hash_changed"})
        integrity = {
            "id": "source_integrity",
            "purpose": "所有用例结束后原始 fixture 未被修改",
            "checked_files": len(integrity_targets),
            "changed": changed,
            "passed": not changed,
            "test_class": "模拟数据测试 / 代码级测试（非真实 FM27 存档）",
        }
        CASES.append(integrity)
    finally:
        shutil.rmtree(work, ignore_errors=True)

    passed = sum(1 for case in CASES if case["passed"])
    report = {
        "schema": "pitchlens.fm27_poc.error_tests/1",
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "fmsave_version": fmsave.__version__,
        "note": "全部用例均基于合成 fixture；不代表真实 FM27 存档的失败模式已被穷尽。",
        "summary": {"total": len(CASES), "passed": passed, "failed": len(CASES) - passed},
        "cases": CASES,
    }
    report_path = root / "error_handling.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"error tests: {passed}/{len(CASES)} passed")
    for case in CASES:
        actual = case.get("actual", {})
        detail = actual.get("error_type") or actual.get("reader_error") or actual.get("outcome") or actual.get("winerror") or ""
        print(f"  [{('PASS' if case['passed'] else 'FAIL')}] {case['id']:<32} {detail}")
    print(f"report: {report_path}")
    return 0 if passed == len(CASES) else 1


if __name__ == "__main__":
    raise SystemExit(main())
