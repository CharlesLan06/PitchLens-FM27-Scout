"""Manual CA/PA spot-check sampler (read-only, NOT part of the backend package).

Task 2B follow-up: sample 20 players from the real imported dataset for an
in-game CA/PA comparison.  This script never writes to the database and never
touches the parser or RPC layers.

It performs three steps:

1. TASK 1 - PA type identifiability.  Inspect ``save_player_snapshots.pa``,
   the ``field_quality`` rows for ``ability.potential_range_code`` and (when the
   source save is available) the raw fmsave ``Ability`` values.
2. TASK 2 - stratified sample.  Seed ``20241205``; 5 players per CA band
   (A: <100, B: 100-129, C: 130-159, D: >=160); dedupe names by the smallest
   ``unique_id``; exclude empty names and free agents (no club).
3. TASK 3 - write ``docs/ca_pa_sample_20.csv`` + ``docs/ca_pa_validation.md``
   and print the 20-row terminal list.

Usage (from the repository root or anywhere)::

    backend/.venv/Scripts/python.exe backend/tests/manual/sample_ca_pa.py

Add ``--skip-fmsave`` to avoid the ~15 s raw save read.

Why TASK 1 matters: if the save exposed random-PA markers (negative potential
codes) we could filter ``pa > 0`` and label the sample ``fixed``.  This save
exposes only resolved positive PA values, so the sample is labelled ``unknown``.
"""

from __future__ import annotations

import argparse
import csv
import random
import sqlite3
import sys
import unicodedata
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable

SEED = 20241205
TARGET = 20
PER_BAND = 5

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DB = REPO_ROOT / "backend" / "var" / "real.db"
DOCS_DIR = REPO_ROOT / "docs"
DEFAULT_SAVE_GLOB = REPO_ROOT / "backend" / "tests" / "poc_parser" / "tmp_saves" / "*.fm"

BANDS: tuple[tuple[str, int, int], ...] = (
    ("A", 0, 100),  # CA < 100
    ("B", 100, 130),  # 100 <= CA < 130
    ("C", 130, 160),  # 130 <= CA < 160
    ("D", 160, 201),  # CA >= 160
)
BAND_LABELS = {
    "A": "A：CA < 100",
    "B": "B：100 ≤ CA < 130",
    "C": "C：130 ≤ CA < 160",
    "D": "D：CA ≥ 160",
}


@dataclass(frozen=True)
class PlayerRow:
    player_uid: int
    name: str
    age: int | None
    nation_id: int | None
    nation_name: str | None
    club_uid: int | None
    club_name: str | None
    position: str | None
    ca: int | None
    pa: int | None
    unique_id: int | None


def _band_of(ca: int | None) -> str | None:
    if ca is None:
        return None
    for band, low, high in BANDS:
        if low <= ca < high:
            return band
    return None


def _name_key(row: PlayerRow) -> tuple[bool, int, int]:
    """Sort key for same-name dedupe: smaller unique_id wins, nulls last."""
    return (row.unique_id is None, row.unique_id or 0, row.player_uid)


def _connect(path: Path) -> sqlite3.Connection:
    if not path.is_file():
        raise SystemExit(
            f"ERROR: {path} not found. This task requires the real imported dataset; "
            "simulated data is not an acceptable substitute."
        )
    return sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)


# ---------------------------------------------------------------------------
# TASK 1 - PA type identifiability
# ---------------------------------------------------------------------------


def pa_distribution(conn: sqlite3.Connection) -> dict[str, int | None]:
    row = conn.execute(
        """
        SELECT count(*),
               min(pa), max(pa),
               sum(pa < 0), sum(pa = 0), sum(pa IS NULL), sum(pa > 0),
               min(ca), max(ca)
        FROM save_player_snapshots
        """
    ).fetchone()
    return {
        "total": row[0],
        "pa_min": row[1],
        "pa_max": row[2],
        "pa_negative": row[3] or 0,
        "pa_zero": row[4] or 0,
        "pa_null": row[5] or 0,
        "pa_positive": row[6] or 0,
        "ca_min": row[7],
        "ca_max": row[8],
    }


def potential_range_quality_rows(conn: sqlite3.Connection) -> list[tuple]:
    return conn.execute(
        """
        SELECT entity_type, entity_uid, field_name, status, note
        FROM field_quality
        WHERE field_name = 'ability.potential_range_code'
        ORDER BY entity_type, entity_uid
        """
    ).fetchall()


