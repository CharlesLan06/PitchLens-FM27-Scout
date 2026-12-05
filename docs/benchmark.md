# Benchmark：fmsave 0.17.0 解析 FM 存档（Task 1.5 / 文件 4）

> 本文混排三类证据，每条结论都标了类型，**不得**把模拟结果当真实存档验证：
>
> | 类型 | 数据集 |
> | --- | --- |
> | **真实 FM27 存档测试** | `D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm`（Copy → 解析副本） |
> | **模拟数据测试** | 上游 `career.py` 生成的 FM26 合成生涯；FM27 元数据存档；损坏/截断/锁定等 12 个错误场景 |
> | **代码级测试** | fmsave 源码阅读 + 直接调用 API 的隔离探针（`measure_decode.py`、`validate_save` 探针） |
>
> 原始证据：`docs/run_report_real_fm27.json`、`docs/data_quality_report.json`、
> `docs/decode_only_real_fm27.json`、`docs/run_report_fm26_simulated.json`、`docs/error_handling.json`。
> POC 源码：`backend/tests/poc_parser/`。本文由 `make_benchmark_doc.py` 从上述 JSON 自动渲染。

## 1. 真实存档身份与安全性（真实 FM27 存档测试）

| 项 | 值 |
| --- | --- |
| 原存档路径 | `D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm` |
| 文件大小 | 117,663,796 B（约 112.2 MiB） |
| 原存档最后修改时间 | 2026-12-02 21:02:14（测试前记录） |
| 原存档属性 | Archive（测试前记录，测试后未变） |
| SHA-256（测试前） | `65134A1E098367D144D972DB7833BB50AB4AEB9E894F4FB4E3FDAFDC33C1EBE3` |
| SHA-256（测试后） | `65134A1E098367D144D972DB7833BB50AB4AEB9E894F4FB4E3FDAFDC33C1EBE3` |
| 原件是否被修改 | **否**（哈希一致，`unchanged=true`） |
| 副本路径 | `backend/tests/poc_parser/tmp_saves/Lan Charles-阿斯顿维拉 (v03).fm` |
| 副本 SHA-256 | `65134A1E098367D144D972DB7833BB50AB4AEB9E894F4FB4E3FDAFDC33C1EBE3`（与原件一致） |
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
| 游戏 | FM27 |
| build | `27.1.1+2511875` |
| build number | 2,511,875 |
| `known_build` | **false**（fmsave 只为 `27.0.0+2486695` 注册了 layout；该存档是 27.1.x） |
| 数据库版本 | `27.0.0+0` |
| 游戏内日期 | 2027-09-23（time slot 0） |
| 存档名 | Lan Charles-阿斯顿维拉 |
| section 数 | 80 |
| 读取结果 | `ok`，捕获 2 条 warning、0 条 error、0 条 optional_error |

实际读到的 warning（两条相同，逐字）：

> copy.fm was saved by FM27 build 27.1.1+2511875, an unverified build: fmsave 0.17.0 has no full set of layouts for it. It borrows matching layouts from 27.0.0+2486695 where it has no build-specific layout, and tries an available FM27 layout when the schema differs. Readers warn about failed checks by default. Please report problems at https://github.com/rhiever/fmsave/issues. FM27 coverage: structural checks are not semantic or in-game verification. Run fmsave validate SAVE --json for FM27 field statuses.

解读：27.1.1 有独立 layout 模块（`fm27_27_1_1.py`）但 `KNOWN_BUILDS=()`，fmsave 走 "未验证 build" 路径：
按 schema 匹配借用 27.0.0 的 layout，结构可解码，但字段语义未在游戏内验证。**这是本存档最重要的风险点**：
42,347 名球员读出来了，不代表每个字段的含义已被证实。

## 4. 球员 / 俱乐部 / 位置统计（真实 FM27 存档测试）

全库计数：球员 42,347 · 俱乐部 25,898 · 合同 40,962 · 停赛 213 · 国家 251。

| 位置 | GK | SW | DL | DC | DR | DM | ML | MC | MR | AML | AMC | AMR | STC | WBL | WBR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 自然位置（评分 ≥18） | 4,494 | 0 | 3,246 | 7,880 | 3,432 | 4,692 | 769 | 7,575 | 880 | 4,188 | 4,153 | 4,249 | 6,279 | 1,504 | 1,375 |
| 评分 ≥15 | 4,494 | 0 | 4,933 | 9,330 | 5,168 | 8,189 | 3,626 | 10,958 | 3,907 | 7,850 | 7,989 | 7,859 | 8,326 | 3,114 | 3,141 |

主位置分组（`position_group`）：goalkeeper 4,494、
defender 13,904、
midfielder 9,477、
attacker 14,472、
unknown 0。

说明：自然位置定义沿用 fmsave 的 `natural_positions`（评分 ≥18，按评分降序）；`SW` 为 0 是 FM 近年不再使用的
清道夫位置，不是读取失败。一名球员可出现在多个位置，故各列之和大于球员总数。

## 5. CA / PA 读取成功率（真实 FM27 存档测试）

| 字段 | 读到 / 总数 | 读取率 | fmsave 注册表状态 |
| --- | ---: | ---: | --- |
| CA（`ability.current`） | 42,347 / 42,347 | 100.00% | unconfirmed |
| PA（`ability.potential`） | 42,347 / 42,347 | 100.00% | unconfirmed |
| `ability.potential_range_code` | 0 / 42,347 | 0.00% | unconfirmed |

