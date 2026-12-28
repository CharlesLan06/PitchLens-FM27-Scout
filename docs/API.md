# PitchLens RPC API

PitchLens 的桌面进程（Electron main）与 Python sidecar 之间使用 **stdio + NDJSON** 通信：
一行一个 JSON 对象，stdout 只承载协议消息，日志全部写入 stderr。完整实现契约见
[`docs/rpc_contract.md`](rpc_contract.md)；本文件是面向使用者的方法清单与调用示例。

- 版本：PitchLens v1.3.1（契约与 v1.3.0 相同：24 个 RPC 方法、无新迁移；`player.get` 的 `contract.value` 新增 `value_state` 字段级说明，见 §3.2）
- 入口：`pitchlens-rpc --db <path> [--export-dir DIR] [--workers N]`
- 默认数据库：`%PITCHLENS_DB%`，未设置时为当前目录 `pitchlens.db`
- 最大并发：线程池（默认 4；桌面应用以 `--workers 2` 启动）

> **方法数量说明**：v1.3.1 仍实际注册 **24 个 RPC 方法**（`handlers.method_names()`）：
> v1.2 的 21 个，加 v1.3.0 新增的 `tactics.catalog`、`club.search` 与 `club.squad`；v1.3.1
> 未新增方法。这里以实际注册表为准，不虚构方法。
> 进度通知 `progress` 与取消消息 `cancel` 不是请求方法，单独列在 §4。

## 1. 消息格式

请求（`id` 可为字符串或整数，必须回显）：

```json
{"id": 1, "method": "player.search", "params": {"page": 1, "page_size": 50}}
```

成功响应：

```json
{"id": 1, "success": true, "data": {"total": 42347, "items": []}}
```

失败响应：

```json
{"id": 1, "success": false, "error": {"code": "invalid_params", "message": "..."}}
```

进度通知（服务器主动发送，无 `id`；同一请求的 `percent` 单调不减）：

```json
{"method": "progress", "params": {"request_id": 1, "stage": "players", "percent": 42}}
```

取消（客户端发送，服务器不回复；被取消请求最终返回 `cancelled`）：

```json
{"method": "cancel", "params": {"request_id": 1}}
```

## 2. 错误码

| code | 触发条件 |
| --- | --- |
| `invalid_request` | 行不是 JSON 对象，或缺少 `id` / `method` |
| `invalid_params` | 参数未通过 pydantic 校验（含区间倒置、超出 2–6 人比较） |
| `method_not_found` | 未知方法 |
| `not_found` | 存档、球员、收藏夹或预设不存在 |
| `conflict` | 重复成员、重名收藏夹、目标文件已存在且未允许覆盖 |
| `cancelled` | 请求被 `cancel` 中断 |
| `unsupported_version` | 存档游戏版本不受支持 |
| `import_failed` | 解码或版本检测失败 |
| `export_failed` | 导出时的磁盘/写入错误 |
| `database_error` | SQLAlchemy / SQLite 错误 |
| `internal_error` | 未分类异常（stderr 有堆栈） |

## 3. 方法清单（24）

### 3.1 存档

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `save.import` | `path`（存档路径）；可选 `nation_map`（CSV 路径），缺省用包内 `resources/nation_name_map.csv` | `SaveImport` 摘要；期间发送 `progress`（阶段 `hashing → checking → copying → detecting → nations → clubs → players → quality → finalizing → done`） |
| `save.list` | 可选 `limit`（默认 50） | `{imports: [...], count}`，按开始时间倒序 |
| `save.summary` | 可选 `import_id`（默认最近一个 `ready` 导入） | 球员/俱乐部/国家计数、`quality`、`quality_field_registry`、年龄与能力分布、`nations_named/unnamed`、导入耗时 |
| `save.quality_fields` | `import_id`；`status ∈ {verified, unconfirmed, missing, not_applicable}`；可选 `limit`（1–50，默认 10）、`offset`（≥0） | 注册表口径（`entity_uid='*'`）下该状态的字段明细：`{import_id, scope: "registry", status, total, limit, offset, items}`；与实体×字段逐行证据不是同一口径 |
| `save.delete` | `import_id` | 仅删除该导入的快照与字段质量记录；无其他导入引用的目录行一并清理，共享目录行保留。返回 `{import_id, deleted: true, removed: {players, clubs, nations, snapshots, field_quality_rows}, preserved: ["shortlist_members", "comparison_presets"]}`（`removed` 为各表实际删除行数）；不返回或记录原存档路径 |