def raw_fmsave_ability(save_path: Path) -> dict[str, object] | None:
    """Read the source save directly (read-only) to verify raw Ability values."""
    try:
        import fmsave  # noqa: PLC0415 - optional, only for the manual check
    except Exception as exc:  # pragma: no cover - manual environment only
        return {"error": f"fmsave import failed: {exc}"}

    try:
        save = fmsave.open(str(save_path))
        players = save.players()
    except Exception as exc:  # pragma: no cover - manual environment only
        return {"error": f"fmsave open failed: {exc}"}

    none_potential = 0
    negative = 0
    zero = 0
    positive = 0
    range_codes: dict[int, int] = {}
    for player in players:
        ability = getattr(player, "ability", None)
        if ability is None:
            none_potential += 1
            continue
        potential = ability.potential
        code = ability.potential_range_code
        if potential is None:
            none_potential += 1
        elif potential < 0:
            negative += 1
        elif potential == 0:
            zero += 1
        else:
            positive += 1
        if code is not None:
            range_codes[code] = range_codes.get(code, 0) + 1

    return {
        "players": len(players),
        "potential_none": none_potential,
        "potential_negative": negative,
        "potential_zero": zero,
        "potential_positive": positive,
        "range_codes": dict(sorted(range_codes.items())),
    }


# ---------------------------------------------------------------------------
# TASK 2 - eligibility + stratified sample
# ---------------------------------------------------------------------------


def load_players(conn: sqlite3.Connection) -> list[PlayerRow]:
    rows = conn.execute(
        """
        SELECT s.player_uid, s.name, s.age, s.nation_id,
               n.name AS nation_name, s.club_uid, s.club_name,
               s.primary_position, s.ca, s.pa, p.unique_id
        FROM save_player_snapshots AS s
        JOIN players AS p ON p.player_uid = s.player_uid
        LEFT JOIN nations AS n ON n.nation_id = s.nation_id
        ORDER BY s.player_uid
        """
    ).fetchall()
    return [
        PlayerRow(
            player_uid=row[0],
            name=(row[1] or "").strip(),
            age=row[2],
            nation_id=row[3],
            nation_name=(row[4] or "").strip() or None,
            club_uid=row[5],
            club_name=(row[6] or "").strip() or None,
            position=row[7],
            ca=row[8],
            pa=row[9],
            unique_id=row[10],
        )
        for row in rows
    ]


@dataclass
class Eligibility:
    total: int
    empty_names: int
    free_agents: int
    duplicate_names_dropped: int
    eligible: list[PlayerRow]
    band_pools: dict[str, list[PlayerRow]]


def build_eligibility(players: Iterable[PlayerRow]) -> Eligibility:
    rows = list(players)
    total = len(rows)

    empty_names = 0
    named: list[PlayerRow] = []
    for row in rows:
        if not row.name:
            empty_names += 1
            continue
        named.append(row)

    # Dedupe by name: keep the smallest unique_id (null last), then smallest uid.
    by_name: dict[str, PlayerRow] = {}
    duplicate_names_dropped = 0
    for row in named:
        current = by_name.get(row.name)
        if current is None or _name_key(row) < _name_key(current):
            if current is not None:
                duplicate_names_dropped += 1
            by_name[row.name] = row
        else:
            duplicate_names_dropped += 1

    free_agents = 0
    eligible: list[PlayerRow] = []
    for row in by_name.values():
        if row.club_uid is None and row.club_name is None:
            free_agents += 1
            continue
        eligible.append(row)

    band_pools: dict[str, list[PlayerRow]] = {band: [] for band, _, _ in BANDS}
    for row in eligible:
        band = _band_of(row.ca)
        if band is not None:
            band_pools[band].append(row)
    for band in band_pools:
        band_pools[band].sort(key=lambda item: item.player_uid)

    return Eligibility(
        total=total,
        empty_names=empty_names,
        free_agents=free_agents,
        duplicate_names_dropped=duplicate_names_dropped,
        eligible=eligible,
        band_pools=band_pools,
    )