结论：**CA/PA 在 42,347 名球员上 100% 有值**（0 缺失）。但 `fmsave` 自身把 CA/PA 标为
`unconfirmed`——数值可读 ≠ 语义已被游戏验证。Task 2A 前必须用游戏内界面抽查若干球员（如 CA 140 的球员
在游戏里显示 140）才能把 CA/PA 升级为 verified。

## 6. 属性读取成功率（真实 FM27 存档测试）

| 属性 | 分组 | 读到 / 总数 | 读取率 |
| --- | --- | ---: | ---: |
| `corners` | technical | 42,347 / 42,347 | 100.00% |
| `crossing` | technical | 42,347 / 42,347 | 100.00% |
| `dribbling` | technical | 42,347 / 42,347 | 100.00% |
| `finishing` | technical | 42,347 / 42,347 | 100.00% |
| `first_touch` | technical | 42,347 / 42,347 | 100.00% |
| `free_kick_taking` | technical | 42,347 / 42,347 | 100.00% |
| `heading` | technical | 42,347 / 42,347 | 100.00% |
| `long_shots` | technical | 42,347 / 42,347 | 100.00% |
| `long_throws` | technical | 42,347 / 42,347 | 100.00% |
| `marking` | technical | 42,347 / 42,347 | 100.00% |
| `off_the_ball` | technical | 42,347 / 42,347 | 100.00% |
| `passing` | technical | 42,347 / 42,347 | 100.00% |
| `penalty_taking` | technical | 42,347 / 42,347 | 100.00% |
| `tackling` | technical | 42,347 / 42,347 | 100.00% |
| `technique` | technical | 42,347 / 42,347 | 100.00% |
| `aerial_reach` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `command_of_area` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `communication` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `eccentricity` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `handling` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `kicking` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `one_on_ones` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `punching` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `reflexes` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `rushing_out` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `throwing` | goalkeeping | 42,347 / 42,347 | 100.00% |
| `aggression` | mental | 42,347 / 42,347 | 100.00% |
| `anticipation` | mental | 42,347 / 42,347 | 100.00% |
| `bravery` | mental | 42,347 / 42,347 | 100.00% |
| `composure` | mental | 42,347 / 42,347 | 100.00% |
| `concentration` | mental | 42,347 / 42,347 | 100.00% |
| `decisions` | mental | 42,347 / 42,347 | 100.00% |
| `determination` | mental | 42,347 / 42,347 | 100.00% |
| `flair` | mental | 42,347 / 42,347 | 100.00% |
| `leadership` | mental | 42,347 / 42,347 | 100.00% |
| `positioning` | mental | 42,347 / 42,347 | 100.00% |
| `teamwork` | mental | 42,347 / 42,347 | 100.00% |
| `vision` | mental | 42,347 / 42,347 | 100.00% |
| `work_rate` | mental | 42,347 / 42,347 | 100.00% |
| `acceleration` | physical | 42,347 / 42,347 | 100.00% |
| `agility` | physical | 42,347 / 42,347 | 100.00% |
| `balance` | physical | 42,347 / 42,347 | 100.00% |
| `jumping_reach` | physical | 42,347 / 42,347 | 100.00% |
| `natural_fitness` | physical | 42,347 / 42,347 | 100.00% |
| `pace` | physical | 42,347 / 42,347 | 100.00% |
| `stamina` | physical | 42,347 / 42,347 | 100.00% |
| `strength` | physical | 42,347 / 42,347 | 100.00% |
| `consistency` | hidden | 42,347 / 42,347 | 100.00% |
| `dirtiness` | hidden | 42,347 / 42,347 | 100.00% |
| `important_matches` | hidden | 42,347 / 42,347 | 100.00% |
| `injury_proneness` | hidden | 42,347 / 42,347 | 100.00% |
| `versatility` | hidden | 42,347 / 42,347 | 100.00% |

**52/52 个属性全部 42,347/42,347 读到（100%），越界值 0；fmsave 注册表对 52 个属性全部标 verified。**
属性为游戏 1–20 显示值；`raw_attributes` 为 1–100 原始值（另存，不在本表）。

## 7. 字段质量：verified / unconfirmed / missing（真实 FM27 存档测试）

判定规则（`build_quality_report.py`）：所有记录都为空 → `missing`；否则，fmsave 注册表标 verified → `verified`，
其余 → `unconfirmed`（"能读但没有被游戏验证"）。组字段按所属类注册表逐项判定。

| 范围 | verified / unconfirmed / missing | 合计 |
| --- | --- | ---: |
| players | 25 / 26 / 1（共 52） | 52 |
| clubs | 2 / 11 / 0（共 13） | 13 |
| contracts | 8 / 8 / 0（共 16） | 16 |
| attributes（52 项） | 52 / 0 / 0（共 52） | 52 |
| **合计** | **87 / 45 / 1** | **133** |

### 7.1 完全缺失（missing）字段：1 个

- `players.ability.potential_range_code`：0 / 42,347。PA 区间码在该 build 不存在（None），不影响 PA 数值本身。

### 7.2 至少一条记录缺失的字段：37 个（含上方 1 个完全缺失；球员字段省略 `players.` 前缀）

