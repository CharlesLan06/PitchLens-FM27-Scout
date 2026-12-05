# Task 2A / 2B 实现偏差与验收记录

**状态：** 2A、2B 完成；等待 Task 3A。
**范围：** 2A：Pydantic schema、SQLAlchemy 表、Alembic 迁移、fmsave 适配层、事务化导入服务、CLI 与测试。
2B：JSON-RPC（NDJSON over stdio）、Repository、比较/角色评分引擎、收藏夹/预设/导出、国家名外部映射、RPC 测试与性能验收。
**不做：** 前端、Electron 集成、CA/PA 游戏内语义对拍（独立任务，3A 前完成）、实际 PyInstaller 打包。

---

## 1. 已交付

| 交付项 | 位置 |
| --- | --- |
| Pydantic schema（7 类 + 支撑模型） | `backend/pitchlens_backend/schemas/` |
| SQLAlchemy 12 张表（含 `schema_migrations`） | `backend/pitchlens_backend/database/models.py` |
| Alembic 初始迁移 | `backend/alembic/versions/fd106a8d56a1_initial_schema.py` |
| fmsave 适配层 / 版本检测 | `backend/pitchlens_backend/parser/fmsave_adapter.py`、`version_detector.py` |
| 事务化流式导入 | `backend/pitchlens_backend/services/import_service.py` |
| CLI | `python -m pitchlens_backend {init-db,import-save,list-imports,show-import}` |
| 测试（32 项） | `backend/tests/` |
| 性能基线 | `docs/benchmark.md` §14 |
| 52 属性契约 | `docs/data_quality_report.json` → `task_2a_contract` |

---

## 2. 相对指令的偏差

| # | 指令原文/预期 | 实际实现 | 理由与影响 |
| --- | --- | --- | --- |
| 1 | `save_player_snapshots` 使用 `(save_import_id, player_uid)` 唯一约束 | 保留代理主键 `id`，另有命名唯一索引 `ux_save_player_snapshots_import_player(save_import_id, player_uid)` | 同时满足“所有表必须有主键”和“唯一约束”；SQLite 复合主键不能自增。唯一性由索引和测试保证。 |
| 2 | `field_quality` 表记录字段质量 | 每个导入只写 86 条**聚合**字段行（player 70 / club 13 / nation 3）；逐球员质量写在 `save_player_snapshots.quality_status` | 若逐球员×字段展开约 300 万行，导入体积和写入时间不可接受。当前设计能回答“该导入哪些字段可信”，球员级异常由 snapshot 状态和 note 表达。若 3A/2B 需要逐球员 provenance，可再增加明细表。 |
| 3 | 单事务写入 `save_imports`、快照、clubs、nations、field_quality | **成功路径**在单事务内完成；**失败路径**在主事务回滚后，用独立事务写一条 `failed` 导入记录和 section 错误行 | 若失败记录也随主事务回滚，就无法向 UI 解释失败原因。失败记录只含元数据，不包含任何业务数据；业务表全部回滚。这是对“导入在事务中完成，失败回滚”的必要补充。 |
| 4 | `nations.name` | 可空；真实存档无国家名表，`field_quality` 标 `missing`，不伪造名称 | 存档只提供 `nation_id` / `database_id`；显示层后续用内置映射，映射来源需单独记录许可证。 |
| 5 | CA/PA | Task 2A 存储 `ca` / `pa`，`ability.status` 固定 `unconfirmed`；2026-12-05 经 17/17 人工对拍后升级为 `verified`（限 build `27.1.1+2511875`，见 §11） | 2A 当时未做语义对拍；对拍完成后按用户批准升级。 |
| 6 | `potential_range_code` | 无值时标 `not_applicable`，不是 `missing` | Gate 1 第 3 条；FM27 不发布有意义的潜力区间代码。真实存档 0/42,347 有值。 |
| 7 | 未注册 build | `27.1.1+2511875` 允许导入，`known_build=false`、`is_experimental=true`，结果带 build/build_number；UI 提示留给 3A | Gate 1 第 1 条；fmsave 借用 27.0.0 布局并有结构检查，但无语义验证。其他未知 build 仍拒绝。 |
| 8 | 全量导入 86 s | 实测 **129.5 s**（86.3 s 解码 + 43.2 s 规范化/校验/写入） | 86 s 是 Gate 1 的 fmsave **解码**口径；2A 无法在不跳过的前提下压到 86 s 总耗时。若验收把 86 s 当总耗时上限，则本项**不满足**，已在 `benchmark.md` §14.5 明示。优化写入路径已把首版 186 s 降到 129 s。 |
| 9 | 峰值内存 ≤1.5× 解码峰值（约 650 MB） | tracemalloc 446.6 MB（解码 424.3 MB 的 1.05×）；RSS 约 681 MB（解码 536.3 MB 的 1.27×） | 两种口径都低于 1.5×；`--memory` 的 tracemalloc 本身有开销。无全量 player list、无全量 JSON 导出。 |
| 10 | `players` 表仅列 `player_uid, unique_id, name` | 另含 `first_seen_import_id`、`last_seen_import_id`、`created_at`、`updated_at` | 支持跨导入身份复用和“最近一次出现”追踪；不改变规范字段。 |
| 11 | `save_player_snapshots` 高频列索引 | 对 `age`、`ca`、`pa`、`club_uid`、`primary_position`、`position_group`、`nation_id` 建复合索引（均以 `save_import_id` 前导） | 匹配“先按导入过滤、再筛选”的查询形态。微基准显示索引维护仅约 0.5 s/42k 行，可接受。 |
| 12 | `positions_json` 含位置 | 额外物化 `primary_position`、`position_group` | 避免分页查询解析 JSON；`positions_json` 仍保留完整 15 项评分。 |
| 13 | 属性放 `attributes_json` | 52 项全量放分组 JSON；`pace/passing/finishing/tackling/vision/work_rate` 另做物化列 | 满足“高频属性额外物化”的要求；物化值来自同一 schema，避免二次解析。 |
| 14 | `shortlists` / `comparison_presets` / `role_profiles` / `custom_weights` | 只建表，未实现服务/RPC/种子数据 | 2A 范围是数据契约与库；这些表的读写属于后续 Task。 |
| 15 | `schema_migrations` 由 Alembic 管理 | 表名为 `schema_migrations`，当前 revision `fd106a8d56a1`；未改名为 `0001` | 内容与职责正确；重命名 revision 会破坏已生成迁移的引用，收益低。 |
| 16 | 重复导入按 `file_hash` 判断 | 查 `status='ready'` 的同 hash 记录并返回 `duplicate=true`；另有部分唯一索引兜底并发 | 只把成功导入视为可复用；失败记录不阻止重新导入。 |
| 17 | `SaveImportSchema` | 额外有 `duplicate` 运行时字段（不落库）、`warnings`、`timings`、`peak_memory_bytes` | 便于 CLI/后续 RPC 直接返回导入摘要；`duplicate` 只表示本次调用是否命中已有记录。 |
| 18 | 真实存档测试 | 不作为 pytest 默认用例（导入约 2 分钟）；由 CLI 手工验收 | 保持 `pytest -q` 在 3 秒内可反复运行；fixture 覆盖成功/重复/失败/版本拒绝路径。 |
| 19 | 原始存档只读 | 复制到临时目录后解析，导入结束删除临时副本；校验复制件 hash/大小及源文件 size+mtime_ns | 满足 Gate 1 和 PL-DEC-010；未对源文件做任何写操作。 |
| 20 | 打包后 Alembic 迁移可用 | `alembic.ini` 和 `alembic/` 目前位于 `backend/` 源码树，不在 `pitchlens_backend` 包内；editable 安装可运行，普通 wheel/PyInstaller 必须显式包含这两个路径 | 2A 的 CLI 验收在源码树内完成；M6 打包时需把它们加入 wheel `data-files` 或 PyInstaller `datas`，否则 `init-db` 找不到迁移。 |

