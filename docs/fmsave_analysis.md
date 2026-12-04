# fmsave 技术分析（Task 1.1）

> 测试类型声明：本文档中的结论分三类。
> - **代码级测试**：直接检查已安装的 `fmsave 0.17.0` 源码/运行时行为。
> - **模拟数据测试**：使用合成的 FM26/FM27 容器 fixture 运行 POC。
> - **真实 FM27 存档测试**：已执行 1 个真实存档（`D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm`，
>   FM27 `27.1.1+2511875`，42,347 名球员）；结果见 `docs/benchmark.md` §1–§10。原件测试前后 SHA-256 一致。
>
> 真实存档证明"能打开、能读全库、52 属性 100% 读到"；**不证明** CA/PA 与姓名等 `unconfirmed` 字段的语义正确，
> 也不证明其他 build 可用。相关边界见 §8。

## 1. 结论摘要

- `fmsave` 是当前唯一符合 PitchLens 冻结技术选型（PL-DEC-002：只使用 fmsave，不引入 FMSuperScout）的候选 Parser。
- 版本 `0.17.0`（2026-12-01 发布），MIT 许可，要求 Python >= 3.12；无原生扩展，依赖 `backports-zstd`。
- FM27 只对 **`27.0.0+2486695`** 注册了完整 layout；其他 FM27 build 以 "unverified" 方式借用 layout，可能抛 `UnsupportedGameError`，且始终伴随 `UnknownBuildWarning`。
- 对 `27.0.0+2486695`，`known_build=True` 只表示 **reader 有注册 layout**，**不代表字段语义已在游戏内验证**；字段语义由 `field_status()` 单独区分 `verified` / `unconfirmed`。
- 核心字段（姓名、年龄、国籍 ID、俱乐部、位置、52 项属性）在真实 FM27 存档上全部可读：42,347 名球员、52/52 属性 100%、CA/PA 100% 有值；**CA/PA 与姓名/俱乐部等字段被 fmsave 注册为 `unconfirmed`**，合同 `wage`/`start` 亦为 `unconfirmed`。
- 解析路径安全：`open()` 只读 header/trailer 目录；各 reader 重开文件、校验 size+mtime 与 trailer digest；fmsave 从不写存档。
- 主要风险不在"能不能读"，而在"读出来的语义是否等于游戏内数值"，尤其是 CA/PA、姓名/俱乐部归属与合同薪资；此外 27.1.x 是未注册 build，真实存档只覆盖了这一个 build。

## 2. 版本、依赖与许可证

| 项 | 值 | 证据 |
| --- | --- | --- |
| fmsave 版本 | `0.17.0` | `fmsave.__version__`（代码级测试） |
| 发布日期 | 2026-12-01 | PyPI 项目页 |
| Python 要求 | `>=3.12` | PyPI `Requires-Python`；本机 POC 使用 3.12.14 |
| 许可证 | MIT | PyPI / 仓库 `LICENSE` |
| 运行时依赖 | `backports-zstd>=1.7`（Python < 3.14） | PyPI `Requires-Dist`；POC venv 安装 1.8.1 |
| 可选依赖 | `pandas`、`polars`（导出用） | PyPI extras；POC 未安装，走内置 CSV/JSON 导出 |
| 安装大小 | 约 4.1 MB（site-packages） | 代码级测试 |

许可证合规：PL-DEC-016 要求 `THIRD_PARTY_NOTICES.md` 保留 fmsave 的 MIT 文本。fmsave 为纯 Python，PyInstaller 打包时无需额外二进制许可审查，但 `backports-zstd` 自带 zstd 二进制，需要在 notices 中一并列出。

官方资料：
- 文档：<https://rhiever.github.io/fmsave/>
- 仓库：<https://github.com/rhiever/fmsave>
- PyPI：<https://pypi.org/project/fmsave/>

## 3. FM27 支持范围

### 3.1 已注册 build

`fmsave._version.known_builds()` 实际返回（代码级测试）：

```
['26.3.1+2314564', '26.3.2+2329565', '27.0.0+2486695']
```

`registered_fm27_builds()` 只返回 `('27.0.0+2486695',)`。