| PitchLens 字段 | 缺失条数 | 读到条数 | 读取率 |
| --- | ---: | ---: | ---: |
| `ability.potential_range_code` | 42,347 | 0 | 0.00% |
| `loan_end` | 41,207 | 1,140 | 2.69% |
| `loan_parent_club_name` | 41,207 | 1,140 | 2.69% |
| `loan_start` | 41,207 | 1,140 | 2.69% |
| `common_name` | 39,542 | 2,805 | 6.62% |
| `traits` | 29,374 | 12,973 | 30.63% |
| `second_nation_ids` | 28,485 | 13,862 | 32.73% |
| `legal_name` | 28,353 | 13,994 | 33.05% |
| `positions.accomplished` | 20,387 | 21,960 | 51.86% |
| `transfer_value` | 9,621 | 32,726 | 77.28% |
| `club_join_date` | 8,115 | 34,232 | 80.84% |
| `contract.end` | 4,943 | 37,404 | 88.33% |
| `contract.kind` | 2,720 | 39,627 | 93.58% |
| `club_name` | 2,675 | 39,672 | 93.68% |
| `club_short_name` | 2,675 | 39,672 | 93.68% |
| `club_uid` | 2,675 | 39,672 | 93.68% |
| `on_loan` | 2,675 | 39,672 | 93.68% |
| `team_id` | 2,675 | 39,672 | 93.68% |
| `contract.squad_status` | 1,730 | 40,617 | 95.91% |
| `contract.club_name` | 1,728 | 40,619 | 95.92% |
| `contract.wage` | 1,728 | 40,619 | 95.92% |
| `contract.start` | 1,392 | 40,955 | 96.71% |
| `contract.clauses_count` | 1,385 | 40,962 | 96.73% |
| `age` | 10 | 42,337 | 99.98% |
| `birth_date` | 10 | 42,337 | 99.98% |
| `first_name` | 10 | 42,337 | 99.98% |
| `full_name` | 10 | 42,337 | 99.98% |
| `last_name` | 10 | 42,337 | 99.98% |
| `name` | 10 | 42,337 | 99.98% |
| `nation_database_id` | 10 | 42,337 | 99.98% |
| `nation_id` | 10 | 42,337 | 99.98% |
| `personality.adaptability` | 10 | 42,337 | 99.98% |
| `personality.ambition` | 10 | 42,337 | 99.98% |
| `personality.loyalty` | 10 | 42,337 | 99.98% |
| `personality.professionalism` | 10 | 42,337 | 99.98% |
| `personality.temperament` | 10 | 42,337 | 99.98% |
| `unique_id` | 6 | 42,341 | 99.99% |

**关键解读：missing 不等于读取失败。** 这些字段的 None 多数是"不适用/未设置"：

- `loan_start/loan_end/loan_parent_club_name`：只有 1,140 名球员处于租借状态，
  其余 None 是正常语义（未租借）。
- `traits`：29,374 人没有特性，是游戏数据本身为空。
- `second_nation_ids` / `common_name` / `legal_name`：第二国籍、常用名、法定名本来就只对部分人生效。
- `club_uid/club_name/team_id`：2,675 名自由球员/未签约球员没有俱乐部。
- `contract.end/wage/squad_status/kind`：无合同或自由球员没有合同字段；`contract.end` 缺失 4,943 条，
  与自由球员数量同量级。
- `name/birth_date/age` 等 10 条缺失：真实存档中 10 个"空壳"球员记录（可能为未生成人物），值得在 Task 2A 里做
  脏数据过滤，而不是解析失败。

### 7.3 未验证（unconfirmed）字段：45 个

`players.uid`、`players.unique_id`、`players.name`、`players.first_name`、`players.last_name`、`players.common_name`、`players.full_name`、`players.legal_name`、`players.birth_date`、`players.age`、`players.nation_id`、`players.nation_database_id`、`players.height_cm`、`players.club_uid`、`players.club_name`、`players.club_short_name`、`players.team_id`、`players.club_join_date`、`players.ability.current`、`players.ability.potential`、`players.morale`、`players.transfer_value_state`、`players.loan_parent_club_name`、`players.contract.club_name`、`players.contract.wage`、`players.contract.start`、`clubs.uid`、`clubs.unique_id`、`clubs.name`、`clubs.short_name`、`clubs.nation_id`、`clubs.fa_nation_id`、`clubs.city_id`、`clubs.teams_count`、`clubs.parent_club_uid`、`clubs.parent_club_name`、`clubs.gender`、`contracts.player_uid`、`contracts.player_name`、`contracts.club_uid`、`contracts.club_name`、`contracts.team_id`、`contracts.wage`、`contracts.start`、`contracts.chain_length`

其中包括：全部姓名/身份字段、俱乐部归属、CA/PA 语义、工资/合同起始、租借父俱乐部、`morale` 等。
它们**可以读、可以入库**，但 PitchLens 展示时必须按 PL-DEC-013 标注"未验证/实验性"，不能当作官方事实。

## 8. 解析耗时（真实 FM27 存档测试）

### 8.1 POC 端到端（`fm27_poc.py` 第二次运行，含导出与质量分析）

| 阶段 | 耗时 (ms) |
| --- | ---: |
| 复制存档（原件只读 → 临时副本） | 73.24 |
| 打开 + 版本检测（`fmsave.open()`） | 62.34 |
| （其中打开本身） | 58.63 |
| 读取俱乐部（`clubs()`） | 17,689.64 |
| 读取国家（`nations()`，可选） | 716.24 |
| 读取球员（`players()`，首次解 `game_db`） | 95,810.47 |
| 读取合同（`contracts()`，复用解码） | 0.01 |
| 读取停赛（`suspensions()`，复用解码） | 0.00 |
| 展平为 PitchLens dict（POC 内存模型） | 10,909.12 |
| 质量分析（逐字段 missing/unconfirmed 统计） | 23,837.18 |
| 导出全量 players.json + players.csv（POC 产物） | 111,888.14 |
| 导出 sample_output.json/csv | 17.07 |
| 总计（POC 端到端） | 268,191.35 |