---

## 3. Gate 1 条件落实

| Gate 1 条件 | 落实 | 证据 |
| --- | --- | --- |
| 1. 未注册 build 默认实验性；结果带 build/known_build；UI 提示；unconfirmed 不得显示为 verified | `SaveImportSchema.build`、`known_build`、`is_experimental`；schema `AbilitySchema.status` 默认 `unconfirmed`；真实导入 `known_build=false` | `test_version_detector.py`、`test_import_service.py`、真实导入 JSON；UI 提示留给 3A |
| 2. CA/PA 语义对拍是 3A 前独立任务 | 已完成：20 人抽样、17 人能定位且 CA/PA 均 17/17 一致；用户接受 17 人直接升级，CA/PA 现为 `verified`（限 build `27.1.1+2511875`） | `docs/ca_pa_validation.md` §7–§9、`field_quality` ability 两行 `verified`、`test_field_validation.py` |
| 3. 状态枚举四值；`potential_range_code` 为 `not_applicable` | `FieldStatus` 四值；`mapping.NOT_APPLICABLE_FIELDS`；真实导入 1 行 `not_applicable` | `test_schemas.py`、`test_adapter.py`、`data_quality_report.json.task_2a_contract` |
| 4. 流式写库；禁止全量 list；分块 + 单事务；峰值 ≤1.5× 解码 | `iter_players()` 逐条 yield；每 1,000 条一个 chunk；单事务；446.6 MB | `import_service.py`、`benchmark.md` §14.4 |
| 5. 性能基线写 `docs/benchmark.md`；search ≤300 ms、compare ≤1 s | §14 基线；2B 已实现 search/compare；真实数据验收 `player.search` p95 ≤194 ms、`player.compare` p95 ≤9 ms | `benchmark.md` §15；`tests/test_performance.py` 4 项通过 |
| 6. 52 属性逐一列出且不在 unconfirmed 清单 | `task_2a_contract.attribute_field_names` 52 项；`all_status_verified=true`；`unconfirmed_attribute_names=[]` | `test_quality_report.py` |

---

## 4. 未完成 / 风险

1. **CA/PA 语义对拍已完成但有例外**：20 人抽样中 17 人可定位，CA/PA 均 17/17 一致；用户接受以
   17 人（低于原定 ≥20 门槛）直接升级，例外与影响见 §11。仍只覆盖 build `27.1.1+2511875`，其他
   build 的新导入不会自动继承。
2. **真实存档导入未纳入 CI**：`pytest` 用 fixture；真实存档 42k 球员导入需手工运行（约 129 s）。
3. **国家名映射**：存档无国家名；2B 已实现外部 CSV 映射（`services/nation_name_resolver.py`）。
   映射表已收敛为单一来源 `backend/pitchlens_backend/resources/nation_name_map.csv`（229/251 有名字，
   22 个无球员的历史条目留空并在导入时标 `not_applicable`，聚合行升为 verified）；来源、交叉验证与
   许可证声明见 §10，Monaco/Zanzibar 的用户确认与 22 条历史条目处理见 §10.7。
4. **字段级逐球员 provenance 未落库**：当前 `field_quality` 是导入级聚合；若 3A 要逐球员显示“该字段为何
   unconfirmed”，需要扩展明细表或从 `quality_status + note` 推导。
5. **性能总耗时超 86 s 基线口径**：见偏差 #8；2B 已把写入路径继续压到 30.5 s（热缓存、无 tracemalloc），
   但 §14 的正式基线仍按 129.5 s 记录，不替换已有基准口径。
6. **`role_profiles` 种子数据**：2B 提供 8 组内置角色画像（`engines/role_scoring.py`，权重为项目编辑数据，
   来源/许可证随代码记录）；仍不写入数据库表，`role_profiles` 表留给未来用户/第三方画像。
7. **应用启动迁移**：2B 的 RPC 服务器与 `rpc-serve` 在启动时执行 Alembic `upgrade head`；`migrate.py`
   已支持 PyInstaller `_MEIPASS` 路径。Electron sidecar 生命周期细节留 Task 3/4。
8. **README 仍以 M0 为主**：本次仅做最小状态更新，完整里程碑状态在 2B/3A 收尾时统一整理。

---

## 5. 复现命令

```powershell
cd "E:\DSH PitchLens Project\pitchlens\backend"

# 测试（107 项，约 11 秒；其中 4 项性能验收需 var\real.db，否则 skip）
.\.venv\Scripts\python.exe -m pytest -q

# 空库迁移
.\.venv\Scripts\python.exe -m pitchlens_backend --db var\demo.db init-db

# fixture 导入
.\.venv\Scripts\python.exe -m pitchlens_backend --db var\demo.db import-save `
  tests\fixtures\fm26_synthetic_career.fm --json

# 真实存档导入（约 129 秒，需本地存在该文件）
.\.venv\Scripts\python.exe -m pitchlens_backend --db var\real.db import-save `
  "tests\poc_parser\tmp_saves\Lan Charles-阿斯顿维拉 (v03).fm" --memory --json
```

