"""Build docs/data_quality_report.json from fmsave's field registry (Task 1.5, file 3).

Two inputs:
  * fmsave itself: every record class exposes ``field_status`` (verified / unconfirmed).
  * optionally a POC run report (``--run results/.../run_report.json``): observed presence
    counts from a real or simulated save.

Output labels each PitchLens field with exactly one status:
  * ``missing``      — the POC observed the field absent in every record it read.
  * ``unconfirmed``  — fmsave reads the field but has not verified its meaning in game
                       (or fmsave registers no status for it; then the reason says so).
  * ``verified``     — fmsave's registry marks the field verified and the run observed it.

Run:
    python build_quality_report.py --run results/fm26-simulated/run_report.json \
        --out ../../docs/data_quality_report.json --test-class simulated
"""

from __future__ import annotations

import argparse
import json
import platform
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

import fmsave

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fm27_poc  # noqa: E402

CLUB_FIELD_SPEC: list[dict[str, str]] = [
    {"path": "uid", "fmsave_class": "Club", "fmsave_field": "uid"},
    {"path": "unique_id", "fmsave_class": "Club", "fmsave_field": "unique_id"},
    {"path": "name", "fmsave_class": "Club", "fmsave_field": "name"},
    {"path": "short_name", "fmsave_class": "Club", "fmsave_field": "short_name"},
    {"path": "nation_id", "fmsave_class": "Club", "fmsave_field": "nation_id"},
    {"path": "fa_nation_id", "fmsave_class": "Club", "fmsave_field": "fa_nation_id"},
    {"path": "city_id", "fmsave_class": "Club", "fmsave_field": "city_id"},
    {"path": "reputation", "fmsave_class": "Club", "fmsave_field": "reputation"},
    {"path": "last_league_position", "fmsave_class": "Club", "fmsave_field": "last_league_position"},
    {"path": "teams_count", "fmsave_class": "Club", "fmsave_field": "teams"},
    {"path": "parent_club_uid", "fmsave_class": "Club", "fmsave_field": "parent_club_uid"},
    {"path": "parent_club_name", "fmsave_class": "Club", "fmsave_field": "parent_club_name"},
    {"path": "gender", "fmsave_class": "Club", "fmsave_field": "gender"},
]

CONTRACT_FIELD_SPEC: list[dict[str, str]] = [
    {"path": "player_uid", "fmsave_class": "Contract", "fmsave_field": "player_uid"},
    {"path": "player_name", "fmsave_class": "Contract", "fmsave_field": "player_name"},
    {"path": "club_uid", "fmsave_class": "Contract", "fmsave_field": "club_uid"},
    {"path": "club_name", "fmsave_class": "Contract", "fmsave_field": "club_name"},
    {"path": "team_id", "fmsave_class": "Contract", "fmsave_field": "team_id"},
    {"path": "wage", "fmsave_class": "Contract", "fmsave_field": "wage"},
    {"path": "start", "fmsave_class": "Contract", "fmsave_field": "start"},
    {"path": "end", "fmsave_class": "Contract", "fmsave_field": "end"},
    {"path": "end_source", "fmsave_class": "Contract", "fmsave_field": "end_source"},
    {"path": "squad_status", "fmsave_class": "Contract", "fmsave_field": "squad_status"},
    {"path": "kind", "fmsave_class": "Contract", "fmsave_field": "kind"},
    {"path": "clauses_count", "fmsave_class": "Contract", "fmsave_field": "clauses"},
    {"path": "on_loan", "fmsave_class": "Contract", "fmsave_field": "on_loan"},
    {"path": "loan_start", "fmsave_class": "Contract", "fmsave_field": "loan_start"},
    {"path": "loan_end", "fmsave_class": "Contract", "fmsave_field": "loan_end"},
    {"path": "chain_length", "fmsave_class": "Contract", "fmsave_field": "chain"},
]


