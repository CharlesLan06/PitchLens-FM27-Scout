# Task 2A 实现偏差与验收记录

**状态：** 2A 完成，等待 Task 2B。
**范围：** Pydantic schema、SQLAlchemy 表、Alembic 迁移、fmsave 适配层、事务化导入服务、CLI 与测试。
**不做：** RPC、前端、检索/比较 API、CA/PA 游戏内语义对拍（独立任务，3A 前完成）。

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
| 5 | CA/PA | 存储 `ca` / `pa`，`ability.status` 固定 `unconfirmed`，`data_quality.ability_status=unconfirmed` | Gate 1 第 2 条：语义对拍不属于 2A；对拍（≥20 名球员）通过前，UI 不得显示 verified。 |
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
| 2. CA/PA 语义对拍是 3A 前独立任务 | 2A 只存 `ca/pa` 并标 `unconfirmed`；未做对拍 | `field_quality` ability 两行 `unconfirmed`；`docs/DEVIATIONS.md` 记录待办 |
| 3. 状态枚举四值；`potential_range_code` 为 `not_applicable` | `FieldStatus` 四值；`mapping.NOT_APPLICABLE_FIELDS`；真实导入 1 行 `not_applicable` | `test_schemas.py`、`test_adapter.py`、`data_quality_report.json.task_2a_contract` |
| 4. 流式写库；禁止全量 list；分块 + 单事务；峰值 ≤1.5× 解码 | `iter_players()` 逐条 yield；每 1,000 条一个 chunk；单事务；446.6 MB | `import_service.py`、`benchmark.md` §14.4 |
| 5. 性能基线写 `docs/benchmark.md`；search ≤300 ms、compare ≤1 s 待 2B | 已写 §14；search/compare 未实现 | `benchmark.md` §14.5 |
| 6. 52 属性逐一列出且不在 unconfirmed 清单 | `task_2a_contract.attribute_field_names` 52 项；`all_status_verified=true`；`unconfirmed_attribute_names=[]` | `test_quality_report.py` |

---

## 4. 未完成 / 风险

1. **CA/PA 游戏内对拍未做**：3A 前至少抽 20 名球员，确认 CA/PA 语义；结果决定 UI 上 verified 还是
   unconfirmed。这不是 2A 的缺陷，而是明确推迟的独立任务。
2. **真实存档导入未纳入 CI**：`pytest` 用 fixture；真实存档 42k 球员导入需手工运行（约 129 s）。
3. **国家名映射缺失**：存档无国家名，`nation.name` 当前为 NULL，3A 需要静态映射并记录来源/许可证。
4. **字段级逐球员 provenance 未落库**：当前 `field_quality` 是导入级聚合；若 3A 要逐球员显示“该字段为何
   unconfirmed”，需要扩展明细表或从 `quality_status + note` 推导。
5. **性能总耗时超 86 s 基线口径**：见偏差 #8；2B 若要压总耗时，应先做 profile，优先看 Pydantic 校验和
   JSON 构造，而不是 SQLite 索引。
6. **`role_profiles` 无种子数据**：表已建，角色画像内容和许可证记录留给后续 Task。
7. **未实现 `init-db` 以外的迁移升级 UI**：CLI 支持 `init-db`（Alembic `upgrade head`）；应用启动时的迁移
   策略属于 3A/sidecar 生命周期。
8. **README 仍以 M0 为主**：本次仅做最小状态更新，完整里程碑状态在 2B/3A 收尾时统一整理。

---

## 5. 复现命令

```powershell
cd "E:\DSH PitchLens Project\pitchlens\backend"

# 测试（32 项，约 3 秒）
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