真实存档路径和哈希见 `docs/benchmark.md` §14；不要提交存档文件或数据库文件（`.gitignore` 已覆盖
`*.fm`、`*.db`）。

---

## 6. Task 2B 交付清单

| 交付 | 路径 | 验收 |
|---|---|---|
| NDJSON RPC 协议 + 服务器 | `backend/pitchlens_backend/rpc/protocol.py`、`rpc/server.py`、`rpc/__main__.py` | stdio 交互、stdout 干净、进度/取消；`test_rpc_protocol` |
| 19 个 RPC 方法 | `backend/pitchlens_backend/rpc/handlers/{save,player,shortlist,preset,export,role}.py` | `save.*`、`player.*`、`shortlist.*`、`comparison_preset.*`、`export.*`、`role.*` |
| Repository 层 | `repositories/{save,player,shortlist,comparison_preset}_repository.py`、`base.py`、`errors.py` | 所有写操作经 Repository；`test_shortlist` 等 |
| 比较/角色评分引擎 | `engines/comparison.py`、`engines/role_scoring.py`（8 组内置画像） | 2–6 人标准化对照；逻辑不进 handler |
| 国家名外部映射 | `services/nation_name_resolver.py`、导入集成、`backend/pitchlens_backend/resources/nation_name_map.csv`（251 个 id，单一来源） | 导入写 verified/unconfirmed/not_applicable + note；fmsave 适配层未改 |
| 检索/导出视图 | `services/player_view.py`、`services/exporters.py` | 字段级三态；CSV/XLSX |
| 有序名字索引 | `alembic/versions/9c1f2a7b4d10_ordered_name_index.py` | 默认排序与深分页 ≤300 ms |
| 自动化测试 | `backend/tests/test_rpc_protocol.py` 等 7 个文件 | `pytest` 107 passed |
| 契约/基准文档 | `docs/rpc_contract.md`、`docs/benchmark.md` §15、DECISIONS 019–024 | 见 §8 |
| 独立启动 | `pitchlens rpc-serve` / `python -m pitchlens_backend.rpc` | stdio 冒烟通过，退出码 0 |

## 7. Task 2B 偏差与口径说明

| # | 指定做法 | 实现/偏差 | 原因 |
|---|---|---|---|
| 1 | PL-DEC-011 写 “JSON-RPC 2.0” | Task 2B 指令的消息形状更具体（`id/success/data/error`，无 `jsonrpc`）；2B 按指令实现，并新增 PL-DEC-019 修订该条 | 两者不可同时满足；以最新明确指令为准 |
| 2 | 导出 | 后端把文件写到显式 `destination`，或数据库同目录 `exports/`；Electron 主进程仍应按 PL-DEC-018 决定最终保存路径并经 RPC 传入 | 便于独立测试；最终写盘职责不改变 |
| 3 | `save.summary` 无性能要求 | 42,347 球员聚合约 0.64 s | 一次聚合多个统计；不属验收项 |
| 4 | `nation.name` 缺失 | 来源为外部映射 CSV，不是 fmsave 解析；未补全时姓名留空、状态 unconfirmed、note 注明来源 | fmsave 能力边界（不读安装目录国家名） |
| 5 | 属性 verified、CA/PA unconfirmed（2B 时） | 即使 `snapshot.quality_status=unconfirmed`，52 项属性仍按字段级 verified；CA/PA 于 2026-12-05 经人工验证升级为 verified（限 build `27.1.1+2511875`，见 §11） | 快照级状态不覆盖字段级证据；CA/PA 升级依据人工对拍 |
| 6 | 契约放 `shared/contracts/` | 2B 写在 `docs/rpc_contract.md`；Task 3/4 应同步为 TypeScript 类型 | 本 Task 只动后端 |
| 7 | 打包准备 | `alembic.ini`、`alembic/` 不在 wheel/包内（见 §9）；`migrate.py` 已支持 `_MEIPASS` | 无法在本 Task 实际打包 |
| 8 | 性能验收 | 真实 42,347 人：search p95 ≤194 ms、compare p95 ≤9 ms | 达标（≤300 ms / ≤1 s） |
| 9 | 导入耗时基线 | 重导入 30.5 s 为热缓存、无 `--memory` 的一次观测；**正式基线仍是 §14 的 129.5 s** | 不替换既有基准口径 |
| 10 | 写操作全部经 Repository | `PlayerRepository` 只读（导入由 `SaveRepository` 经 `ImportService`）；其余写操作全部在 Repository | 业务边界 |

## 8. Task 2B 验证

```powershell
cd "E:\DSH PitchLens Project\pitchlens\backend"

# 全量测试（真实 var\real.db 存在时 107 passed，含 4 项性能验收）
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m pytest -m perf -q

# RPC 独立启动（stdout 只应有 JSON 协议消息）
'{"id":"list-1","method":"save.list","params":{"limit":1}}' |
  .\.venv\Scripts\python.exe -m pitchlens_backend.cli --db var\real.db rpc-serve

# 打包检查：wheel 中不应出现 alembic 资产
.\.venv\Scripts\python.exe -m pip wheel . --no-deps --no-build-isolation -w dist
```

## 9. 打包（Task 2B.6）结论与 Task 4 方案

**结论：不能自动包含。** `alembic.ini` 在 `backend/` 根、`alembic/` 在包外；实测 wheel 共 58 个条目，
匹配 `alembic` 的条目为 0（`pip wheel` 于本 Task 执行）。PyInstaller 只收集 import 可达的代码与显式
`datas`，因此 onedir 默认同样会缺失。

**Task 4 处理方案（本 Task 只准备代码，不实际打包）：**

1. PyInstaller spec 增加数据：
   ```python
   datas = [
       (str(BACKEND / "alembic.ini"), "."),
       (str(BACKEND / "alembic"), "alembic"),
   ]
   hiddenimports = [
       "alembic.command", "alembic.config", "alembic.script",
       "alembic.runtime.migration", "sqlalchemy.dialects.sqlite", "openpyxl",
   ]
   ```
2. `database/migrate.py::alembic_root()` 在 `sys.frozen` 时返回 `sys._MEIPASS`，`alembic_config()`
   从该目录取 `alembic.ini` 与 `alembic/`；非 frozen 仍用源码树路径。
3. 验收：冻结产物运行 `init-db`，再启动 `rpc-serve` 执行 `save.list`/`player.search`，确认迁移与查询正常。
4. 排除 `tests/`、`backend/var/`，避免把存档/数据库打进产物。