def _status_for(spec: dict[str, str]) -> tuple[str, str]:
    """(fmsave status, reason) for one spec entry."""
    try:
        record_class = getattr(fmsave, spec["fmsave_class"])
        status = fmsave.field_status(record_class, spec["fmsave_field"])
        return status, "fmsave field registry"
    except (AttributeError, KeyError, TypeError):
        return "unregistered", "fmsave registers no status for this field; treated as unconfirmed"


def _observed(run: dict[str, Any], section: str, path: str) -> dict[str, Any] | None:
    if not run:
        return None
    coverage = run.get("coverage_from_fmsave") or {}
    if section == "players":
        entry = (run.get("fields") or {}).get(path)
    elif section == "clubs":
        key = {"teams_count": "teams"}.get(path, path)
        entry = (coverage.get("clubs") or {}).get(key)
    elif section == "contracts":
        key = {"clauses_count": "clauses", "chain_length": "chain"}.get(path, path)
        entry = (coverage.get("contracts") or {}).get(key)
    else:
        entry = None
    if isinstance(entry, (int, float)):
        entry = {"rate": round(float(entry), 4)}
    if not entry:
        return None
    return entry


def _decide(fmsave_status: str, observed: dict[str, Any] | None) -> tuple[str, str]:
    if observed and observed.get("present") == 0:
        return "missing", "observed absent in every record of the run"
    if observed and observed.get("rate") == 0.0:
        return "missing", "observed absent in every record of the run"
    if fmsave_status == "verified":
        return "verified", "fmsave registry marks the field verified in game"
    return "unconfirmed", "fmsave reads the field but has not verified its meaning in game"


