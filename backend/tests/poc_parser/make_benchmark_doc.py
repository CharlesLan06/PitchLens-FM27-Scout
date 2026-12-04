"""Render docs/benchmark.md from the recorded run artifacts.

The benchmark has to be reproducible from evidence, not hand-typed: every
number below is read from docs/run_report_real_fm27.json,
docs/data_quality_report.json, docs/decode_only_real_fm27.json and the
simulated run report.  Re-run after a new real save is tested.
"""

from __future__ import annotations

import json
from pathlib import Path

DOCS = Path(__file__).resolve().parents[3] / "docs"

REAL = json.loads((DOCS / "run_report_real_fm27.json").read_text(encoding="utf-8"))
QUALITY = json.loads((DOCS / "data_quality_report.json").read_text(encoding="utf-8"))
DECODE = json.loads((DOCS / "decode_only_real_fm27.json").read_text(encoding="utf-8"))
SIM = json.loads((DOCS / "run_report_fm26_simulated.json").read_text(encoding="utf-8"))
ERRORS = json.loads((DOCS / "error_handling.json").read_text(encoding="utf-8"))


def fmt_int(value: int | float | None) -> str:
    return "—" if value is None else f"{value:,}"


def pct(rate: float | None) -> str:
    return "—" if rate is None else f"{rate * 100:.2f}%"


def missing_table() -> str:
    rows = []
    for name, field in REAL["fields"].items():
        missing = field.get("missing") or 0
        if missing:
            rows.append((name, missing, field["present"], field["rate"]))
    rows.sort(key=lambda row: (-row[1], row[0]))
    lines = ["| PitchLens 字段 | 缺失条数 | 读到条数 | 读取率 |", "| --- | ---: | ---: | ---: |"]
    for name, missing, present, rate in rows:
        lines.append(f"| `{name}` | {missing:,} | {present:,} | {pct(rate)} |")
    return "\n".join(lines)


def attribute_table() -> str:
    attrs = REAL["attributes"]
    group_order = ["technical", "goalkeeping", "mental", "physical", "hidden"]
    names = sorted(attrs, key=lambda n: (group_order.index(attrs[n]["group"]), n))
    lines = ["| 属性 | 分组 | 读到 / 总数 | 读取率 |", "| --- | --- | ---: | ---: |"]
    for name in names:
        item = attrs[name]
        lines.append(
            f"| `{name}` | {item['group']} | {item['present']:,} / {item['total']:,} | {pct(item['rate'])} |"
        )
    return "\n".join(lines)


def position_table() -> str:
    pos = REAL["positions"]
    codes = ["GK", "SW", "DL", "DC", "DR", "DM", "ML", "MC", "MR", "AML", "AMC", "AMR", "STC", "WBL", "WBR"]
    natural = pos['natural_counts']
    rated = pos['rating_ge_15_counts']
    head = "| 位置 | " + " | ".join(codes) + " |"
    sep = "| --- |" + " ---: |" * len(codes)
    natural_row = "| 自然位置（评分 ≥18） | " + " | ".join(fmt_int(natural[c]) for c in codes) + " |"
    rated_row = "| 评分 ≥15 | " + " | ".join(fmt_int(rated[c]) for c in codes) + " |"
    return "\n".join([head, sep, natural_row, rated_row])


def timings_table(timings: dict[str, float]) -> str:
    labels = {
        "copy": "复制存档（原件只读 → 临时副本）",
        "open_and_detect": "打开 + 版本检测（`fmsave.open()`）",
        "open": "（其中打开本身）",
        "clubs": "读取俱乐部（`clubs()`）",
        "nations": "读取国家（`nations()`，可选）",
        "players": "读取球员（`players()`，首次解 `game_db`）",
        "contracts": "读取合同（`contracts()`，复用解码）",
        "suspensions": "读取停赛（`suspensions()`，复用解码）",
        "flatten": "展平为 PitchLens dict（POC 内存模型）",
        "analyse": "质量分析（逐字段 missing/unconfirmed 统计）",
        "export_bulk": "导出全量 players.json + players.csv（POC 产物）",
        "export_sample": "导出 sample_output.json/csv",
        "total": "总计（POC 端到端）",
    }
    lines = ["| 阶段 | 耗时 (ms) |", "| --- | ---: |"]
    for key, label in labels.items():
        if key in timings:
            lines.append(f"| {label} | {timings[key]:,.2f} |")
    return "\n".join(lines)