## 10. nation.name 外部映射（来源与许可证）

### 10.1 为什么需要外部映射

fmsave 官方文档明确说明：存档中不存储国家名称，fmsave 也不读取游戏安装目录中的名称；外部程序应以
`nations.database_id` 为键建立自己的名称表。因此 `nation.name` 在本项目中**不是存档解析结果**，而是
外部数据；fmsave 适配层未做任何“尝试读取国家名”的改动。

### 10.2 来源与获取

| 项目 | 内容 |
| --- | --- |
| 来源 | FM Base 论坛帖 “Unique ID's of Nations and Clubs”（2010-08-03） |
| URL | `https://fm-base.co.uk/threads/unique-ids-of-nations-and-clubs.40543/` |
| 获取日期 | 2026-12-05 |
| 本地落地 | `backend/pitchlens_backend/resources/nation_name_map.csv`（`nation_database_id,name,note`，251 行；`docs/` 下不再保留副本，见 `docs/nation_name_map.md`） |

### 10.3 交叉验证记录

以下 id 在来源表中的名称与真实存档中的俱乐部/球员证据一致（`database_id → name`）：

| database_id | 来源表名称 | 存档佐证 |
| --- | --- | --- |
| 367 | Cuba | 古巴俱乐部与球员 |
| 765 | England | 英超/英格兰联赛俱乐部 |
| 771 | Germany | 德甲/德国联赛俱乐部 |
| 802 | Serbia | 塞尔维亚俱乐部 |
| 1435 | Australia | 澳超俱乐部 |
| 62002127 | Montenegro | 黑山俱乐部 |

此外，来源表中 208 个 id 与存档 `database_id` 全部精确命中（208/208），没有出现来源表有、存档无的 id。

### 10.4 覆盖与分类（229/251，22 条历史条目留空）

| 类别 | 数量 | `note` 内容 |
| --- | --- | --- |
| FM Base 2010 UID 表 | 208 | `source: FM Base 2010 UID list` |
| 俱乐部/球员证据确认 | 19 | `confirmed via club/player evidence` |
| 用户确认的 FM 独立国籍 | 2 | 8162661 / 13100103：`confirmed by user (FM existing nationality)` |
| 历史/停用条目（存档中无球员、无俱乐部） | 22 | 名字留空（CSV 行保留，`note` 为 `no players or clubs; suspected historical/deprecated entry; unconfirmed`） |

22 个历史条目在导入时标 `not_applicable`（note `historical/deprecated entry; no players in save; ignored`，
不参与聚合判定）：574、575、577、583、584、100349、103277、114502、145174、208996、219003、788980、
788987、788995、788999、5626565、5630219、13116454、29118470、52024163、62003815、82082540。

19 个证据确认项：Gibraltar (214394)、Kosovo (217945)、French Guiana (917496)、Guadeloupe (917498)、
Martinique (917502)、Sint Maarten (917506)、Saint-Martin (917508)、Réunion (917510)、Mayotte (918740)、
Wallis and Futuna (918745)、Saint Pierre and Miquelon (918748)、Kiribati (209002)、Crimea (215446)、
Northern Mariana Islands (23008660)、Tuvalu (23088616)、South Sudan (13113220)、Micronesia (15064643)、
Bonaire (214395)、Saint Barthélemy (82082526)。

### 10.5 重导入结果（真实存档）

- 源文件哈希 `65134a1e098367d144d972db7833bb50ab4aeb9e894f4fb4e3fdafdc33c1ebe3`；最终保留的导入为
  `9bf0b126-e706-49e9-b4b4-28be7d0eca1c`（`backend/var/real.db`，由本轮 Task B 重建）。此前迭代中的
  `real-fixed.db`（导入 `64bf0e71-261b-4f50-9b7b-5977cf44067e`）与 `real.db`（导入
  `b4146b03-2019-4eb3-bd6d-737b21f7bf82`）数据完全等价，已随库收敛删除，见 §15。
- `nations`：251 行；`name` 非空 229 行，空 22 行。
- `field_quality`（`entity_type='nation' AND field_name='name'`）：逐国家 229 行 verified、22 行
  `not_applicable`；另有 1 行聚合 `entity_uid='*'`，状态 **verified**，note
  `source: external_map; 229/229 active nations named; 22 historical entries N/A`。
- 库级计数（337 行）：verified 291 / unconfirmed 23 / missing 0 / not_applicable 23；
  注册口径（86 行，仅 `entity_uid='*'`）：verified 62 / unconfirmed 23 / missing 0 / not_applicable 1。
- 无球员引用的国家显示 `#<nation_id>` 占位（如 `#238`），不返回空字符串；`player.search` 支持
  `#238` / `#239` 占位筛选。
- 名称语言：英文原名（England、Spain、Cuba），不提供中文翻译；未来本地化通过新增 `display_name` 列实现，
  不修改 `name` 的语义与 provenance。
- CA/PA 升级后 `quality_json` 计数变化：verified 286 → 288、unconfirmed 50 → 48（2 行为 player 聚合
  ability 字段，见 §11）；其余计数不变。

### 10.6 单一来源决策（方案 A）

此前映射表同时存在于 `docs/nation_name_map.csv` 与 `backend/pitchlens_backend/resources/nation_name_map.csv`。
补 Monaco/Zanzibar 时包内资源被 Excel 占用写入失败，只有 docs 副本被改到，两份内容分叉；打包后的桌面端
读包内资源、测试读 docs 副本，同一份代码会看到不同的 227/229。Task 3B 采用**方案 A**：
`backend/pitchlens_backend/resources/nation_name_map.csv` 为唯一来源，删除 `docs/nation_name_map.csv`，
以 `docs/nation_name_map.md` 说明并指向包内资源；
`backend/tests/test_nation_name_map_complete.py::test_map_has_a_single_home` 断言 docs 下不存在 CSV 副本。
方案 B（双份 + 同步测试）不采用，避免两份数据再次分叉。

### 10.7 许可证与分发声明

该映射表**随 backend 包分发**：唯一来源为 `backend/pitchlens_backend/resources/nation_name_map.csv`，
由 `nation_name_resolver` 从模块相邻的 `resources/` 目录加载；PyInstaller 打包态优先查找
`sys._MEIPASS/pitchlens_backend/resources/` 与 `sys._MEIPASS/resources/`，并须在 PyInstaller `datas` 中保留
（Task 4）。来源为社区整理的事实性 UID→名称对照；发布前仍需复核来源条款，或替换为可再分发数据源。
CSV 的 `note` 列保留每行来源标记，便于追溯。