包内确实存在 `fm27_27_1_0`（`27.1.0+2505117`）与 `fm27_27_1_1`（`27.1.1+2511875`）两个 layout 模块，但它们的 `KNOWN_BUILDS` 都是空元组。因此：

- `27.1.0` / `27.1.1` 存档的 `known_build` 为 `False`；
- fmsave 会优先使用 build 精确匹配的 layout，但仍按 "unverified" 处理，并发出 `UnknownBuildWarning`。

### 3.2 known_build 的准确含义

`SaveInfo.known_build` 的实现是 `build in known_builds()`（`fmsave/_version.py`）。它回答的是：

> "这个 build 是否在 fmsave 的 build 注册表里、因而有一套注册过的 layout？"

它**不回答**：

- 字段偏移/类型是否被游戏行为验证（那是 `field_status` 的职责）；
- CA/PA、薪资等语义是否与游戏内显示一致；
- 该 build 的每个 section 是否都能解码。

对 `27.0.0+2486695`：`known_build=True`，字段仍可能是 `unconfirmed`。
对未注册 FM27 build：`known_build=False`，会依次尝试"自己的 layout → 借用 27.0.0 的 layout → 自己的 layout 无 schema 检查 → 借用的 layout 无 schema 检查"，全部失败才抛 `UnsupportedGameError`；schema 不一致而借用时会 warn `"Decoded fields are unverified."`。

### 3.3 打开时的实际行为（模拟数据测试）

| 场景 | 结果 |
| --- | --- |
| `27.0.0+2486695` 元数据容器 | 打开成功，`known_build=True`，仍发 `UnknownBuildWarning`（FM27 一律提示"结构校验≠游戏内验证"） |
| `27.1.0+3000001`（未注册） | 打开成功，`known_build=False`，warning 明确写"borrows matching layouts from 27.0.0+2486695" |
| **真实存档 `27.1.1+2511875`**（真实 FM27 存档测试） | 打开成功，`known_build=False`，2 条 `UnknownBuildWarning`；80 sections；42,347 球员 / 25,898 俱乐部 / 40,962 合同全部可读 |
| 只有 summary + game_info、没有 `game_db` | 打开成功；调用 `players()/clubs()/contracts()` 抛 `CorruptSaveError: ... has no 'game_db' section` |
| FM25 版本号 | `UnsupportedGameError`（fmsave 只读 FM26/FM27） |
| 截断/损坏容器 | `CorruptSaveError` |
| 非 FM 文件/空文件 | `NotAFmSaveError` |

### 3.4 何时抛 UnsupportedGameError

`find_layout()` 找不到任何可用 layout 时抛出；也包括"FM27 build 存在但所有候选 layout 都不可用"。POC 与错误测试都用 `UnsupportedGameError` 作为 fail-closed 的边界（PL-DEC-013）。

## 4. 读取机制与数据安全

代码级测试确认：

1. `open(path)` 只读取 26 字节 header、trailer 目录和 `save_game_summary`/`game_info` 等少量元数据，**不常驻打开文件**。
2. 每个 reader（players/clubs/contracts…）会重新打开文件，先校验：
   - `st_size` 与 `st_mtime_ns` 是否等于 open 时的指纹；
   - trailer 的 digest 是否一致。
3. 任一校验失败 → `SaveChangedError`（"changed on disk after it was opened"）。
4. 已解码的 `Table` 会被缓存；此时文件再变化，重复调用同一 reader **不会**重新校验，直接返回缓存。只有新的 reader 才会发现变化。POC 的测试记录了这一行为。
5. 解压有 zip-bomb 防护：单个 part 解压比上限 64x（>64 MiB 时），整档 32x；超过即 `CorruptSaveError`。因此合成"大 section" fixture 必须使用随机数据，不能全零。
6. `Save` 非线程安全；POC 单线程使用。

## 5. 字段状态模型（verified / unconfirmed）

`fmsave.field_status(Class, "field")` 返回 `"verified"` 或 `"unconfirmed"`，未注册则 `KeyError`。关键事实（代码级测试）：