注意：`export_bulk` 的 111.9 s 与 `analyse` 的 23.8 s 是 **POC 自身产物**（把 42,347 名球员写成 217 MB 的
缩进 JSON、逐字段统计），不是 fmsave 的解析成本。真实产品应流式写 SQLite，不做全量 JSON。

### 8.2 仅 fmsave 解码（`measure_decode.py`，真实 FM27 存档测试）

| 阶段 | 耗时 (ms) |
| --- | ---: |
| 打开（`fmsave.open`） | 73.66 |
| 读取俱乐部（25,898 家，含 teams） | 14,669.36 |
| 读取球员（42,347 人，首次解 `game_db`） | 71,549.61 |
| 读取合同（40,962 条，复用解码） | 0.02 |
| **解码合计** | **86,292.65** |

一次导入约 **86 秒**：俱乐部 14.7 s + 球员/合同 71.5 s + 打开 0.07 s。对桌面应用的一次性"导入存档"可接受，
但必须配进度条/取消，且不能阻塞 UI 线程（PL-DEC-011 的 RPC 子进程正好承担）。

## 9. 内存（真实 FM27 存档测试）

| 指标 | POC 端到端 | 仅 fmsave 解码 |
| --- | ---: | ---: |
| `tracemalloc` 峰值 | 2021.21 MB | 424.32 MB |
| `tracemalloc` 结束时 | 538.71 MB | 185.32 MB |
| RSS 开始 | 43.32 MB | 37.88 MB |
| RSS 采样峰值 | 630.36 MB | 536.30 MB |

解读：

- **fmsave 解码本身**峰值约 424 MB（tracemalloc）/ RSS 536 MB，主要是在内存里保留 42,347 个 `Player` +
  40,962 个 `Contract` 的 Python 对象。桌面 16 GB 机器可接受，但属于"重"。
- POC 端到端的 2.02 GB 峰值来自 `json.dumps` 全量导出（217 MB 文本 + 中间字符串），**不是解析器固有成本**。
  生产 Adapter 若按行流式写 SQLite，可把峰值压回 ~0.5 GB。
- RSS 采样线程会漏采样，`tracemalloc` 峰值是更可信的上界；两者都记录，避免只报好看的数字。

## 10. Warning / Error（真实 FM27 存档测试）

| 项 | 数量 | 内容 |
| --- | ---: | --- |
| warning | 2 | 两条相同的 `UnknownBuildWarning`（见 §3 引文） |
| error（阻断） | 0 | 无 |
| optional_error | 0 | 无（`nations()` 读取成功，251 条） |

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
| 能区分 verified / unconfirmed / missing | **通过**（Gate 1 记录 87 / 45 / 1；Task 2A 四态重分类后为 87 / 45 / 0 / 1） |
| 耗时 / 内存在桌面应用可接受范围 | **通过（有保留）**：解码 86 s、峰值 ~0.5 GB；POC 导出会把峰值推到 2 GB，生产必须流式入库 |
| 明确未验证 build / 不可靠字段 | **通过**（build 27.1.1 未验证；45 个 unconfirmed 字段已列出） |

**结论：Gate 1 的性能与数据可读性门槛已由真实存档满足；剩余风险是"语义验证"与"build 覆盖面"，不是
"能不能读"。** 建议进入 Task 2A 时把这两项作为验收条件（见 `docs/parser_recommendation.md`）。

> 注：Task 2A 按 Gate 1 第 3 条把 `ability.potential_range_code` 从 `missing` 重分类为 `not_applicable`，
> 因此 `docs/data_quality_report.json` 的 `summary` 已更新为 **87 / 45 / 0 / 1**。本文件 §7、§13 保留
> Gate 1 当时的 POC 记录（87 / 45 / 1）作为历史对照。

## 14. Task 2A 正式导入性能基线

本节是 Task 2A 的验收基线，也是 Task 2B 的对照参考。测试时间 2026-12-04，Windows 11，Python 3.12.14，
SQLite（Python 标准库），SQLAlchemy 2.1.9，fmsave 0.17.0，adapter 2a.1。真实存档与 Gate 1 相同：

- 文件：`Lan Charles-阿斯顿维拉 (v03).fm`，117,663,796 字节；
- SHA-256：`65134a1e098367d144d972db7833bb50ab4aeb9e894f4fb4e3fdafdc33c1ebe3`；
- FM27 build `27.1.1+2511875`，`known_build=false`，实验性导入；
- 42,347 球员 / 25,898 俱乐部 / 251 国家。

### 14.1 导入命令

```powershell
python -m pitchlens_backend --db var\real_optimized.db import-save `
  "tests\poc_parser\tmp_saves\Lan Charles-阿斯顿维拉 (v03).fm" --memory --json