### 10.8 Monaco / Zanzibar 的用户确认

8162661（1 名球员 Edoardo Cavaliere，Reggiana）与 13100103（1 名球员 Charles Tariku）在来源表中缺失，
原为 `source unverified`。**用户于 2026-12-05 明确确认**二者均为 FM 中实际存在的独立国籍：
8162661 = Monaco（摩纳哥）、13100103 = Zanzibar（桑给巴尔）。据此写入
`confirmed by user (FM existing nationality)`，状态由 `unconfirmed` 变 `verified`；
该确认只覆盖国籍名，不改变球员数或其它字段口径。

---

## 11. CA/PA 人工验证升级（17/20 例外，用户批准）

### 11.1 结论

- 抽样 20 人（`seed=20241205`，A–D 四档各 5 人）；17 人在游戏内可定位，3 人不可定位（不计入分母）。
- 可定位的 17 人中，CA 17/17、PA 17/17 与 fmsave 读值**精确一致**（`docs/ca_pa_validation.md` §7）。
- 原计划门槛为“≥20 名可定位球员通过”。用户于 2026-12-05 明确接受以 17 人升级，属于**经批准的例外**。

### 11.2 实现

- `services/field_validation.py` 是唯一覆盖表：`ability.current` / `ability.potential`，`game=FM27`，
  `build=27.1.1+2511875`，note 指向 `docs/ca_pa_validation.md`。
- 导入时 `apply_manual_verifications()` 只把**仍为 unconfirmed 的 player 级聚合字段**升为 `verified`；
  missing / not_applicable / 其他实体不受影响，重复应用幂等。
- 既有 `backend/var/real.db` 由一次性脚本 `backend/tests/manual/promote_manual_verifications.py` 就地更新：
  2 行 `field_quality` 升级 + `save_imports.quality_json` 变为 verified 288 / unconfirmed 48；导入 id 保留
  `b4146b03-2019-4eb3-bd6d-737b21f7bf82`，不重导入。
- 读取层：`player.get` 返回字段级状态；`player.search` 列表 `ability.status` 取 CA/PA 两字段合并结果
  （都 verified 才 verified）；`player.compare` 输出 `ca_status` / `pa_status`，不再固定 unconfirmed。
- snapshot 级 `quality_status` 仍为 unconfirmed，**不做**整体 verified 覆盖。

### 11.3 影响与限制

- 仅覆盖 build `27.1.1+2511875`。其他 build 的新导入不会自动继承；若对拍扩展，先在覆盖表登记新 build。
- 若未来重新抽样发现不一致，按 PL-DEC-025 的撤销路径处理：删除覆盖表条目，重导入或就地回退那 2 行，
  并把结论写回 `docs/ca_pa_validation.md`。
- 3 名不可定位球员（16–18 岁、无公开比赛记录）已在审核文档留档；它们不影响 17/17 的一致性结论。

---

## 12. 国籍显示 bug 根因（2026-12-05 确认）

### 12.1 结论

Task 3A 的真实导入没有加载 `--nation-map`，因此 `save.import` 只写入了 3 条 nation 聚合
`field_quality` 行，没有逐国家 `name` 行；`nations.name` 保持为空，UI 只能回退显示 `#<nation_id>`。
模拟 seed 直接在 `nations` 表写入了名称，掩盖了真实导入路径的问题。

### 12.2 证据

Task 3A Playwright 使用的临时数据库在测试清理时已删除；用**同一存档、同一未传 `--nation-map`
的 CLI 路径**重新导入复现：

| 项目 | 复现值 |
| --- | --- |
| 复现 import id | `9b3525d1-8838-46cc-b5d9-c898d6e7164e` |
| 存档 | `Lan Charles-阿斯顿维拉 (v03).fm`，hash `65134a1e…1ebe3` |
| counts | players 42,347 / clubs 25,898 / nations 251 / field_quality_rows **86** |
| `nations.name` 非空 | **0 / 251** |
| nation `field_quality` 行 | **3**，全部 `entity_uid='*'`：`nation_id` unconfirmed、`database_id` unconfirmed、`name` **missing** |
| 质量计数 | 61 verified / 23 unconfirmed / 1 missing / 1 not_applicable |

对照旧导入 `b4146b03-2019-4eb3-bd6d-737b21f7bf82`（Task 2B 映射后重导入）：

| 项目 | 旧导入 |
| --- | --- |
| `nations.name` 非空 | **227 / 251** |
| field_quality 总数 | **337** |
| nation 逐国家 `name` 行 | **251**（227 verified / 24 unconfirmed） |
| nation 聚合行 | **3** |
| 质量计数 | 288 verified / 48 unconfirmed / 0 missing / 1 not_applicable |

模拟 seed（`apps/desktop/scripts/seed_demo_db.py`）确实在 `Nation(...)` 中直接写入
`NATIONS` 字典的名称，并只生成 12 条逐国家行、没有 3 条 nation 聚合行；`demo-desktop.db`
中 13 个国家有 12 个非空名称。该路径与真实导入不同，故 mock 测试通过但真实导入失败。

### 12.3 修复方向

- backend 包内分发 `nation_name_map.csv`，未显式传 `--nation-map` 时默认加载。
- seed 改为走同一个 resolver/质量行生成路径，不再直接写 `nations.name`。
- 资源缺失时降级为 unconfirmed（不崩溃），而不是回退为 missing。
- 质量概览默认展示 86 行注册字段口径，337 行实体×字段口径放入折叠说明。

### 12.4 修复落地与验证

- `import_service` 在 `nation_names is None` 时调用 `load_default_nation_resolver()`；显式
  `--nation-map` / RPC `nation_map` 仍优先。种子脚本与真实导入共用
  `services/nation_mapping.py::nation_name_quality_rows`，mock 不再直接写 `nations.name`。
- 资源路径：开发态为 `pitchlens_backend/resources/nation_name_map.csv`；打包态依次查找
  `sys._MEIPASS/pitchlens_backend/resources/nation_name_map.csv`、
  `sys._MEIPASS/resources/nation_name_map.csv`。缺文件或解析失败时返回空 resolver，
  `nation.name` 降级为 unconfirmed，不抛异常。