- 52 项球员属性（`Attributes.*`）全部 `verified`。
- 15 个位置、8 项性格、foot、condition、sharpness、transfer_value、traits、suspensions 等 `verified`。
- `Ability.current`、`Ability.potential`、`Ability.potential_range_code` 全部 `unconfirmed` → **CA/PA 语义未验证**。
- `Contract.end`、`end_source`、`squad_status`、`kind`、`clauses`、`on_loan`、`loan_start/end` 为 `verified`；`wage`、`start`、`club_uid`、`team_id`、`event_count`、chain 明细为 `unconfirmed`。
- Player 的姓名、年龄、国籍 ID、俱乐部 ID/名称等身份字段多为 `unconfirmed`（结构可读，语义未逐项验证）。
- 组字段（`ability`、`attributes`、`positions`、`personality`、`contract`）本身没有 status，必须查询其声明类的具体字段。

`validate_save(save)`（注意：**参数是 `Save` 对象，不是路径**）返回 `ValidationReport`：FM26 合成生涯上得到 31 个 reader 结果、940 条 field status、13 个 section schema、278.8 ms。`ValidationReport.field_statuses` 可作为"整档字段清单"的来源；它比逐字段调用更适合生成数据质量报告。CLI 等价命令：`python -m fmsave validate SAVE --json`。

真实存档（`27.1.1+2511875`）上的三态统计（真实 FM27 存档测试）：133 个 PitchLens 字段中 verified 87 / unconfirmed 45 / missing 1；其中 52 个属性全部 verified，CA/PA 与姓名/俱乐部/工资为 unconfirmed，唯一完全缺失的是 `ability.potential_range_code`。逐项见 `docs/data_quality_report.json`。

## 6. PitchLens 将使用的 Python API 清单

| 需求 | API | 备注 |
| --- | --- | --- |
| 打开存档 | `fmsave.open(path)` / `open_save(...)` | 先复制到临时目录，只打开副本 |
| 版本/build | `save.info.game/build/build_number/known_build/db_version` | 还有 `game_date`、`section_schemas` |
| 全部球员 | `save.players() -> Table[Player]` | 首次调用触发一次解码；后续读合同共用该次解码 |
| 俱乐部 | `save.clubs() -> Table[Club]` | 名称不唯一，按 `uid` 关联 |
| 合同 | `save.contracts() -> Table[Contract]` | 每球员可多条；`chain` 是历史链 |
| 姓名 | `player.name/first_name/last_name/common_name/full_name` | 展示名回退顺序需产品定义 |
| 年龄/生日 | `player.age`、`player.birth_date` | `age` 是存档时点年龄 |
| 国籍 | `player.nation_id`、`second_nation_ids` | 存档无国家名，需外部映射 |
| 俱乐部/队伍 | `player.club_uid/club_name/team_id` | `contract.club_uid` 亦可用 |
| 位置 | `player.positions`（15 项整数）、`natural_positions`、`accomplished_positions` | `natural_positions` = 评分 ≥18、`accomplished_positions` = 15–17；`positions` 的量纲 fmsave 未明文说明，POC 原样输出不换算 |
| 技术/精神/身体属性 | `player.attributes.<52 项>` | 1–20 显示值；`raw_attributes` 1–100 |
| CA / PA | `player.ability.current/potential` | `unconfirmed` |
| 合同信息 | `player.contract` 或 `save.contracts()` | 薪资 `unconfirmed`，到期日 `verified` |
| 隐藏属性 | `player.personality.*` + `attributes.dirtiness/consistency/important_matches/injury_proneness/versatility` | 均 `verified` |
| 导出 CSV | `table.write_csv(path)` | 扁平列，UTF-8 |
| 导出 JSON | `table.write_json(path)` / `write_jsonl` | 日期/枚举需序列化处理 |
| 导出 dicts | `table.to_dicts(json_ready=True)` | POC 使用该方式自行控制字段 |
| 字段状态 | `fmsave.field_status(Class, field)`、`validate_save(save).field_statuses` | 生成质量报告 |
| CLI | `python -m fmsave info/export/validate` | 调试辅助，不作为产品依赖 |

注意：`Table.coverage` 是**属性**而不是方法（文档写作 `coverage()`），返回每个扁平列的非空比例。