```

`--memory` 用 `tracemalloc` 记录 Python 分配峰值，并采样进程 RSS；会带来少量额外开销，但两次对比运行都
使用同一开关，因此相对比较有效。

### 14.2 写入路径对比

第一版 `_upsert_*` 使用 SQLAlchemy 多行 `.values(rows)`，每个 chunk 编译成一条带数万 bind 参数的
`INSERT ... ON CONFLICT DO UPDATE`。改为 DBAPI executemany（`session.execute(stmt, rows)`，每条语句
参数固定）后：

| 指标 | 多行 VALUES（首版） | executemany（优化后） |
| --- | ---: | ---: |
| 总耗时 | 186,231.77 ms | **129,146.74 ms** |
| nations 阶段 | 780.64 ms | 707.67 ms |
| clubs 阶段 | 50,364.82 ms | **18,463.85 ms** |
| players 阶段 | 134,146.08 ms | **109,026.18 ms** |
| tracemalloc 峰值 | 445,964,196 B | 446,560,388 B |

优化后总耗时下降 30.6%，峰值内存基本不变。原因是多行 VALUES 的编译/绑定成本随 chunk 行数快速增长，
而 executemany 复用同一编译结果。

### 14.3 最终基线（含 `club.uid` 质量修复）

`club.uid` 的覆盖统计曾因规范化键名（`club_uid`）与字段名（`uid`）不一致被误判为 `missing`，修复后重跑：

| 指标 | 结果 |
| --- | ---: |
| 状态 | `ready`（单事务提交） |
| players / snapshots | 42,347 / 42,347（distinct `player_uid` = 42,347） |
| clubs / nations | 25,898 / 251 |
| `field_quality` 行数 | 86（player 70 + club 13 + nation 3，聚合行） |
| quality 汇总 | verified 59 / unconfirmed 25 / missing 1 / not_applicable 1 |
| copy | 186.87 ms |
| detect | 172.33 ms |
| nations | 728.69 ms |
| clubs | 18,224.51 ms |
| players | 109,605.35 ms |
| finalize | 412.19 ms |
| **总耗时** | **129,476.42 ms（约 129.5 s）** |
| tracemalloc 峰值 | **446,560,794 B（约 426 MiB / 446 MB）** |
| 进程 RSS 观测峰值 | 约 681 MB |
| 数据库文件 | 126,099,456 B |
| 警告 | 1 条 `UnknownBuildWarning`（27.1.1 未注册） |

quality 中唯一的 `missing` 是 `nation.name`（存档没有国家名表）；唯一的 `not_applicable` 是
`player.ability.potential_range_code`（FM27 不发布有意义的潜力区间代码）；`club.uid` 修复后为
`unconfirmed`，不再是 `missing`。42,337 条 snapshot 为 `unconfirmed`、10 条为 `missing`（缺姓名/生日等
身份字段的空壳记录），没有 snapshot 被标为 `verified`——这是实验性 build + CA/PA 未语义验证的预期结果。

### 14.4 内存判定（Gate 1 第 4 条）

- Gate 1 的 fmsave 解码峰值：tracemalloc 424.32 MB；
- 1.5× 目标：约 636 MB；
- Task 2A 实测：446.56 MB，约为解码峰值的 **1.05×**，低于 636 MB；
- 若按进程 RSS 口径：解码 536.30 MB，1.5× 为约 804 MB；导入观测约 681 MB，为 **1.27×**。

实现上，adapter 的 `iter_players()` 逐条 yield 规范化字典，service 每 1,000 条写一个 chunk，整个导入在
**一个 SQLite 事务**内完成；没有构造全量 player list，也没有全量 JSON 导出。POC 的 2 GB 峰值来自
`json.dumps` 全量导出，不是正式导入的路径。

### 14.5 耗时分解与判定

| 组成 | 耗时 |
| --- | ---: |
| fmsave 解码（Gate 1 同口径） | 86,292.65 ms |
| adapter 规范化 + Pydantic 校验 + JSON 构造 + SQLite 写入 | 约 43,183.77 ms |
| **合计** | **129,476.42 ms** |

额外做了一个微基准（42,347 条 snapshot 形状的记录、单事务）：保留全部二级索引 1.79 s，删除 7 个二级索引
1.29 s，只差 0.5 s。结论是 SQLite 索引维护不是瓶颈；43 s 的增量主要来自逐球员规范化、Pydantic 校验和
JSON 字典构造。删除索引不会把总耗时拉回 86 s，因此不采纳。

**判定：** Gate 1 第 5 条要求的“86 s 解码 + 写入时间”已按“解码基线 + 实测写入”记录：

- 如果 86 s 被理解为**仅解码**，则 Task 2A 总耗时 129.5 s 属于“86 s 解码 + 43 s 写入/规范化”，没有超过
  该基线的合理增量；
- 如果 86 s 被理解为**全量导入总耗时上限**，则 Task 2A 实测 129.5 s，超出 1.50×，**不满足**该口径。原因
  是 86 s 本身只覆盖 `fmsave` 解码，未包含规范化、校验和落库；在不跳过的前提下无法压到 86 s 以内。

本机 `player.search` 分页和 `player.compare` 尚未实现（Task 2B 范围），其 ≤300 ms / ≤1 s 的指标无法在
2A 验收；本文件先把导入基线固定下来，供 2B 对照（2B 已实现并验收，见 §15）。

### 14.6 正确性与完整性检查

- 单事务导入成功，`save_imports.status='ready'`，无重复 `(save_import_id, player_uid)`；
- 重复导入同一文件按 `file_hash` 命中已有 ready 记录，返回 `duplicate=true`，不新增 snapshot；
- 失败导入（fixture 注入 players section 解码错误）回滚全部业务行，只保留一条 `failed` 导入记录和
  `field_quality` 的 section 错误行；
- 导入只读复制件，源文件 SHA-256、大小和 mtime 不变；
- Alembic 迁移 `fd106a8d56a1` 可在空库创建全部 12 张表（含 `schema_migrations`），重复 `upgrade head` 幂等；
- `pytest -q`：32 passed。

## 15. Task 2B RPC / 检索 / 比较性能验收

测试时间 2026-12-04，环境与 §14 相同（Windows 11，AMD64，Python 3.12.14，SQLAlchemy 2.1.9，SQLite WAL）。
数据为真实存档重新导入的 `backend/var/real.db`：导入 id `8bd76054-e4a6-40d8-81f8-d073f9eee900`，
42,347 球员 / 25,898 俱乐部 / 251 国家；字段质量聚合 verified 59 / unconfirmed 25 / missing 1 /
not_applicable 1（本节测量时国家名尚未补全映射，因此 name 为空、状态 unconfirmed）。

2026-12-05 为落地 `nation.name` 外部映射，用同一存档加 `--nation-map docs/nation_name_map.csv` 重新导入
（该 CSV 当次位于 `docs/`；随后已收敛为单一来源 `backend/pitchlens_backend/resources/nation_name_map.csv`，
`docs` 下副本删除，见 `docs/nation_name_map.md`），
导入 id 变为 `b4146b03-2019-4eb3-bd6d-737b21f7bf82`，`nations.name` 227/251。下表性能数字是在映射前同一
数据集上测得：球员/俱乐部/国家规模、索引与查询路径均未变化（仅国家名标签补全，另 `nation_name` 增加
`#<nation_id>` 占位筛选），故未重跑表格。