- 修复后真实重导入（未传 `--nation-map`）：import id `64bf0e71-261b-4f50-9b7b-5977cf44067e`，
  34.2s；`nations.name` **227/251**，`field_quality`
  总行数 **337**，nation 逐国家 `name` 行 **251** + 聚合行 **3**，质量 **288/48/0/1**；
  注册字段口径为 **61/24/0/1**（`nation.name` 聚合行由 missing 变为 unconfirmed，因此
  未加载映射时的 61/23/1/1 不再成立）。
- Playwright 真实导入断言国籍列无纯数字 id，至少一条显示英文名（首行 `Norway`）。

---

## 13. attributes_json 真实形状回归缺口（Task 3 收尾）

Task 2B 的 RPC 集成测试使用 `rpc_support.py` 的 6 人合成数据；种子虽然调用
`grouped_attribute_mapping`，但没有断言落库后的 JSON 一定是“5 组 × 52 键”的分组形状，
也没有用真实导入样本验证 `player.get` 的 52 项属性。因此“分组存储被当作扁平结构读取”的
回归没有被集成测试捕获。

修复后补充：

- `backend/tests/test_import_service.py` 断言 `attributes_json` 的顶层键恰好是 5 个分组，
  每组键数与 `ATTRIBUTE_GROUPS` 一致，并集为 52 项。
- `backend/tests/test_real_sample_detail.py` 用真实存档截取 100 名球员导入，直接调用
  `player.get`，断言返回 52 个扁平属性键、全部 `verified`，且至少一名样本 52 项值非空。
- `docs/rpc_contract.md` 已明确“分组存储、扁平返回”；`player.get.attributes` 是
  `{attribute_name: {value,status,note}}`，不是按技术/精神/身体嵌套。

---

## 14. Task 3B：球员比较页（实现与偏差）

### 14.1 IPC 与 RPC 面

- 新增 6 个通道（均在 `apps/desktop/electron/ipc.ts` 注册，preload 白名单同步，仍走
  `contextBridge` + `deepFreeze`，renderer 无 Node 访问）：`player:compare`、`comparisonPreset:save`、
  `comparisonPreset:list`、`comparisonPreset:delete`、`role:list`、`role:score`。RPC 总数 19 → 25。
- 未暴露 shortlist 相关通道（按 3B.1 留给后续任务）。
- `apps/desktop/tests/e2e/security.spec.ts` 断言桥接键从 `['export','player','save']` 更新为
  `['comparisonPreset','export','player','role','save']`，并确认 `player.compare` 已暴露、
  `require/process/module/ipcRenderer` 仍不可见。

### 14.2 比较方案持久化的**增量**字段（不修改既有方法签名）

3B.3 要求方案至少保存 `player_uid` 列表、自定义权重、可选角色 profile 与保存时的 `save_import_id`。
原 `comparison_presets` 表只有 id/name/description/player_uids_json/weights_json/created_at/updated_at，
`PresetSaveParams` 也只有 name/description/player_uids/weights。处理方式为**纯增量**：

- 新迁移 `b7d2e5f9c1a4_preset_context`（down_revision `9c1f2a7b4d10`）为 `comparison_presets`
  增加可空列 `role_profile`、`save_import_id`；`alembic` 版本表为 `schema_migrations`。
- `PresetSaveParams` 增加可空 `role_profile`、`save_import_id`；`ComparisonPresetView` 回显二者。
  既有字段与方法名不变，旧方案（两列为 NULL）继续可读。
- sidecar 启动时 `upgrade_database()` 自动迁移，因此 `backend/var/real.db` 等既有库无需手工操作。

### 14.3 页面与图表

- `apps/desktop/src/pages/ComparisonPage.tsx` + `components/comparison/*`（PlayerPicker、SelectedPlayers、
  WeightEditor、AttributeMatrix、RadarPanel、HeatmapPanel、RolePanel、PresetBar）与
  `components/charts/EChart.tsx`（Apache ECharts 6.1.0，按需注册 Radar/Heatmap/Bar + CanvasRenderer）。
- 2–6 人限制：少于 2 人不发比较请求并提示；达到 6 人禁用搜索框与“加入”按钮。
- 数据诚实性：差异、权重、角色评分全部由后端 `compare` / `role.score` 计算，前端不重算；
  missing 单元格显示 `—`（非 0），雷达图维度在任一球员缺值时整维跳过并在面板列出“跳过原因：并非 0 值”；
  热力图不生成缺失单元格；角色评分在 coverage 不足时标“数据不完整”，完全无数据时标“不评分”；
  CA/PA 或属性存在 unconfirmed 时页面顶部横幅明示，tooltip 标注“（未确认）”。

### 14.4 开发态默认数据库（Task B2 决策）

此前开发态默认 `backend/var/desktop-dev.db`（并不存在），启动会静默新建空库、看不到任何导入。
现改为：存在 `backend/var/real.db` 时默认打开它，否则回退 `desktop-dev.db`；`PITCHLENS_DB` 仍最优先，
打包态仍是 `<userData>/pitchlens.db`。Playwright 两个 project 都显式传 `PITCHLENS_DB`，不受影响。

### 14.5 测试

- Mock（`tests/.tmp/e2e-demo.db`，17 passed）：新增 `comparison.spec.ts`（增删换 + 6 人上限）、
  `comparison-preset.spec.ts`（权重 → 保存 → 重置 → 加载 → 删除）、
  `comparison-honesty.spec.ts`（missing 属性跳过、unconfirmed CA/PA 横幅、tooltip 纯函数断言）。
- Real（`backend/var/real.db`）：`comparison-real.spec.ts` 完成“搜索 → 选 2 人 → 比较 → 调权重 →
  保存方案 → 清空 → 重新加载 → 图表复核 → 删除方案”闭环；方案在测试结束前删除，真实库不留测试数据。
- 3B.8 未做项：Shortlist UI、Dashboard、存档自动检测、比较算法前端实现，均按指令不实现。

## 15. 库与导入列表梳理（Task B，2026-12-05）

### 15.1 处理前的故障态

`backend/var/` 下有 4 个"真实"库文件，彼此数据等价但导入 id 不同，UI 与测试各指向不同文件，
这正是"重启后看不到导入 / 看到 0 球员空库"的来源：

| 文件 | ready 导入 | 说明 |
| --- | --- | --- |
| `real.db` | `b4146b03-2019-4eb3-bd6d-737b21f7bf82` | 首轮真实导入（337 行 field_quality） |
| `real-fixed.db` | `64bf0e71-261b-4f50-9b7b-5977cf44067e` | 修 CA/PA 与 337 行口径后的增强导入 |
| `rootcause-before.db` | 1 条故障复现导入 | 故障复现，仅作取证 |
| `real.db.pre-nation-map.bak` | 同上（映射前快照） | 备份 |