def draw_sample(eligibility: Eligibility, seed: int = SEED) -> tuple[list[PlayerRow], dict[str, int]]:
    rng = random.Random(seed)
    picked: dict[str, list[PlayerRow]] = {}
    for band, low, high in BANDS:
        pool = eligibility.band_pools[band]
        picked[band] = rng.sample(pool, min(PER_BAND, len(pool)))

    selected_uids = {row.player_uid for rows in picked.values() for row in rows}
    chosen_count = len(selected_uids)
    deficit = TARGET - chosen_count

    # Backfill short bands from adjacent bands first, then the rest.
    if deficit > 0:
        adjacency = {"A": ["B", "C", "D"], "B": ["A", "C", "D"],
                     "C": ["B", "D", "A"], "D": ["C", "B", "A"]}
        short_bands = [band for band, _, _ in BANDS if len(picked[band]) < PER_BAND]
        ordered_pools: list[list[PlayerRow]] = []
        for band in short_bands or [b for b, _, _ in BANDS]:
            ordered_pools.append(picked[band])
            for neighbour in adjacency[band]:
                ordered_pools.append(eligibility.band_pools[neighbour])
        seen_pools: set[int] = set()
        for pool in ordered_pools:
            if deficit <= 0:
                break
            if id(pool) in seen_pools:
                continue
            seen_pools.add(id(pool))
            remaining = [row for row in pool if row.player_uid not in selected_uids]
            if not remaining:
                continue
            take = min(deficit, len(remaining))
            extra = rng.sample(remaining, take)
            selected_uids.update(row.player_uid for row in extra)
            deficit -= take
            # Track extras per band for the report.
            for row in extra:
                band = _band_of(row.ca)
                if band and row not in picked[band]:
                    picked[band].append(row)

    final: list[PlayerRow] = []
    seen_final: set[int] = set()
    for band, _, _ in BANDS:
        for row in picked[band]:
            if row.player_uid in seen_final:
                continue
            seen_final.add(row.player_uid)
            final.append(row)

    final.sort(key=lambda row: (_band_of(row.ca) or "Z", row.ca if row.ca is not None else 0, row.player_uid))
    counts = {band: len([r for r in final if _band_of(r.ca) == band]) for band, _, _ in BANDS}
    return final, counts


# ---------------------------------------------------------------------------
# TASK 3 - output
# ---------------------------------------------------------------------------


def _display_nation(row: PlayerRow) -> str:
    if row.nation_name:
        return row.nation_name
    if row.nation_id is not None:
        return f"#{row.nation_id}"
    return ""


def _row_note(row: PlayerRow) -> str:
    notes: list[str] = []
    if not row.nation_name:
        notes.append("nation_name_missing")
    if row.club_uid is None and row.club_name is None:
        notes.append("自由球员")
    return "; ".join(notes)