2026-12-05 同日完成 CA/PA 17/20 人工对拍并由用户批准升级（PL-DEC-025）：`ability.current` /
`ability.potential` 两行升为 verified，该库 `quality_json` 变为 verified 288 / unconfirmed 48（其余不变）。
查询结构与性能路径不变，上表数字仍适用；`player.get` / `player.compare` 仅状态标签由 unconfirmed 变为
verified。

测量脚本为本地未跟踪的 `backend/var/measure_2b.py`：每个场景先预热 2 次，再取 8 次，报告 p50 / p95 /
max（毫秒）。查询走 RPC handler 同款调用链（`SaveRepository`/`PlayerRepository` + `player_view`）。

### 15.1 player.search（目标：单页 ≤300 ms）

| 场景 | 命中 | p50 | p95 | max |
| --- | --- | --- | --- | --- |
| 默认按姓名，第 1 页/50 | 42,347 | 16.0 | 57.7 | 57.7 |
| 默认按姓名，第 847 页/50（深分页） | 42,347 | 25.3 | 26.4 | 26.4 |
| page_size=200，第 1 页 | 42,347 | 22.0 | 23.1 | 23.1 |
| 关键词 “a” + 年龄 18–23 + CA 降序 | 13,131 | 153.9 | 194.0 | 194.0 |
| 位置 STC/AMR + CA 140–180 | 352 | 22.8 | 28.6 | 28.6 |
| 国家 170（6,337 人）按 CA 降序 | 6,337 | 60.6 | 62.6 | 62.6 |
| 俱乐部名含 “United” + 后卫 | 1 | 84.3 | 90.4 | 90.4 |
| 按年龄降序，第 10 页 | 42,347 | 15.5 | 18.4 | 18.4 |

实现说明：

- 新增迁移 `9c1f2a7b4d10`，为 `(save_import_id, name COLLATE NOCASE, player_uid)` 建有序索引，默认排序与
  深分页走覆盖索引；
- 无筛选时 SQL 排序 + `LIMIT/OFFSET`；有筛选时先取 `(player_uid, sort_key)`，在 Python 中按“NULL 最后、
  uid 升序兜底”排序后切片，缩小 IN 查询回表（见 `PlayerRepository.search` 的两条路径）；
- 名称排序不再 JOIN `nations`（JOIN 会让 42k 行逐行回表，深分页约 0.5 s），国家名由一次 `nation_names()`
  查询补全；`nation_name` 筛选改为 `nation_id IN (SELECT …)`。

### 15.2 player.compare（目标：2–6 人 ≤1 s）

| 场景 | 指标数 | p50 | p95 | 单次 elapsed_ms |
| --- | --- | --- | --- | --- |
| 2 人 | 52 | 4.0 | 44.1 | 4.476 |
| 4 人 | 52 | 5.2 | 6.6 | 4.720 |
| 6 人 | 52 | 6.3 | 6.9 | 4.837 |
| 6 人 + 自定义权重 | 52 | 8.2 | 8.9 | 7.832 |

比较逻辑只在 `engines/comparison.py`；handler 只负责取快照、拼字段级状态并校验输出。

### 15.3 其他 RPC 操作（无验收指标，供 UI 参考）

| 操作 | 结果 |
| --- | --- |
| `player.get` | p50 2.6 ms（52 属性 + 位置 + 合同） |
| `save.summary` | p50 641.6 ms（对 42k 行做计数/均值聚合） |
| `export.players_csv`（42,347 行） | 2,659 ms，6,185,912 字节 |
| `export.players_xlsx`（42,347 行） | 8,786 ms，3,121,287 字节 |

### 15.4 导入重跑观察（不替换 §14 基线）

为 2B 验收重新导入同一存档并启用有序索引：`players_ms` 24,740 ms，总耗时 30,487 ms（30.5 s），
为热缓存、无 `--memory` 的一次观测。**正式导入基线仍按 §14 的 129.5 s 记录**，本节不改变既有口径。