`backend/var/desktop-dev.db` 则**不存在**，而开发态默认指向它，于是每次启动都新建空库。

### 15.2 处理方式：收敛为单一库，删除而非 archive

- 直接删除 `backend/var/real.db` 后用正式 CLI 全量重导（`init-db` → `import-save`），得到唯一库与
  唯一导入 `9bf0b126-e706-49e9-b4b4-28be7d0eca1c`。**没有删除任何 .fm 原存档**，重新导入全部来自原文件。
- 其余 3 个库文件（`real-fixed.db`、`rootcause-before.db`、`real.db.pre-nation-map.bak`）、
  探针库 `_probe.db` 在数据核对通过后删除，不留 archived 行——它们不是"旧数据"，而是"同一数据的重复副本"，
  保留只会继续制造"UI 连错库"的歧义；原始取证信息已在 §10 与 git 历史中记录。
- 选择删除行而不是 `archived` 标记：`save_imports` 表没有 archived 概念，且重复副本的导入 id 从未被任何
  方案/测试引用（当时 presets 为 0）。

### 15.3 处理后的最终库状态

- **1 个真实库**：`backend/var/real.db`，**1 条 ready 导入** `9bf0b126-…`（42,347 球员 / 251 国家 /
  337 行 field_quality），`nations.name` 229/251，Monaco/Zanzibar 已落名，22 个历史国家为 `not_applicable`。
- **1 个演示库**：`backend/var/demo-desktop.db`，`seed_demo_db.py` 的默认输出（2 条 ready 演示导入：
  `demo-experimental-import` 60 人、`demo-known-import` 5 人），仅用于本地手动试玩；Playwright 用的是
  `apps/desktop/tests/.tmp/e2e-demo.db`（每次测试重建），两者互不影响。
- 开发态默认库（`electron/paths.ts`）：存在 `real.db` 即打开它，否则回退新建 `desktop-dev.db`；
  `PITCHLENS_DB` 最优先；打包态 `<userData>/pitchlens.db`。

---

## 16. Task 3C：视觉一致性与截图验收（实现与偏差）

### 16.1 热力图：连续单色 → 离散发散色阶

改造前 `HeatmapPanel` 使用连续 `visualMap`（min 1 / max 20）叠加 7 段单色 ramp，有两处不诚实/不可读：
同一属性上的差异看不出方向（只有深浅），且没有“相对基线”的语义。现改为：

- 默认**发散色阶**：`delta = player − baseline`，11 档（`≤−10`、`−9~−7`、`−6~−5`、`−4~−3`、`−2~−1`、
  `0`、`+1~+2`、`+3~+4`、`+5~+6`、`+7~+9`、`≥+10`），红→灰→蓝；每格直接写带符号差值。
- 保留**顺序色阶**（1~20 绝对值 5 档）作为可切换视图；档位定义集中在
  `apps/desktop/src/components/comparison/heat.ts`，不散落在图表配置里。
- 基线自身缺值（无法计算差值）用中性块 + `—`，图例单列"基线缺失"；**球员缺值仍不生成单元格**，
  图例写明"缺失（不绘制）"，统计行单列"缺失 B 格（不绘制，绝不按 0）"。
- 属性级 `unconfirmed` 用琥珀色虚线描边（图例"未确认（虚框）"），不改变色阶数值。
- 图例由 HTML 渲染（`data-band` / `data-color` / `data-range`），不依赖画布像素，便于测试与无障碍阅读；
  画布 `aria-label` 同步概括档位与计数。

ECharts 画布无法读取 CSS 变量，`heat.ts` / `echartsSetup.ts` 中的十六进制色值属于设计分支，
已在文件头注明来源（`apps/desktop/src/styles/tokens.css` 的语义色）；这是有意保留的例外。

### 16.2 设计 token

新增 `apps/desktop/src/styles/tokens.css`（由 `index.css` 在 Tailwind 之后 import），提供圆角
（2/8/10/14/18/999）、字号（8–28）、间距、阴影、z-index 与约 80 个语义色（surface / line / control /
chip / toast 等）。`index.css` 的 `.card/.btn/.input/.chip/.skeleton` 全部改为引用 `var(--…)`，
并用一次性脚本把 15 个组件里的 `text-[Npx]` 与硬编码十六进制换成语义 utility。仍保留少量
`border-[#…]` 的散点由组件内联样式承担，属可接受残留；未引入任何 UI 库。

### 16.3 加载 / 空 / 错误状态统一

- 新增 `components/ui.tsx::PageLoading`（`cards|table|detail|inline` 四种变体），四个页面原先各自的
  skeleton 实现合并到它；空态统一到 `EmptyState`，并补了 `database-empty` / `import-empty-state` 等 testid。
- 新增 `src/lib/errors.ts::sanitizeErrorMessage`：剥离 Windows/POSIX 路径与 Python traceback，
  已知失败（`file is not a database`、`database is locked`、`missing module` 等）翻译为中文可读摘要，
  未知异常只保留类名+首行并截断到 220 字符。**原始堆栈不再渲染给用户**，只写 renderer console 与
  sidecar stderr；`ErrorPanel` 固定显示"详细堆栈不会展示给用户，已写入日志与 stderr"。
- 数据库空态文案修正：此前无论是否输入关键词都显示"这个导入还没有球员"，现在按“已应用的关键词”
  生成"关键词「…」与当前筛选条件没有命中任何球员"。

### 16.4 卡片与对齐（3C.4）

`SelectedPlayers` 改为 `auto-fit minmax(148px)` 网格；姓名两行不截断、CA/PA 横排、
`StatusBadge` 加 `shrink-0 whitespace-nowrap`（修复 6 人时"未确认"竖排换行）。
`PageLoading` 骨架覆盖层用 `bg-sticky/85`，表格骨架与真实行高一致，加载完成不跳动。

### 16.5 演示库的 `unconfirmed` 构造

为让热力图虚框与 tooltip 可被真实渲染验证，seed 在**实验性导入**的 800001 上额外写 2 行
`field_quality`（`attributes.finishing`、`attributes.passing` = unconfirmed）。这使演示库
实体×字段总行数从 99 变 101、注册口径 86 行不变；`import-list.spec.ts` 的上限同步改为 101 行。
生产导入路径不受影响（seed 专属逻辑由 `verified_ability` 分支隔离）。

### 16.6 截图验收流水线