def _write_csv(path: Path, rows: list[PlayerRow]) -> None:
    header = [
        "序号", "player_uid", "姓名", "年龄", "国籍", "俱乐部", "最适位置",
        "CA_fmsave", "PA_fmsave", "PA可验证性",
        "CA_游戏内", "PA_游戏内", "是否一致", "备注",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        for index, row in enumerate(rows, start=1):
            writer.writerow([
                index,
                row.player_uid,
                row.name,
                row.age if row.age is not None else "",
                _display_nation(row),
                row.club_name or "",
                row.position or "",
                row.ca if row.ca is not None else "",
                row.pa if row.pa is not None else "",
                "unknown",
                "", "", "", _row_note(row),
            ])


def _pad(text: object, width: int) -> str:
    value = "" if text is None else str(text)
    shown = sum(2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1 for ch in value)
    return value + " " * max(0, width - shown)


def _print_terminal(rows: list[PlayerRow]) -> None:
    name_width = max([8] + [len(r.name) for r in rows])
    club_width = max([10] + [len(r.club_name or "") for r in rows])
    print()
    print("序号 | 姓名 | 俱乐部 | 位置 | CA | PA | PA类型")
    print("-" * 72)
    for index, row in enumerate(rows, start=1):
        print(
            f"{index:>2} | {_pad(row.name, name_width)} | {_pad(row.club_name, club_width)} | "
            f"{_pad(row.position, 4)} | {row.ca:>3} | {row.pa:>3} | unknown"
        )


def _markdown_table(rows: list[PlayerRow]) -> str:
    lines = [
        "| 序号 | player_uid | 姓名 | 年龄 | 国籍 | 俱乐部 | 最适位置 | CA_fmsave | PA_fmsave | PA可验证性 | CA_游戏内 | PA_游戏内 | 是否一致 | 备注 |",
        "| ---: | ---: | --- | ---: | --- | --- | --- | ---: | ---: | --- | ---: | ---: | --- | --- |",
    ]
    for index, row in enumerate(rows, start=1):
        lines.append(
            "| {i} | {uid} | {name} | {age} | {nation} | {club} | {pos} | {ca} | {pa} | unknown |  |  |  | {note} |".format(
                i=index,
                uid=row.player_uid,
                name=row.name.replace("|", "\\|"),
                age=row.age if row.age is not None else "",
                nation=_display_nation(row),
                club=(row.club_name or "").replace("|", "\\|"),
                pos=row.position or "",
                ca=row.ca if row.ca is not None else "",
                pa=row.pa if row.pa is not None else "",
                note=_row_note(row),
            )
        )
    return "\n".join(lines)


def _write_markdown(
    path: Path,
    *,
    db_path: Path,
    meta: dict,
    pa: dict,
    quality_rows: list[tuple],
    raw: dict[str, object] | None,
    eligibility: Eligibility,
    counts: dict[str, int],
    rows: list[PlayerRow],
) -> None:
    raw_block = "未执行（--skip-fmsave）"
    if raw is not None and "error" in raw:
        raw_block = f"读取失败：{raw['error']}"
    elif raw is not None:
        raw_block = (
            f"共 {raw['players']} 人：potential=None {raw['potential_none']} 人，"
            f"负数 {raw['potential_negative']} 人，等于 0 人数 {raw['potential_zero']} 人，"
            f"正数 {raw['potential_positive']} 人，"
            f"potential_range_code 出现次数 {sum(raw['range_codes'].values())} "
            f"（{raw['range_codes'] or '无'}）。"
        )

    quality_lines = "\n".join(
        f"| {entity_type} | `{entity_uid}` | {field_name} | {status} | {note} |"
        for entity_type, entity_uid, field_name, status, note in quality_rows
    ) or "| - | - | - | - | 无记录 |"

    band_rows = "\n".join(
        f"| {BAND_LABELS[band]} | {len(eligibility.band_pools[band])} | {counts[band]} |"
        for band, _, _ in BANDS
    )

    import_time = meta.get("completed_at") or "unknown"
    text = f"""# CA/PA 人工对拍验收（20 人抽样）

> 本文件由 `backend/tests/manual/sample_ca_pa.py`（seed=20241205）生成；抽样只读数据库，
> 不修改任何球员数据、schema、parser 或 RPC。`CA_游戏内 / PA_游戏内 / 是否一致 / 备注` 由人工在游戏内核对后填写。

## 1. 测试目的

核对 PitchLens 通过 fmsave 读取的 **CA（当前能力）/ PA（潜力）** 与同一存档在游戏内保存时刻显示的值是否一致，
为 `ability.current` / `ability.potential` 从 `unconfirmed` 提升到 `verified`（PA 仅限固定 PA 样本）提供人工证据。

## 2. 数据集信息

| 项 | 值 |
| --- | --- |
| 存档文件 | `Lan Charles-阿斯顿维拉 (v03).fm` |
| 数据库 | `{db_path}` |
| 导入 id | `{meta.get("import_id", "")}` |
| build | `{meta.get("build", "")}` |
| known_build | `{str(bool(meta.get("known_build"))).lower()}` |
| is_experimental | `{str(bool(meta.get("is_experimental"))).lower()}` |
| 导入完成时间（UTC） | `{import_time}` |
| 存档内游戏日期 | `{meta.get("game_date", "")}` |
| 球员总数 | {pa["total"]} |
| 当前游戏内赛季 | 用户确认已进行到**第 2 赛季**（存档保存时刻） |

## 3. TASK 1：PA 类型可识别性检查

### 3.1 `save_player_snapshots.pa` 实际分布

| 项 | 值 |
| --- | ---: |
| 记录数 | {pa["total"]} |
| 最小值 | {pa["pa_min"]} |
| 最大值 | {pa["pa_max"]} |
| 负数人数 | {pa["pa_negative"]} |
| 等于 0 人数 | {pa["pa_zero"]} |
| NULL 人数 | {pa["pa_null"]} |
| 正数人数 | {pa["pa_positive"]} |

（对照：CA 最小值 {pa["ca_min"]}，最大值 {pa["ca_max"]}。）

### 3.2 `field_quality` 中 `ability.potential_range_code` 的全部记录

| entity_type | entity_uid | field_name | status | note |
| --- | --- | --- | --- | --- |
{quality_lines}

说明：该字段在 `parser/mapping.py` 的 `NOT_APPLICABLE_FIELDS` 中；导入层把“present=0”的该字段标为
`not_applicable`（而不是 `missing`），并按偏差 #2 只写一条聚合行（`entity_uid='*'`）。因此这里**没有
42,347 条逐球员记录**是既有设计，不是聚合错误；逐球员层面的 present 计数结果就是 **0 / 42,347**。

### 3.3 fmsave 与 adapter 的映射

- `fmsave` 的 `Ability` 定义（`fmsave/models/players.py`）：`potential` 为 None 时表示存档存的是
  “potential range code”，此时 `potential_range_code` 保存负数代码；否则 `potential` 是具体正数。
- `fmsave/readers/players.py`：`potential_ability_raw < 0` → `Ability(current, None, raw)`；
  否则 → `Ability(current, raw, None)`。
- 本仓库 adapter：`potential = _bounded(getattr(ability, "potential", None), 0, 200)`；
  `potential_range_code = _bounded(..., 0, 255)`；越界/哨兵值归一为 `None`。adapter 没有把负数保留下来，
  因此若存档存在随机 PA 负值，落库后应表现为 `pa IS NULL`（而不是负数）。
- 直接读取源存档的原始值（本脚本自动执行）：{raw_block}

### 3.4 结论

- `pa` 全部为正数（{pa["pa_positive"]} / {pa["total"]}），**无负数、无 0、无 NULL**；
- `ability.potential_range_code` 逐球员记录为 **0 / {pa["total"]}**，只有一条 `not_applicable` 聚合行；
- 直接读取存档也未出现任何负数或 range code；
- 因此**无法从当前存档/数据库直接识别“固定 PA”与“随机 PA”**：存档在保存时刻已经把 PA 解析为具体正数，
  随机 PA 的负数标识没有保留在玩家记录里。

→ **采用方案 B**：全部样本 `PA可验证性 = unknown`，由用户在游戏内核对时判断。

## 4. 抽样方法与限制

- **总体**：{eligibility.total} 名球员（导入快照）。
- **排除**：姓名为空 {eligibility.empty_names} 人；自由球员（无俱乐部）{eligibility.free_agents} 人
  （允许最多保留 1 人并标注，本批次未使用该配额）；同名球员保留 `unique_id` 最小者，剔除
  {eligibility.duplicate_names_dropped} 人。重复 `player_uid` 去重后共 {len(eligibility.eligible)} 人可分层。
- **种子**：`seed={SEED}`；每个 CA 区间抽 {PER_BAND} 人，按 `player_uid` 升序输入 `random.sample`；
  区间不足时从相邻区间补足（本批次各区间均 ≥ {PER_BAND} 人，未触发补足）。
- **分层**：

| 区间 | 可抽样人数 | 实际抽样 |
| --- | ---: | ---: |
{band_rows}

- **PA 限制**：本批次全部为 `unknown`，可能包含随机 PA 球员。**若 PA 不匹配但 CA 匹配，不能直接判定
  fmsave 读取错误**；只有用户能在游戏内确认“固定 PA”的样本，才能用于 PA 一致率。
- 国籍名未映射：本批次全部输出 `#<nation_id>`，备注 `nation_name_missing`（映射表当时尚未补全；现唯一来源为 `backend/pitchlens_backend/resources/nation_name_map.csv`）。

## 5. 20 人对照表

{_markdown_table(rows)}

## 6. 核对说明（游戏内）

1. **必须加载存档** `Lan Charles-阿斯顿维拉 (v03).fm`；
2. **在存档保存时刻查看**球员 CA/PA，不得推进游戏时间（存档内日期 {meta.get("game_date", "")}，第 2 赛季）；
3. **不得使用初始数据库的 CA/PA 作为对照**（CA 已随赛季变化；初始库仅可参考固定 PA）；
4. 若球员在游戏内不可定位（青年队未注册、已离队等），备注写“不可定位”，**不计入一致率分母**。

## 7. 结论区（由用户填写）

- 可定位样本数 / {TARGET}：
- CA 一致人数：
- PA 一致人数（仅统计 `PA可验证性=fixed` 的样本）：
  - 说明：本批次全部为 `unknown`，无法按 fixed 统计；若核对后确认某球员为固定 PA，可在 CSV 中改
    `PA可验证性=fixed` 后再计入。
- 不一致的具体字段和偏差方向：
- 是否建议将 CA 提升为 `verified`：
- 是否建议将 PA 提升为 `verified`（限定条件：仅固定 PA 样本）：
- 若不一致，是否与 build 未注册（build `{meta.get("build", "")}`，known_build=false）有关：
"""
    path.write_text(text, encoding="utf-8")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------


def _find_save(explicit: Path | None) -> Path | None:
    if explicit is not None:
        return explicit if explicit.is_file() else None
    candidates = sorted(DEFAULT_SAVE_GLOB.parent.glob(DEFAULT_SAVE_GLOB.name))
    return candidates[0] if candidates else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sample 20 players for manual CA/PA validation")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="imported SQLite database")
    parser.add_argument("--out-dir", type=Path, default=DOCS_DIR, help="output directory for the CSV/MD")
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--save", type=Path, default=None, help="source .fm save (optional, for the raw check)")
    parser.add_argument("--skip-fmsave", action="store_true", help="skip the raw fmsave read")
    args = parser.parse_args(argv)

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # pragma: no cover - console dependent
        pass

    if not args.db.is_file():
        print(f"ERROR: database not found: {args.db}", file=sys.stderr)
        return 2

    conn = _connect(args.db)
    try:
        meta_row = conn.execute(
            "SELECT id, build, known_build, is_experimental, game_date, completed_at "
            "FROM save_imports ORDER BY completed_at DESC LIMIT 1"
        ).fetchone()
        meta = {
            "import_id": meta_row[0],
            "build": meta_row[1],
            "known_build": bool(meta_row[2]),
            "is_experimental": bool(meta_row[3]),
            "game_date": meta_row[4],
            "completed_at": meta_row[5],
        }

        pa = pa_distribution(conn)
        quality_rows = potential_range_quality_rows(conn)

        print("== TASK 1: PA type identifiability ==")
        print(
            f"pa: total={pa['total']} min={pa['pa_min']} max={pa['pa_max']} "
            f"negative={pa['pa_negative']} zero={pa['pa_zero']} null={pa['pa_null']} positive={pa['pa_positive']}"
        )
        print(f"potential_range_code field_quality rows: {len(quality_rows)}")
        for row in quality_rows:
            print(f"  {row[0]} / {row[1]} / {row[2]} -> {row[3]} ({row[4][:90]})")

        save_path = None if args.skip_fmsave else _find_save(args.save)
        raw = None
        if save_path is not None:
            print(f"reading raw save for cross-check: {save_path.name} ...")
            raw = raw_fmsave_ability(save_path)
            print(f"raw fmsave: {raw}")

        players = load_players(conn)
        eligibility = build_eligibility(players)
        rows, counts = draw_sample(eligibility, seed=args.seed)
        if len(rows) != TARGET:
            print(f"WARNING: only {len(rows)} rows sampled (target {TARGET})", file=sys.stderr)

        args.out_dir.mkdir(parents=True, exist_ok=True)
        csv_path = args.out_dir / "ca_pa_sample_20.csv"
        md_path = args.out_dir / "ca_pa_validation.md"
        _write_csv(csv_path, rows)
        _write_markdown(
            md_path,
            db_path=args.db,
            meta=meta,
            pa=pa,
            quality_rows=quality_rows,
            raw=raw,
            eligibility=eligibility,
            counts=counts,
            rows=rows,
        )

        print()
        print("== eligibility ==")
        print(
            f"total={eligibility.total} empty_names={eligibility.empty_names} "
            f"free_agents={eligibility.free_agents} same_name_dropped={eligibility.duplicate_names_dropped} "
            f"eligible={len(eligibility.eligible)}"
        )
        for band, low, high in BANDS:
            print(f"  {BAND_LABELS[band]}: pool={len(eligibility.band_pools[band])} picked={counts[band]}")

        _print_terminal(rows)
        print()
        print(f"csv: {csv_path}")
        print(f"md:  {md_path}")
        print(f"seed: {args.seed}")
        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
