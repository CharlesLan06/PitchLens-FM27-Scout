# PitchLens 数据字典

本文件定义 SQLite 缓存中的表、关键字段、质量状态与聚合语义。字段与存档源的完整对照见
[`docs/field_mapping.md`](field_mapping.md)；导入验收数据见
[`docs/data_quality_report.json`](data_quality_report.json)；RPC 视角见
[`docs/API.md`](API.md) 与 [`docs/rpc_contract.md`](rpc_contract.md)。

## 1. 数据库与表

数据库默认位于 Electron `userData`：`%APPDATA%\PitchLens\pitchlens.db`。
所有表由 Alembic 迁移创建（`backend/alembic/versions/`），迁移版本记录在
`schema_migrations`。

| 表 | 作用 | 是否可重建 |
| --- | --- | --- |
| `save_imports` | 一次导入尝试及其统计/质量/耗时 JSON | 可从存档重建 |
| `players` | 球员身份目录（UID、姓名、首末次出现） | 可重建 |
| `nations` | 国家目录（ID、database_id、英文名） | 可重建 |
| `clubs` | 俱乐部目录（名称、国家、声望、球队/性别 JSON） | 可重建 |
| `save_player_snapshots` | 某次导入中每名球员的快照（核心表） | 可重建 |
| `field_quality` | 每次导入的字段级质量断言 | 可重建 |
| `shortlists` / `shortlist_members` | 用户收藏夹 | **用户数据，不重建** |
| `comparison_presets` | 用户保存的比较方案 | **用户数据，不重建** |
| `role_profiles` | 内置角色画像与权重 | 随应用版本 |
| `custom_weights` | 用户自定义权重集 | **用户数据，不重建** |

设计约束：`save_imports` 是原子单位；同一文件哈希只允许一个 `ready` 导入
（SQLite 部分唯一索引），重复导入幂等；快照唯一键 `(save_import_id, player_uid)`；
用户数据不对可重建的球员缓存建外键。

## 2. 关键字段

### 2.1 `save_imports`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | TEXT(36) | UUID 主键 |
| `file_hash` | TEXT(64) | 存档内容 SHA-256；幂等去重键 |
| `file_name` / `file_size_bytes` | TEXT / BIGINT | 原始文件名与字节数 |
| `game_version` | TEXT(32) | 游戏代号（如 `FM27`） |
| `build` / `build_number` | TEXT / INT | 游戏 build 字符串与数值（如 `27.1.1+2511875`） |
| `known_build` | BOOL | build 是否在已知稳定列表 |
| `is_experimental` | BOOL | 是否需要显示“实验性版本”提示 |
| `status` | TEXT(16) | `pending/running/ready/failed/cancelled` |
| `started_at` / `completed_at` | DATETIME | 导入时间 |
| `error_message` | TEXT | 失败/取消原因 |
| `fmsave_version` / `adapter_version` | TEXT | 解析器与适配器版本，便于复现 |
| `game_date` | DATE | 存档内游戏日期 |
| `db_version` | TEXT | 导入时数据库 schema 版本 |
| `counts_json` | JSON | 球员/俱乐部/国家等计数 |
| `quality_json` | JSON | 质量汇总（含 registry 与全量口径） |
| `timings_json` | JSON | 各阶段耗时（毫秒） |
| `warnings_json` | JSON | 导入警告列表 |
| `peak_memory_bytes` | BIGINT | 解析峰值内存 |

### 2.2 `save_player_snapshots`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `save_import_id` + `player_uid` | — | 复合唯一键 |
| `name` | TEXT | 存档中的显示名（不改写） |
| `age` | INT | 年龄（导入时） |
| `nation_id` | BIGINT | 指向 `nations.nation_id`；名称来自外部映射 |
| `club_uid` / `club_name` | BIGINT / TEXT | 当前俱乐部 |
| `primary_position` / `position_group` | TEXT | 主位置与位置组 |
| `positions_json` | JSON | 各位置熟练度（natural/accomplished/...） |
| `ca` / `pa` | INT | 当前/潜在能力；质量见 §3.3 |
| `attributes_json` | JSON | **规范来源**：52 项属性，按 5 组存储 |
| `quality_status` | TEXT(16) | 该快照的整体质量状态 |
| `pace`/`passing`/`finishing`/`tackling`/`vision`/`work_rate` | INT | 为高频筛选物化的 6 个属性列，始终由 `attributes_json` 派生 |
| `contract_json` | JSON | 合同信息（含 `value`、`value_state`、`squad_status`、`kind` 等；`value_state` 为 v1.3.1 导入时写入，旧行为空）；无合同为 NULL |
| `created_at` | DATETIME | 快照写入时间 |