- `apps/desktop/tests/screenshots.spec.ts` 为第三个 Playwright project `screenshots`：
  viewport 固定 1440x900 / 1920x1080（CDP `Emulation.setDeviceMetricsOverride`，CSS 像素截图，
  每张断言尺寸），数据源固定 `backend/var/real.db`（单一 ready 导入 `9bf0b126-…`）与
  `backend/var/demo-desktop.db`。
- `before/` 为改造前基线（22 状态 × 2 = 44 张，已用 `before/.frozen` 冻结，重拍需
  `SHOT_ALLOW_BEFORE_RESHOT=1`）；`after/` 为改造后（43 状态 × 2 = 86 张），按 `SHOT_PAGES` 分块重跑，
  只裁掉对应页面前的旧图，避免误删其它页面。
- 加载骨架截图使用 CDP CPU 限速 + 暂停渲染线程抓帧（`Page.captureScreenshot`），不是等待后的回填；
  侧车失败截图使用损坏文件作为 `PITCHLENS_DB`（而非不存在的路径，后者会建空库）。
- `docs/screenshots/task-3c/INDEX.md` 与 `STATUS.json` 由 `apps/desktop/scripts/build-screenshot-index.mjs`
  生成：成对列出 before/after、标 `fixed`/`new`、每张图记录 sha256 与字节数。`INDEX.md` 同时记录
  已知限制（空库时数据库/比较入口禁用、故这两页没有"无导入"空态截图）。

### 16.7 测试与未做项

- 新增 `tests/e2e/visual-states.spec.ts`（mock）：11 档图例与顺序色阶切换、缺失统计行（"绝不按 0"）、
  关键词空态文案、错误摘要剥离堆栈与路径。Mock 21 passed、Real 3 passed、backend 130 passed。
- 3C.7 未做：不引入新 UI 框架、不替换 ECharts、不做路由拆分、不改比较/评分算法、不改数据模型。

## 17. 打包态 stdio 编码缺陷与中文路径修复（v1.0.0-rc2，2026-12-05）

### 17.1 现象与根因

安装版导入 `D:\Football Manager\Lan Charles-阿斯顿维拉.fm` 失败，UI 显示：

```text
invalid params: path: Input should be a valid string, unable to parse raw data as a unicode string
```

根因不是 Electron 或对话框，而是 Python sidecar 的文本流：

- 修复前 `rpc/server.py` 用 `for line in sys.stdin` 读取 NDJSON，完全依赖文本流默认编码；
  协议输出端 `serve()` 曾单独把 stdout reconfigure 为 `utf-8/replace`，所以 stdout 协议本身
  是 UTF-8，真正坏掉的是 **stdin**（以及未配置的 stderr 日志）。
- PyInstaller 6.16.0 的 Windows 进程在 stdout 为管道时使用 `gbk/surrogateescape`：
  `sys.stdin.gbk/surrogateescape`、`sys.stdout.gbk/surrogateescape`、
  `sys.stderr.gbk/backslashreplace`，`sys.flags.utf8_mode=0`，preferred encoding `cp936`。
- 该 bootloader 实测**忽略** `PYTHONIOENCODING=utf-8`、`PYTHONUTF8=1`、
  `PYTHONLEGACYWINDOWSSTDIO=1`；开发态 `python -m pitchlens_backend.rpc` 默认同样是 gbk，
  只是 Electron 开发脚本设置了 `PYTHONIOENCODING=utf-8` 才未暴露。因此这是代码依赖平台默认编码
  的缺陷，打包只是让它变得必现。
- gbk/surrogateescape 把 UTF-8 字节解成孤立代理字符，Pydantic v2 报
  `string_unicode: unable to parse raw data as a unicode string`，路径校验失败。

### 17.2 修复（不改 RPC 方法签名、不改业务逻辑）

- `backend/pitchlens_backend/rpc/server.py`：
  - 启动时 `_configure_stdio()` 将 stdin/stdout 设为 `utf-8/strict`、stderr 设为
    `utf-8/replace`，并记录实际值：`stdio encodings stdin=... stdout=... stderr=...`；
  - NDJSON 读取改为 `sys.stdin.buffer.readline()` + `decode("utf-8")`，不再依赖文本流；
    非法 UTF-8 帧返回 `invalid_request` + 中文提示并继续服务；
  - 写入改为整行 `encode("utf-8")` 后写 `sys.stdout.buffer` 并 flush；
  - 测试注入 `StringIO` 时保留文本回退路径。
- `backend/pitchlens_backend/schemas/rpc.py`：`SaveImportParams.path/nation_map` 的前置校验
  接受 UTF-8 bytes（兼容旧客户端），字符串先试 `encode("utf-8")`；失败返回
  `存档路径包含无法识别的字符，请将存档复制到英文路径后重试`，不使用 `errors="ignore"`。
- `apps/desktop/electron/sidecar.ts`：stdin 显式写 `Buffer.from(line + "\n", "utf8")`；
  stdout/stderr 已显式 `setEncoding("utf8")`（保留并加注释）。

### 17.3 验证

- 冻结 sidecar 启动日志：`stdio encodings stdin=utf-8/strict stdout=utf-8/strict stderr=utf-8/replace`。
- 冻结 sidecar + 二进制管道一次导入四种路径全部成功：`save.fm`、
  `测试存档.fm`、`Lan Charles-阿斯顿维拉.fm`、`测试 目录\Lan Charles-阿斯顿维拉.fm`；
  同一内容按 hash 去重，指向同一 import 行。
- 开发态模块入口在 `PYTHONIOENCODING=gbk` 下导入 `D:\pitchlens-test\测试存档.fm` 成功。
- 缺文件的中文路径返回 `not_found`（消息含原路径），不再出现 Pydantic 英文错误。
- 原始存档 `D:\Football Manager\Lan Charles-阿斯顿维拉.fm`（122,947,478 B）只读导入成功，
  36.4 s，42,585 球员；它比 `tmp_saves` 的副本（117,663,796 B，42,347 球员）新，
  两者 hash 不同，因此数量不同是预期结果，不是回归。

### 17.4 测试与发布

- 新增 `backend/tests/test_stdio_encoding.py`：模拟 gbk TextIOWrapper 包裹二进制管道，
  覆盖四种中文/空格路径、非法 UTF-8 帧、bytes/孤立代理字符校验、GBK 环境下的模块入口。
- 版本升级为 `1.0.0-rc2`（rc1 安装包含此缺陷，未通过发布验收）。