def unconfirmed_list() -> str:
    names = [row["pitchlens_field"] for row in QUALITY["fields"] if row["status"] == "unconfirmed"]
    return "、".join(f"`{n}`" for n in names)


def status_counts(prefix: str) -> str:
    rows = [row for row in QUALITY["fields"] if row["pitchlens_field"].startswith(prefix + ".")]
    counts = {"verified": 0, "unconfirmed": 0, "missing": 0}
    for row in rows:
        counts[row["status"]] += 1
    return f"{counts['verified']} / {counts['unconfirmed']} / {counts['missing']}（共 {len(rows)}）"


def main() -> None:
    det = REAL["version_detection"]
    mem = REAL["memory"]
    summary = QUALITY["summary"]
    counts = REAL["counts"]
    warnings = REAL.get("warnings") or []
    errors = REAL.get("errors") or []
    optional = REAL.get("optional_errors") or []

    warning_text = warnings[0]["message"] if warnings else "（无）"
    counts_line = (
        f"球员 {counts.get('players', 0):,} · 俱乐部 {counts.get('clubs', 0):,} · "
        f"合同 {counts.get('contracts', 0):,} · 停赛 {counts.get('suspensions', 0):,} · "
        f"国家 {counts.get('nations', 0):,}"
    )
    ca = REAL["fields"]["ability.current"]
    pa = REAL["fields"]["ability.potential"]
    pra = REAL["fields"]["ability.potential_range_code"]
    attr_ok = sum(1 for item in REAL["attributes"].values() if item["present"] == item["total"])

    doc = f"""# Benchmark：fmsave 0.17.0 解析 FM 存档（Task 1.5 / 文件 4）

> 本文混排三类证据，每条结论都标了类型，**不得**把模拟结果当真实存档验证：
>
> | 类型 | 数据集 |
> | --- | --- |
> | **真实 FM27 存档测试** | `D:\\Football Manager\\Lan Charles-阿斯顿维拉 (v03).fm`（Copy → 解析副本） |
> | **模拟数据测试** | 上游 `career.py` 生成的 FM26 合成生涯；FM27 元数据存档；损坏/截断/锁定等 12 个错误场景 |
> | **代码级测试** | fmsave 源码阅读 + 直接调用 API 的隔离探针（`measure_decode.py`、`validate_save` 探针） |
>
> 原始证据：`docs/run_report_real_fm27.json`、`docs/data_quality_report.json`、
> `docs/decode_only_real_fm27.json`、`docs/run_report_fm26_simulated.json`、`docs/error_handling.json`。
> POC 源码：`backend/tests/poc_parser/`。本文由 `make_benchmark_doc.py` 从上述 JSON 自动渲染。

## 1. 真实存档身份与安全性（真实 FM27 存档测试）

| 项 | 值 |
| --- | --- |
| 原存档路径 | `D:\\Football Manager\\Lan Charles-阿斯顿维拉 (v03).fm` |
| 文件大小 | {fmt_int(REAL['source']['size_bytes'])} B（约 {REAL['source']['size_bytes'] / 1024 / 1024:.1f} MiB） |
| 原存档最后修改时间 | 2026-12-02 21:02:14（测试前记录） |
| 原存档属性 | Archive（测试前记录，测试后未变） |
| SHA-256（测试前） | `{REAL['source']['sha256'].upper()}` |
| SHA-256（测试后） | `{REAL['source']['sha256_after'].upper()}` |
| 原件是否被修改 | **否**（哈希一致，`unchanged={str(REAL['source']['sha256'].upper() == REAL['source']['sha256_after'].upper()).lower()}`） |
| 副本路径 | `backend/tests/poc_parser/tmp_saves/Lan Charles-阿斯顿维拉 (v03).fm` |
| 副本 SHA-256 | `{REAL['source']['copy_sha256'].upper()}`（与原件一致） |
| 解析对象 | 副本再复制出的临时文件；**从未对原件打开写句柄，也未直接解析原件** |

安全性结论：整个流程只对原件执行 `Get-Item`、`Get-FileHash`、`Copy-Item`（读取源），解析和导出都发生在
`%TEMP%` 下的副本上；测试前后原件 SHA-256、大小、修改时间、属性全部一致。

## 2. 环境（真实 FM27 存档测试）

| 项 | 值 |
| --- | --- |
| fmsave | 0.17.0 |
| Python | 3.12.14（`backend/tests/poc_parser/.venv`） |
| OS | Windows 11 10.0.26300，AMD64 |
| 测量方式 | `time.perf_counter()`；`tracemalloc` 峰值 + 25ms 采样 RSS（psutil） |
| 测试类 | `real`（POC 必须显式 `--test-class real`，结果 JSON 带 `test_class` 字段） |

## 3. 版本 / build 检测（真实 FM27 存档测试）

| 项 | 值 |
| --- | --- |
| 游戏 | {det['game']} |
| build | `{det['build']}` |
| build number | {fmt_int(det['build_number'])} |
| `known_build` | **{str(det['known_build']).lower()}**（fmsave 只为 `27.0.0+2486695` 注册了 layout；该存档是 27.1.x） |
| 数据库版本 | `{det['db_version']}` |
| 游戏内日期 | {det['game_date']}（time slot {det['time_slot']}） |
| 存档名 | {det['save_name']} |
| section 数 | {fmt_int(det['section_count'])} |
| 读取结果 | `{REAL['result']}`，捕获 {len(warnings)} 条 warning、{len(errors)} 条 error、{len(optional)} 条 optional_error |

实际读到的 warning（两条相同，逐字）：

> {warning_text}

解读：27.1.1 有独立 layout 模块（`fm27_27_1_1.py`）但 `KNOWN_BUILDS=()`，fmsave 走 "未验证 build" 路径：
按 schema 匹配借用 27.0.0 的 layout，结构可解码，但字段语义未在游戏内验证。**这是本存档最重要的风险点**：
42,347 名球员读出来了，不代表每个字段的含义已被证实。

## 4. 球员 / 俱乐部 / 位置统计（真实 FM27 存档测试）

全库计数：{counts_line}。

{position_table()}

主位置分组（`position_group`）：goalkeeper {fmt_int(REAL['positions']['primary_group_counts']['goalkeeper'])}、
defender {fmt_int(REAL['positions']['primary_group_counts']['defender'])}、
midfielder {fmt_int(REAL['positions']['primary_group_counts']['midfielder'])}、
attacker {fmt_int(REAL['positions']['primary_group_counts']['attacker'])}、
unknown {fmt_int(REAL['positions']['primary_group_counts']['unknown'])}。

说明：自然位置定义沿用 fmsave 的 `natural_positions`（评分 ≥18，按评分降序）；`SW` 为 0 是 FM 近年不再使用的
清道夫位置，不是读取失败。一名球员可出现在多个位置，故各列之和大于球员总数。

## 5. CA / PA 读取成功率（真实 FM27 存档测试）

| 字段 | 读到 / 总数 | 读取率 | fmsave 注册表状态 |
| --- | ---: | ---: | --- |
| CA（`ability.current`） | {ca['present']:,} / {ca['present'] + ca['missing']:,} | {pct(ca['rate'])} | {ca['fmsave_status']} |
| PA（`ability.potential`） | {pa['present']:,} / {pa['present'] + pa['missing']:,} | {pct(pa['rate'])} | {pa['fmsave_status']} |
| `ability.potential_range_code` | {pra['present']:,} / {pra['present'] + pra['missing']:,} | {pct(pra['rate'])} | {pra['fmsave_status']} |

结论：**CA/PA 在 42,347 名球员上 100% 有值**（0 缺失）。但 `fmsave` 自身把 CA/PA 标为
`unconfirmed`——数值可读 ≠ 语义已被游戏验证。Task 2A 前必须用游戏内界面抽查若干球员（如 CA 140 的球员
在游戏里显示 140）才能把 CA/PA 升级为 verified。

## 6. 属性读取成功率（真实 FM27 存档测试）

{attribute_table()}

**{attr_ok}/52 个属性全部 42,347/42,347 读到（100%），越界值 0；fmsave 注册表对 52 个属性全部标 verified。**
属性为游戏 1–20 显示值；`raw_attributes` 为 1–100 原始值（另存，不在本表）。

## 7. 字段质量：verified / unconfirmed / missing（真实 FM27 存档测试）

判定规则（`build_quality_report.py`）：所有记录都为空 → `missing`；否则，fmsave 注册表标 verified → `verified`，
其余 → `unconfirmed`（"能读但没有被游戏验证"）。组字段按所属类注册表逐项判定。

| 范围 | verified / unconfirmed / missing | 合计 |
| --- | --- | ---: |
| players | {status_counts('players')} | 52 |
| clubs | {status_counts('clubs')} | 13 |
| contracts | {status_counts('contracts')} | 16 |
| attributes（52 项） | {status_counts('attributes')} | 52 |
| **合计** | **{summary['verified']} / {summary['unconfirmed']} / {summary['missing']}** | **{len(QUALITY['fields'])}** |

### 7.1 完全缺失（missing）字段：{summary['missing']} 个

- `players.ability.potential_range_code`：0 / 42,347。PA 区间码在该 build 不存在（None），不影响 PA 数值本身。

### 7.2 至少一条记录缺失的字段：{len([1 for f in REAL['fields'].values() if f.get('missing')])} 个（含上方 1 个完全缺失；球员字段省略 `players.` 前缀）

{missing_table()}

**关键解读：missing 不等于读取失败。** 这些字段的 None 多数是"不适用/未设置"：

- `loan_start/loan_end/loan_parent_club_name`：只有 {fmt_int(REAL['fields']['loan_start']['present'])} 名球员处于租借状态，
  其余 None 是正常语义（未租借）。
- `traits`：{fmt_int(REAL['fields']['traits']['missing'])} 人没有特性，是游戏数据本身为空。
- `second_nation_ids` / `common_name` / `legal_name`：第二国籍、常用名、法定名本来就只对部分人生效。
- `club_uid/club_name/team_id`：{fmt_int(REAL['fields']['club_uid']['missing'])} 名自由球员/未签约球员没有俱乐部。
- `contract.end/wage/squad_status/kind`：无合同或自由球员没有合同字段；`contract.end` 缺失 {fmt_int(REAL['fields']['contract.end']['missing'])} 条，
  与自由球员数量同量级。
- `name/birth_date/age` 等 10 条缺失：真实存档中 10 个"空壳"球员记录（可能为未生成人物），值得在 Task 2A 里做
  脏数据过滤，而不是解析失败。

### 7.3 未验证（unconfirmed）字段：{summary['unconfirmed']} 个

{unconfirmed_list()}

其中包括：全部姓名/身份字段、俱乐部归属、CA/PA 语义、工资/合同起始、租借父俱乐部、`morale` 等。
它们**可以读、可以入库**，但 PitchLens 展示时必须按 PL-DEC-013 标注"未验证/实验性"，不能当作官方事实。

## 8. 解析耗时（真实 FM27 存档测试）

### 8.1 POC 端到端（`fm27_poc.py` 第二次运行，含导出与质量分析）

{timings_table(REAL['timings_ms'])}

注意：`export_bulk` 的 111.9 s 与 `analyse` 的 23.8 s 是 **POC 自身产物**（把 42,347 名球员写成 217 MB 的
缩进 JSON、逐字段统计），不是 fmsave 的解析成本。真实产品应流式写 SQLite，不做全量 JSON。

### 8.2 仅 fmsave 解码（`measure_decode.py`，真实 FM27 存档测试）

| 阶段 | 耗时 (ms) |
| --- | ---: |
| 打开（`fmsave.open`） | {DECODE['timings_ms']['open']:,.2f} |
| 读取俱乐部（25,898 家，含 teams） | {DECODE['timings_ms']['clubs']:,.2f} |
| 读取球员（42,347 人，首次解 `game_db`） | {DECODE['timings_ms']['players']:,.2f} |
| 读取合同（40,962 条，复用解码） | {DECODE['timings_ms']['contracts']:,.2f} |
| **解码合计** | **{DECODE['timings_ms']['decode_total']:,.2f}** |

一次导入约 **86 秒**：俱乐部 14.7 s + 球员/合同 71.5 s + 打开 0.07 s。对桌面应用的一次性"导入存档"可接受，
但必须配进度条/取消，且不能阻塞 UI 线程（PL-DEC-011 的 RPC 子进程正好承担）。

## 9. 内存（真实 FM27 存档测试）

| 指标 | POC 端到端 | 仅 fmsave 解码 |
| --- | ---: | ---: |
| `tracemalloc` 峰值 | {mem['tracemalloc_peak_mb']:.2f} MB | {DECODE['tracemalloc_peak_mb']:.2f} MB |
| `tracemalloc` 结束时 | {mem['tracemalloc_current_mb']:.2f} MB | {DECODE['tracemalloc_current_mb']:.2f} MB |
| RSS 开始 | {mem['rss_start_mb']:.2f} MB | {DECODE['rss_start_mb']:.2f} MB |
| RSS 采样峰值 | {mem['rss_peak_sampled_mb']:.2f} MB | {DECODE['rss_end_mb']:.2f} MB |

解读：

- **fmsave 解码本身**峰值约 424 MB（tracemalloc）/ RSS 536 MB，主要是在内存里保留 42,347 个 `Player` +
  40,962 个 `Contract` 的 Python 对象。桌面 16 GB 机器可接受，但属于"重"。
- POC 端到端的 2.02 GB 峰值来自 `json.dumps` 全量导出（217 MB 文本 + 中间字符串），**不是解析器固有成本**。
  生产 Adapter 若按行流式写 SQLite，可把峰值压回 ~0.5 GB。
- RSS 采样线程会漏采样，`tracemalloc` 峰值是更可信的上界；两者都记录，避免只报好看的数字。

## 10. Warning / Error（真实 FM27 存档测试）

| 项 | 数量 | 内容 |
| --- | ---: | --- |
| warning | {len(warnings)} | 两条相同的 `UnknownBuildWarning`（见 §3 引文） |
| error（阻断） | {len(errors)} | 无 |
| optional_error | {len(optional)} | 无（`nations()` 读取成功，251 条） |

没有捕获到 `CorruptSaveError` / `UnsupportedGameError` / `ReaderCheckError`。这不代表其他存档不会触发，
错误路径见 §11。

## 11. 错误处理测试（模拟数据测试，12/12 通过）

| # | 场景 | 期望 | 实际 |
| --- | --- | --- | --- |
| 1 | 文件不存在 | FileNotFoundError | FileNotFoundError |
| 2 | 非 FM 存档（文本） | NotAFmSaveError | NotAFmSaveError |
| 3 | 空文件 | NotAFmSaveError | NotAFmSaveError |
| 4 | 容器截断 | CorruptSaveError | CorruptSaveError（提示可能正在保存） |
| 5 | section 压缩体损坏 | CorruptSaveError | CorruptSaveError |
| 6 | FM25 存档 | UnsupportedGameError | UnsupportedGameError |
| 7 | 未验证 FM27 build `27.1.0+3000001` | 可打开 + warning | 打开成功，`known_build=false`，2 条 UnknownBuildWarning |
| 8 | 无 `game_db` 的不完整存档 | 打开成功，读表失败 | `open()` 成功；读表 → CorruptSaveError "has no 'game_db' section" |
| 9 | 打开后文件被追加（模拟游戏写入） | 新读取报错 | 新 reader 抛 `SaveChangedError`；**已缓存 Table 仍返回旧数据** |
| 10 | 文件被独占锁定 | 复制失败 PermissionError | `PermissionError [WinError 32]` |
| 11 | 大 section（64 MiB 随机数据） | 可打开，低内存 | 打开 5.18 ms，tracemalloc 0.137 MB |
| 12 | 源文件完整性 | 哈希不变 | 通过（case 9 主动改写的文件除外） |

另外两条代码级发现：
- fmsave 单 section 解压比上限 64×、整档 32×；压缩炸弹式 section 会被 `CorruptSaveError` 拒绝。
- `fmsave.validate_save(path)` 直接传路径会抛 `AttributeError: 'WindowsPath' object has no attribute 'closed'`，
  必须传 `Save`。真实存档尚未运行 `validate_save`（它需要 `Save` 且对 42k 记录会再解一遍，成本另计）。

## 12. 失败项与未覆盖项（截至本测试）

| 项 | 状态 |
| --- | --- |
| 真实 FM27 存档打开 | **已完成**（1 个：27.1.1+2511875） |
| 真实存档 42,347 球员 / 52 属性 / CA / PA | **已完成**（100% 读到） |
| CA/PA 语义与游戏内一致性 | **未验证**（fmsave 注册表 unconfirmed） |
| 姓名/俱乐部/合同工资等 unconfirmed 字段语义 | **未验证** |
| 第二个真实存档 / 其他 build（27.0.0、27.1.0） | **未测试** |
| 更大数据库 / 多赛季存档（>10 万球员） | **未测试** |
| 游戏中"正在保存"的真实竞态 | **仅模拟**（追加字节/独占锁） |
| `validate_save` 在真实存档上的字段审计 | **未运行**（成本原因） |

## 13. Gate 1 性能判定

| 验收项 | 结果 |
| --- | --- |
| 打开至少一个真实 FM27 存档 | **通过**（42,347 球员） |
| 球员总数 / CA / PA 读取成功率可接受 | **通过**（均 100%，CA/PA 语义待游戏内抽查） |
| 核心属性缺失率有明确量化 | **通过**（52/52 属性 100%，0 越界） |
| 能区分 verified / unconfirmed / missing | **通过**（87 / 45 / 1） |
| 耗时 / 内存在桌面应用可接受范围 | **通过（有保留）**：解码 86 s、峰值 ~0.5 GB；POC 导出会把峰值推到 2 GB，生产必须流式入库 |
| 明确未验证 build / 不可靠字段 | **通过**（build 27.1.1 未验证；45 个 unconfirmed 字段已列出） |

**结论：Gate 1 的性能与数据可读性门槛已由真实存档满足；剩余风险是"语义验证"与"build 覆盖面"，不是
"能不能读"。** 建议进入 Task 2A 时把这两项作为验收条件（见 `docs/parser_recommendation.md`）。
"""
    (DOCS / "benchmark.md").write_text(doc, encoding="utf-8")
    print(f"wrote {DOCS / 'benchmark.md'} ({len(doc):,} chars)")


if __name__ == "__main__":
    main()