`player.get` / `player.compare` 在读取时把 `attributes_json` 扁平化为 52 个裸属性名，
并叠加 `field_quality` 的字段级状态；写入端只有一套校验后的 schema。

### 2.3 `field_quality`

| 字段 | 说明 |
| --- | --- |
| `save_import_id` | 所属导入（复合主键之一） |
| `entity_type` | `player` / `club` / `nation` |
| `entity_uid` | 实体 ID；聚合行为 `"*"` |
| `field_name` | 字段或区段名（如 `name`、`attributes.finishing`、`ability.ca`） |
| `status` | `verified` / `unconfirmed` / `missing` / `not_applicable` |
| `note` | 证据来源或原因（如 `source: external_map`） |

### 2.4 `nations`

| 字段 | 说明 |
| --- | --- |
| `nation_id` | 存档内国家 ID（主键） |
| `database_id` | 存档数据库 ID，外部映射的键 |
| `name` | **外部映射**得到的英文名；未命中为 NULL |
| `last_seen_import_id` | 最近引用该国家的导入 |

## 3. 质量四态

所有字段级状态只取以下四值（`schemas/enums.py::FieldStatus`）：

| 状态 | 含义 | 展示 |
| --- | --- | --- |
| `verified` | 已由真实存档与人工对拍/明确来源证实 | 正常显示 |
| `unconfirmed` | 解析成功但缺少独立证据（如其他 build 的 CA/PA） | 标记“未验证”，不参与评分 |
| `missing` | 应有值但存档/映射中没有 | 显示 `—`，计入缺失 |
| `not_applicable` | 该字段/实体在此语境不适用（如历史国家、空合同） | 不参与分母 |

### 3.1 两个计数口径（不可相加）

- **字段注册口径** `quality_field_registry`：`entity_uid = "*"` 的 86 行
  （球员 70 + 俱乐部 13 + 国家聚合 3）。导入页默认展示这一口径。
- **全量证据口径** `quality`：全部 `field_quality` 行，共 337 行（含 251 条逐国家映射）。

真实存档（build 27.1.1+2511875）当前值：

| 口径 | verified | unconfirmed | missing | not_applicable | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 86 行注册 | 62 | 23 | 0 | 1 | 86 |
| 337 行全量 | 291 | 23 | 0 | 23 | 337 |

### 3.2 `nations.name` 与聚合语义

- 来源：外部 CSV `backend/pitchlens_backend/resources/nation_name_map.csv`（随包分发，
  PyInstaller 下从 `_MEIPASS` 读取），以 `database_id` 为键；fmsave 不提供国家名。
- 命中：`verified`，`note = "source: external_map"`。
- 未命中且有球员引用：`unconfirmed`（真实数据缺口）。
- 未命中且无球员引用：`not_applicable`（历史/停用条目，不参与分母）。
- **聚合行**：`entity_type='nation'`、`entity_uid='*'`、`field_name='name'`。
  语义是“所有**适用**国家（存档中有球员引用）是否都有名字”：全部有名字 → `verified`；
  任一适用国家缺名 → `unconfirmed`。历史条目不参与分子/分母。
  真实存档为 229/229 适用国家有名字，22 个历史条目 N/A，聚合行 `verified`。
- 展示回退：`nation.label` 依次为 `name` → `#<nation_id>` → `"Unknown"`，绝不返回空串。

### 3.3 CA/PA 的字段级策略

- 默认 `unconfirmed`。
- 仅 `game=FM27` 且 `build=27.1.1+2511875`：经 17/20 人工对拍并由用户批准，
  标记 `verified`（PL-DEC-025）。其他 build 不继承。
- 快照整体未验证**不会**把 52 项属性降级；快照级状态只体现在
  `data_quality.snapshot_status`。

## 4. JSON 结构约定

- `attributes_json`：`{"technical": {...}, "mental": {...}, "physical": {...}, ...}`，
  读取时扁平化；字段名稳定，不随 UI 变化。
- `positions_json`：`{"DC": "natural", "DM": "accomplished", ...}`。
- `counts_json`：至少含 `players`、`clubs`、`nations`、`field_quality_rows`。
- `timings_json`：各阶段毫秒数，键与导入阶段同名（`hashing`、`detecting`、`players`…）。
- 所有 JSON 列写入前经 pydantic schema 校验；NULL 与“缺失”语义不同：
  JSON 列不会为 NULL，缺失字段表现为键不存在或值为 `null`。

## 5. 用户数据与缓存边界

- 收藏夹、比较方案、自定义权重属于用户数据，升级/重建缓存时保留。
- `players`、`nations`、`clubs`、`save_player_snapshots`、`field_quality` 可安全删除后
  从存档重建；UI 的“删除导入”只删对应导入的行。
- 导出文件写到用户选择的位置，或 `<db 目录>/exports/`；不写回存档目录。