### 15.5 正确性检查

- `pytest -q`：93 passed（含 4 项 `perf` 标记的真实数据验收）；无 `var/real.db` 时 4 项自动 skip；
- `pitchlens rpc-serve` 独立启动，单行 NDJSON 请求/stdout 响应正常，日志全部在 stderr，退出码 0；
- `save.import` 通过 RPC 触发时可收到单调不回退的 progress，cancel 后返回 `cancelled` 且不残留业务行；
- 52 项属性字段级 verified、CA/PA 在 build `27.1.1+2511875` 上经人工对拍升级为 verified（PL-DEC-025）、
  缺失值 → missing、potential_range_code → not_applicable；
- 国家名 label 回退顺序 `name → #<nation_id> → "Unknown"`，不返回空字符串。

## 16. Task 4 打包与发布验收（2026-12-05）

环境：Windows 11 x64（10.0.26100），Node 24.16.0，pnpm 12.23.0，Python 3.12.14，
PyInstaller 6.16.0，electron-builder 26.18.0，Electron 45.6.1。数据为真实存档副本
（117,663,796 B，FM27 build `27.1.1+2511875`）。

### 16.1 PyInstaller onedir sidecar

| 项 | 结果 |
| --- | --- |
| 产物 | `backend/packaging/dist/pitchlens-backend/`，onedir |
| 大小 | **40.5 MiB**（86 个文件），主 exe 11.6 MiB |
| 随包资源 | `pitchlens_backend/resources/nation_name_map.csv`（229 条）、`alembic.ini`、3 个迁移脚本 |
| 启动到 RPC ready | **1.54 s**（`save.list` 首次响应） |
| Alembic | 首次启动执行 3 个迁移，`schema_migrations` = 1 行，12 张表齐全 |
| 协议 | stdout 只有 NDJSON 响应；日志全部 stderr；`verify-sidecar.py` 通过 |
| fmsave | `0.17.0`（copy_metadata 生效，未退化为 `0.0.0+unknown`） |

构建脚本 `scripts/build-sidecar.ps1` 额外执行 `--check-bundle`，校验 `_MEIPASS` 下
`alembic.ini`、迁移版本数与国家映射条目数，结果写入 `backend/packaging/dist/build-report.json`。

### 16.2 安装包

| 项 | 结果 |
| --- | --- |
| 产物 | `apps/desktop/release/PitchLens-Setup-1.0.0-rc1-x64.exe` |
| 大小 | **141,831,948 B（135.26 MiB）** |
| 解包后 | 418,823,408 B（约 399 MiB） |
| SHA256 | `fa46120c82b7724f957f1006ea610c3844a5a4d826cd286f199abf7156eaec38` |
| appId / 目标 | `com.pitchlens.desktop` / NSIS Windows x64 |
| 安装方式 | 静默安装测试 `/S /D=E:\pitchlens-installed`，退出码 0 |

安装目录抽查：`resources/app.asar` 仅含 `dist/**` 与 `package.json`；sidecar 位于
`resources/sidecar/pitchlens-backend/`；`nation_name_map.csv` 位于
`resources/sidecar/pitchlens-backend/_internal/pitchlens_backend/resources/`，安装后可读。
安装包与解包目录均**不含** `docs/screenshots/`、`backend/var/`、`backend/tests/`、
`real.db`、`demo-desktop.db`、`tmp_saves/`、`.fm` 存档或开发态 `node_modules`。

### 16.3 安装后端到端验收（packaged.spec.ts）

启动方式：直接执行安装后的 `PitchLens.exe`，`PATH` 仅保留 `System32`（无 Python/Node/pnpm），
临时 userData 模拟首次启动；测试命令：

```powershell
$env:PITCHLENS_PACKAGED_EXE='E:\pitchlens-installed\PitchLens.exe'
pnpm exec playwright test --project=packaged
```

| 步骤 | 结果 |
| --- | --- |
| 首次启动到应用外壳 | **722 ms**（多次观测 722–1,244 ms；首次冷启动含 Defender 扫描约 4.0 s） |
| 空状态 | 导入页显示“暂无导入记录” |
| 导入真实存档副本 | 31.1 s，42,347 球员 / 25,898 俱乐部；注册口径 86 行 62/23/0/1，全量口径 337 行 291/23/0/23 |
| 球员库 | 42,347 人；首行国籍显示 `Norway`；档案 52 项属性，CA/PA `data-status=verified` |
| 比较页 | 搜索 “a” 531 ms，添加 2 人，雷达图与热力图 canvas 渲染，图例 11 档发散色阶，汇总含“偏高” |
| 比较方案 | 保存成功；重启后加载方案恢复 2 人与权重 |
| 重启 | 747 ms，导入记录与方案持久化 |
| 导出 CSV | 42,347 行，**9,533,855 B**，`export.players_csv` 3,229 ms；表头 `player_uid,name,...` |
| sidecar 清理 | 关闭窗口后 `pitchlens-backend` 进程 15 s 内消失（两次启动/关闭均验证） |

整条用例 **46.0 s 通过**，无重试。

> **环境说明**：以上为**开发机模拟，非真正干净环境**。干净性通过“只给 `System32` 的 PATH +
> 全新 userData”模拟，未使用独立虚拟机；Windows 上未安装 Python/Node 的机器仍需独立复测。

### 16.4 回归

- `pytest -q`：130 passed（含真实数据 perf/验收用例）；
- Playwright mock：21 passed；real：3 passed；
- 安装包构建不改变 RPC 逻辑，仅新增打包入口与资源收集。