`save.import` 是幂等的：同一文件哈希的 `ready` 导入不会被重复写入（返回已有导入）。
`save.delete` 不删除用户原 FM 存档，也不触发重新哈希。最后一个导入、`running` 导入会被拒绝
（`conflict`）；删除当前导入时由前端先切换到另一个可用导入。Shortlist 与比较预设保留其松散的
导入/球员引用，不随导入级联删除；读取时只展示仍存在的球员。

### 3.2 球员

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `player.search` | 分页 `page`（≥1）、`page_size`（1–200，默认 50）；筛选/排序见 §5 | `{import_id,total,page,page_size,page_count,items,elapsed_ms,warnings}` |
| `player.get` | `player_uid`；可选 `import_id` | 字段级视图：52 项属性 + CA/PA + 位置 + 合同（含 nullable `contract_end_date`），每项 `{value,status,note}`；`contract.value` 另带 `value_state`（`ok`/`placeholder` 非卖品/`zero`/`unset` 未评估）；`position_scores` 为后端 15 个位置评分，与角色评分分开 |
| `player.compare` | `player_uids`（2–6）；可选 `weights`（属性→权重）或 `role_profile` | 标准化指标、缺失/未验证字段、加权得分、能力对照、`attribute_groups` 与逐属性 `min_value/max_value/mean/spread/ranks/leader_uids/low_uids`（均排除 missing/N/A）、位置评分、雷达与角色评分所需数据、`elapsed_ms`；不再返回热力图色块矩阵 |

### 3.3 收藏夹（v1.0 只有后端 API，无 UI）

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `shortlist.create` | `name`、可选 `description` | 收藏夹视图 |
| `shortlist.list` | 可选 `include_members` | `{shortlists, count}` |
| `shortlist.get` | `shortlist_id`、可选 `include_members` | 收藏夹视图（可含成员名） |
| `shortlist.add_member` | `shortlist_id`、`player_uid`、可选 `note` | 成员行 |
| `shortlist.remove_member` | `shortlist_id`、`player_uid` | `{shortlist_id, player_uid, removed}` |
| `shortlist.delete` | `shortlist_id` | `{shortlist_id, deleted}` |

### 3.4 比较方案

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `comparison_preset.save` | `name`、`player_uids`、`weights`；可选 `preset_id`（覆盖保存）、`role_profile`、`save_import_id` | 预设视图 |
| `comparison_preset.list` | — | `{presets, count}` |
| `comparison_preset.delete` | `preset_id` | `{preset_id, deleted}` |

方案只保存球员 UID、权重与角色代码，不复制球员数据；重新加载时按当前导入解析，
球员不存在会在响应中标记而不是整体失败。

### 3.5 导出

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `export.players_csv` | 与 `player.search` 相同的筛选条件，或 `player_uids`；可选 `destination`、`overwrite` | `{path,file_name,format,row_count,size_bytes,columns,...}` |
| `export.players_xlsx` | 同上 | 同上（`format: "xlsx"`，默认工作表名 `Players`） |

`destination` 由 Electron main 通过系统保存对话框取得；sidecar 不主动弹出任何窗口。
未给 `destination` 时写入 `<db 所在目录>/exports/`。

### 3.6 角色评分

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `role.list` | — | `{profiles: [...]}`（内置角色代码、名称、权重与来源） |
| `role.score` | `player_uids`；`role_code`；可选 `weights` | 每位球员 0–20 与 0–100 评分、属性覆盖率、贡献明细 |