def build(run_path: Path | None, test_class: str, evidence: dict[str, Any] | None = None) -> dict[str, Any]:
    run = json.loads(run_path.read_text(encoding="utf-8")) if run_path else None
    if run is not None and test_class == "default":
        test_class = run.get("test_class", "unknown")
    detected = (run or {}).get("version_detection") or {}

    rows: list[dict[str, Any]] = []
    for section, specs in (
        ("players", fm27_poc.PLAYER_FIELD_SPEC),
        ("clubs", CLUB_FIELD_SPEC),
        ("contracts", CONTRACT_FIELD_SPEC),
    ):
        for spec in specs:
            status, reason = _status_for(spec)
            observed = _observed(run, section, spec["path"])
            final, why = _decide(status, observed)
            rows.append({
                "pitchlens_field": f"{section}.{spec['path']}",
                "field": spec["path"],
                "section": section,
                "fmsave_class": spec["fmsave_class"],
                "fmsave_field": spec["fmsave_field"],
                "kind": spec.get("kind") or ("contract" if section == "contracts" else "club"),
                "fmsave_status": status,
                "status": final,
                "reason": why if final != status else reason,
                "observed": observed,
            })

    for name in fm27_poc.ATTRIBUTE_NAMES:
        spec = {"fmsave_class": "Attributes", "fmsave_field": name}
        status, reason = _status_for(spec)
        observed = None
        if run:
            observed = (run.get("attributes") or {}).get(name)
        final, why = _decide(status, observed)
        rows.append({
            "pitchlens_field": f"attributes.{name}",
            "section": "players",
            "fmsave_class": "Attributes",
            "fmsave_field": name,
            "kind": "attribute",
            "attribute_group": fm27_poc.ATTRIBUTE_GROUP_OF[name],
            "fmsave_status": status,
            "status": final,
            "reason": why if final != status else reason,
            "observed": None if observed is None else {
                "present": observed.get("present"),
                "total": observed.get("total"),
                "rate": observed.get("rate"),
            },
        })

    summary = {"verified": 0, "unconfirmed": 0, "missing": 0}
    for row in rows:
        summary[row["status"]] += 1

    registry = {}
    for class_name in ("Player", "Club", "Contract", "Attributes", "Positions", "Personality", "Ability", "Reputation", "Team"):
        record_class = getattr(fmsave, class_name, None)
        if record_class is None:
            continue
        registry[class_name] = {}
        for field_name, field_info in getattr(record_class, "__dataclass_fields__", {}).items():
            if str(field_info.type).startswith("ClassVar"):
                continue
            try:
                status = fmsave.field_status(record_class, field_name)
            except (KeyError, TypeError):
                status = "unregistered"
            registry[class_name][field_name] = {
                "status": status,
                "annotation": str(field_info.type),
            }

    return {
        "schema": "pitchlens.data_quality_report/1",
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "test_class": test_class,
        "test_class_note": (
            "真实 FM27 存档测试" if test_class == "real"
            else "代码级测试 + 模拟数据测试；未在真实 FM27 存档上验证"
        ),
        "fmsave_version": fmsave.__version__,
        "python_version": platform.python_version(),
        "game": detected.get("game"),
        "build": detected.get("build"),
        "known_build": detected.get("known_build"),
        "game_date": detected.get("game_date"),
        "source_run": str(run_path) if run_path else None,
        "evidence": evidence or {},
        "legends": {
            "verified": "fmsave 注册为已在游戏内验证语义，且本次运行观察到该字段",
            "unconfirmed": "fmsave 能读出但未在游戏内验证语义（或未注册状态，按未验证处理）",
            "missing": "本次运行中该字段在所有记录上都为空/不可读",
        },
        "summary": summary,
        "run_context": {
            "source": (run or {}).get("source"),
            "version_detection": detected,
            "counts": (run or {}).get("counts"),
            "positions": (run or {}).get("positions"),
            "timings_ms": (run or {}).get("timings_ms"),
            "memory": (run or {}).get("memory"),
            "warnings": (run or {}).get("warnings"),
            "errors": (run or {}).get("errors"),
            "missing_fields": (run or {}).get("missing_fields"),
            "unconfirmed_fields": (run or {}).get("unconfirmed_fields"),
        },
        "fields": rows,
        "fmsave_registry": registry,
        "known_gaps": [
            {"gap": "ca/pa", "detail": "Ability.current / Ability.potential 在 fmsave 注册表中为 unconfirmed：结构上可读，语义未在游戏内验证。"},
            {"gap": "nationality_name", "detail": "存档不存国家名；fmsave 只给 nation_id 与 Nation.database_id，需要外部映射表才能显示国籍名称。"},
            {"gap": "competition_name", "detail": "存档不存赛事名；fmsave 需要外部 competition_names 映射，否则为 None。"},
            {"gap": "uid_vs_unique_id", "detail": "Player.uid 是 fmsave 的连接键（其前一条 person 记录的 Unique ID），不是游戏 Unique ID；跨生涯匹配应使用 unique_id，但 unique_id 亦为 unconfirmed。"},
            {"gap": "contract_chain", "detail": "合同由多条注册记录组装；wage/start/club 为 unconfirmed，只有 end/squad_status/kind/clauses 为 verified。"},
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Build PitchLens data quality report")
    parser.add_argument("--run", type=Path, default=None, help="run_report.json from fm27_poc.py")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--test-class", default="default", choices=("default", "real", "simulated", "code_level"))
    parser.add_argument("--original-path", default=None, help="original save path (real-run evidence only)")
    parser.add_argument("--original-size", type=int, default=None)
    parser.add_argument("--sha256-before", default=None)
    parser.add_argument("--sha256-after", default=None)
    args = parser.parse_args()
    evidence = None
    if args.original_path:
        run = json.loads(args.run.read_text(encoding="utf-8")) if args.run else {}
        source = run.get("source") or {}
        evidence = {
            "test_type": "真实 FM27 存档测试" if args.test_class == "real" else "模拟/代码级测试",
            "original_path": args.original_path,
            "original_size_bytes": args.original_size,
            "sha256_before": args.sha256_before,
            "sha256_after": args.sha256_after,
            "original_unchanged": (
                args.sha256_before == args.sha256_after if args.sha256_before and args.sha256_after else None
            ),
            "project_copy_path": source.get("path"),
            "copy_sha256": source.get("copy_sha256"),
            "copy_matches_source": source.get("copy_matches_source"),
            "read_policy": source.get("read_only_mode"),
        }
    data = build(args.run, args.test_class, evidence)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {args.out}  summary={data['summary']}  test_class={data['test_class']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