---

## 17. v1.0.0-rc2：中文路径编码修复与重新打包验收（2026-12-05）

rc1 安装版导入 `D:\Football Manager\Lan Charles-阿斯顿维拉.fm` 失败：
`invalid params: path: Input should be a valid string, unable to parse raw data as a unicode string`。
根因是 PyInstaller 运行时把 stdio 暴露为 `gbk/surrogateescape`，sidecar 却按文本流默认编码读取
NDJSON；详见 [`DEVIATIONS.md`](DEVIATIONS.md) §17。

### 17.1 诊断实测

| 场景 | stdin / stdout / stderr | 说明 |
| --- | --- | --- |
| 冻结 exe（修复前，无 env） | `gbk/surrogateescape` / `gbk/surrogateescape` / `gbk/backslashreplace` | `utf8_mode=0`，preferred `cp936` |
| 冻结 exe + `PYTHONIOENCODING=utf-8` | 仍为 gbk | bootloader 忽略该变量 |
| 冻结 exe + `PYTHONUTF8=1` / `PYTHONLEGACYWINDOWSSTDIO=1` | 仍为 gbk | 同上 |
| 开发态默认 | `gbk/surrogateescape` | 与冻结态相同；Electron dev 脚本设置 UTF-8 才未暴露 |
| 开发态 + `PYTHONIOENCODING=utf-8` | `utf-8/strict` | CPython 文本流遵守该变量 |
| 冻结 exe（修复后） | `utf-8/strict` / `utf-8/strict` / `utf-8/replace` | 启动日志 `stdio encodings ...` |

修复前用一个 GBK 编码的 JSON 行可成功导入中文路径、UTF-8 行反而触发 Pydantic 错误，
与“按 cp936 解码 UTF-8 字节产生孤立代理字符”一致。

> 表中为通用冻结进程的初始值。sidecar 的 `serve()` 在修复前已单独把 **stdout**
> reconfigure 为 `utf-8/replace`（协议输出未坏），但 **stdin 从未 reconfigure**，
> stderr 也未配置；因此根因是 stdin 解码，而不是 stdout 写入。

### 17.2 冻结 sidecar 路径回归（二进制管道）

| 输入路径 | 结果 |
| --- | --- |
| `D:\pitchlens-test\save.fm` | 成功 |
| `D:\pitchlens-test\测试存档.fm` | 成功 |
| `D:\pitchlens-test\Lan Charles-阿斯顿维拉.fm` | 成功 |
| `D:\pitchlens-test\测试 目录\Lan Charles-阿斯顿维拉.fm` | 成功 |
| 不存在的 `D:\pitchlens-test\不存在.fm` | `not_found`，消息保留中文原路径 |
| `D:\Football Manager\Lan Charles-阿斯顿维拉.fm`（原文件只读） | 成功，36.4 s，42,585 球员 |

同一内容按 SHA-256 幂等去重，四条副本路径都指向同一个 import 行。
另用 `PYTHONIOENCODING=gbk` 启动开发态 `python -m pitchlens_backend.rpc`，UTF-8 输入同样成功。

### 17.3 安装版验收（rc2）

产物：`apps/desktop/release-rc2/PitchLens-Setup-1.0.0-rc2-x64.exe`
**141,833,591 B（135.26 MiB）**，SHA256
`eae53022f5e2794bd7870fc10d41a099c5efabd8da00f81bdc62443656ed8938`。
静默安装：`/S /D=E:\pitchlens-test`，退出码 0。

测试方式：直接启动 `E:\pitchlens-test\PitchLens.exe`，`PATH` 仅 `System32`，
全新 userData；命令：

```powershell
$env:PITCHLENS_PACKAGED_EXE='E:\pitchlens-test\PitchLens.exe'
pnpm exec playwright test --project=packaged
```

| 用例 | 结果 |
| --- | --- |
| `packaged-encoding.spec.ts` | **passed**；首次启动 1,628 ms；原路径只读导入 37.7 s → 42,585 球员 / 25,898 俱乐部 / 337 行证据；中文目录副本 34.2 s → 42,347 球员；229/251 国籍；注册口径 62/23/0/1；原存档 SHA256 前后均为 `530a92e7…f035d80f`，大小 122,947,478 B 未变 |
| `packaged.spec.ts` | **passed**；首次启动 581 ms，重启 690 ms；导入副本 → 42,347 人；国籍 `Norway`；52 项属性 + CA/PA verified；2 人雷达/热力图 + 11 档图例；保存方案 → 重启加载；导出 CSV 42,347 行 / 9,533,855 B；关闭后 sidecar 消失 |
| 合计 | **2 passed（2.3 min）** |

原始存档比 `tmp_saves` 副本新（122,947,478 B / game date 2027-10-24 vs 117,663,796 B /
2027-09-23），因此 42,585 与 42,347 的差异是数据差异，不是回归。

### 17.4 回归

- `pytest -q`：**134 passed**（新增 `test_stdio_encoding.py` 4 项）；
- Playwright mock：**21 passed**；real：**3 passed**；
- 安装包 `win-unpacked` 扫描：不含 `docs/`、`screenshots`、`backend/var`、`backend/tests`、
  `real.db`、`demo-desktop.db`、`tmp_saves`、`.fm`、开发 `node_modules`；
  `app.asar` 仅 `dist/**` + `package.json`；`nation_name_map.csv` 安装后可读。