### 3.7 战术目录与俱乐部（v1.3.0 起）

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `tactics.catalog` | — | 静态目录：`positions`（15 个存档位置，其中 14 个在 FM26/27 阵型中出场，`SW` 为旧版参考）、`slot_groups`、`roles`（40 项有球 + 39 项无球 = 79 项阶段职责）、`formations`（12 套 FM26/27 预设 + 18 套经典扩展 = 30 套，每套 11 个槽位，含坐标、默认职责与按阵型形态过滤后的可选职责）与 `meta` 计数/口径说明 |
| `club.search` | `import_id`；`query`（可为空，空查询返回球员人数较多的俱乐部）；可选 `limit`（1–30，默认 12） | `{import_id, query, count, matches}`；匹配快照中的俱乐部名、俱乐部目录名或简称，按精确简称 → 精确全称 → 前缀 → 包含 → 其他、再按球员人数排序 |
| `club.squad` | `import_id`；`club_uid` 或 `club_name` 二选一 | `{import_id, club, players, warnings}`：俱乐部信息 + 每名球员的 `position_fit`（15 个位置，优先存档 `positions_json.ratings`，缺失时回退编辑位置评分并标注 `source`）、`role_fit`（79 项阶段职责评分与覆盖率）与基础资料；无存档位置评分时 `warnings` 说明已回退 |

`club.squad` 中的位置与职责契合均为 PitchLens 编辑/辅助指标，不是 Sports Interactive 官方评分；
缺失属性按可用权重折算、不补 0。俱乐部搜索与阵容读取只读，不写入数据库。

## 4. 进度与取消

- `progress` 仅由长任务发送：`save.import`、`export.*`。
- 导入阶段：`hashing`、`checking`、`copying`、`detecting`、`nations`、`clubs`、`players`、`quality`、`finalizing`、`done`。
- 取消检查发生在导入阶段边界/分块之间、导出每 2000 行；取消的导入保留 `failed` 行与错误信息，
  取消的导出会删除半成品文件。
- 取消是“尽力而为”：已经完成的写事务不回滚，但导入以单个事务提交，未完成即不产生 `ready` 行。

## 5. `player.search` 参数

- 分页：`page`（≥1）、`page_size`（1–200，默认 50）；服务端分页，只返回表格字段。
- 文本：`query` 匹配姓名、俱乐部名、`player_uid` 子串（LIKE 通配符已转义）。
- 区间（闭区间，低值大于高值报 `invalid_params`）：`age_min/max`、`ca_min/max`、`pa_min/max`。
- 位置：`positions`（如 `["DC","STC"]`，匹配主位置或 natural/accomplished）、
  `position_groups`（`goalkeeper/defender/midfielder/attacker/unknown`）。
- 国家/俱乐部：`nation_ids`、`nation_name`（子串）、`club_ids`、`club_name`。
- 排序：`sort_by ∈ {name,age,ca,pa,club_name,primary_position,player_uid}`，
  `sort_dir ∈ {asc,desc}`；NULL 永远排在最后，次级键为 `player_uid`。
- 国籍对象：`{nation_id,name,label,status}`；`label` 依次回退 `name → #<nation_id> → "Unknown"`，
  不返回空字符串。

## 6. 质量计数口径（不可相加）

`save.summary` 返回两个口径：

| 字段 | 行数 | 含义 | 真实存档（build 27.1.1+2511875） |
| --- | ---: | --- | --- |
| `quality_field_registry` | 86 | `field_quality.entity_uid = '*'` 的字段注册行（球员 70 + 俱乐部 13 + 国家聚合 3），UI 默认展示 | verified 62 / unconfirmed 23 / missing 0 / not_applicable 1 |
| `quality` | 337 | 全部 `field_quality` 行，含 251 条逐国家 `nation.name` 映射行 | verified 291 / unconfirmed 23 / missing 0 / not_applicable 23 |

四态语义见 [`docs/DATA_DICTIONARY.md`](DATA_DICTIONARY.md)。

## 7. 调用示例（Python，调试用）

```python
import json, subprocess

proc = subprocess.Popen(
    [r"backend\.venv\Scripts\python.exe", "-m", "pitchlens_backend.rpc",
     "--db", "backend/var/pitchlens.db"],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
)
proc.stdin.write(json.dumps({"id": 1, "method": "save.list", "params": {}}) + "\n")
proc.stdin.flush()
print(proc.stdout.readline())
```

生产环境请使用打包后的 `pitchlens-backend.exe`（`--check-bundle` 可自检资源与迁移），
其协议与源码运行完全一致。