## 7. 文档与实际行为不一致 / 需注意之处

| # | 文档或直觉 | 实际（代码级/模拟测试） | 处理 |
| --- | --- | --- | --- |
| 1 | `Table.coverage()` 是方法 | 实际是 `@property`，`table.coverage` 直接返回 Mapping | POC 用属性；Task 2A 按属性实现 |
| 2 | `validate_save(path)` 可直接传路径 | 实际要求 `Save` 对象；传 `Path` 抛 `AttributeError: 'WindowsPath' object has no attribute 'closed'` | 先 `open()` 再 validate |
| 3 | FM27 支持 27.0.0+2486695 | 27.1.0/27.1.1 layout 模块存在但 `KNOWN_BUILDS=()`，仍按 unverified 处理 | 将 build 白名单写进 Adapter，未知 build fail-closed |
| 4 | known_build=True 表示"支持" | 仅表示注册了 layout；字段语义另由 field_status 决定 | 报告中同时输出两者 |
| 5 | "打开只读元数据，reader 各自重开" | 正确，但已解码 Table 有缓存；文件变化只有新 reader 才发现 | 导入完成后不再复用旧 Save；哈希校验由 POC 外层负责 |
| 6 | 大 section 可直接构造 | 全零 section 触发 64x 解压比防护，被判为损坏 | 合成 fixture 用随机数据；真实存档正常压缩比远低于上限 |
| 7 | 合同字段都"能读" | `wage/start` 能读但 `unconfirmed`；`end` 才是 `verified` | 薪资展示必须带"未验证"标记 |

## 8. 限制与风险

1. **真实存档覆盖面仍窄**：已完成 1 个 FM27 `27.1.1+2511875` 真实存档（42,347 球员，全部可读），但该 build `known_build=False`；`27.0.0+2486695`、`27.1.0` 及其他补丁 build 均未用真实存档验证。`game_db` 是否有未覆盖 section 仍未知。
2. **CA/PA 语义未验证**：fmsave 明确注册 `Ability.*` 为 `unconfirmed`。真实存档上 CA/PA 100% 有值，但尚未与游戏内数值对拍；若 PitchLens 的核心卖点是 CA/PA，必须先完成对拍。
3. **薪资 `unconfirmed`**：合同 `wage` 可能含税/单位差异，不能直接展示为"周薪"。
4. **未注册 build**：27.1.x 及后续补丁可能借用 27.0.0 layout 解码出错误值而不报错（仅 warning）。Adapter 必须记录 build 并把非白名单 build 标为 unverified。
5. **国籍/赛事名称缺失**：存档不存名称，需要外部映射；映射表版本需与数据库版本绑定。
6. **性能已量化但偏重**：真实存档 fmsave 解码约 86 s、tracemalloc 峰值 424 MB / RSS 约 536 MB；POC 全量 JSON 导出会把峰值推到 2 GB。生产必须流式写 SQLite，并把解析放进 worker 进程。
7. **fmsave 自身演进**：0.17.0 的 FM27 支持仍在早期；升级可能改变字段或行为，需要锁版本并回归。
8. **并发/文件变化**：游戏保存过程中复制可能得到半成品；POC 先复制再哈希，失败即拒绝，符合 PL-DEC-010。

## 9. 对 Task 2A 的直接建议

- 以 Adapter 封装 fmsave：`FmsaveAdapter` 暴露 `detect()/read_players()/read_clubs()/read_contracts()`，内部只调用本文第 6 节 API。
- 字段级元数据（`field_status`）随每次导入写入数据库，报告与 UI 可标注 verified/unconfirmed。
- 对非 `27.0.0+2486695` 的 FM27 build 默认拒绝导入（fail-closed），除非用户显式开启"实验性读取"。注意：本机真实存档正是未注册的 `27.1.1+2511875`，因此 Gate 1 评审需要决定是否把它列为"实验性可用"（记录 warning + coverage），否则产品无法导入用户当前存档。
- 在 CA/PA 与姓名/俱乐部等 `unconfirmed` 字段完成游戏内对拍前，不得对外宣称"FM27 全字段已验证"；展示与导出必须按 PL-DEC-013 标注验证状态。
