# PitchLens RPC 契约（Task 2B）

本文件是实现层契约，对应 `backend/pitchlens_backend/rpc/`。与 `PL-DEC-011`、`PL-DEC-019` 配套阅读。

## 1. 传输与分帧

- 传输：stdio。stdout **只**输出协议消息，一行一个 JSON 对象（NDJSON，UTF-8）。
- 日志：全部写入 stderr（`logging` + 任何意外 `print` 都被重定向到 stderr）。
- 请求与响应可乱序：服务器使用线程池并发执行，响应通过写锁串行写出。
- 服务器启动时自动执行 Alembic 迁移（`upgrade head`），数据库不存在时创建。

启动方式：

```bash
# 独立进程（Task 4 由 Electron main 拉起）
python -m pitchlens_backend.rpc --db pitchlens.db [--export-dir DIR] [--workers 4]

# 或通过 CLI
pitchlens --db pitchlens.db rpc-serve
```

## 2. 消息格式

请求：

```json
{"id": "req-1", "method": "player.search", "params": {"page": 1, "page_size": 50}}
```

成功响应：

```json
{"id": "req-1", "success": true, "data": {...}}
```

失败响应：

```json
{"id": "req-1", "success": false, "error": {"code": "invalid_params", "message": "..."}}
```

进度通知（服务器主动发送，无 `id`）：

```json
{"method": "progress", "params": {"request_id": "req-1", "stage": "players", "percent": 42}}
```

取消（客户端发送，服务器不回复）：

```json
{"method": "cancel", "params": {"request_id": "req-1"}}
```

取消后，被取消的请求最终以 `{"success": false, "error": {"code": "cancelled", ...}}` 结束。

> 本契约的报文没有 `jsonrpc` 字段：Task 2B 指令明确给出了上述精确形状，因此以指令为准（见 `PL-DEC-019`）。`id` 允许字符串或整数。

## 3. 错误码

| code | 触发 |
| --- | --- |
| `invalid_request` | 行不是 JSON、不是对象、缺少 `id`/`method` |
| `invalid_params` | 参数不符合 schema（pydantic 校验失败） |
| `method_not_found` | 未知方法 |
| `not_found` | 存档 / 球员 / 收藏夹 / 预设不存在 |
| `conflict` | 重复成员、重名收藏夹、导出文件已存在且未允许覆盖 |
| `cancelled` | 请求被 `cancel` 中断 |
| `unsupported_version` | 存档版本不被支持 |
| `import_failed` | 导入失败（解码 / 版本检测错误） |
| `export_failed` | 导出磁盘错误（`OSError`） |
| `database_error` | SQLAlchemy 错误 |
| `internal_error` | 未分类异常（同时写 stderr 堆栈） |

## 4. 方法清单

| 方法 | params（要点） | data（要点） |
| --- | --- | --- |
| `save.import` | `path`，可选 `nation_map`（CSV 路径） | `SaveImport` 摘要；执行期间发送 `progress`；未传 `nation_map` 时加载包内 `resources/nation_name_map.csv` |
| `save.list` | `limit`（默认 50） | `{imports: [...], count}` |
| `save.summary` | 可选 `import_id`（默认最近 ready） | 数据集统计：counts、quality、age/ability 聚合、nations named/unnamed、timings |
| `player.search` | 分页 + 筛选，见 §5 | `{import_id,total,page,page_size,page_count,items,elapsed_ms,warnings}` |
| `player.get` | `player_uid`，可选 `import_id` | 字段级三态视图（§6），52 项属性 + CA/PA + 合同 + 位置 |
| `player.compare` | `player_uids`（2–6）、可选 `weights` 或 `role_profile` | 标准化指标、缺失/未验证字段、加权得分、能力对照、`elapsed_ms` |
| `shortlist.create` | `name`、`description` | 收藏夹视图 |
| `shortlist.list` | 可选 `include_members` | `{shortlists, count}` |
| `shortlist.get` | `shortlist_id`、可选 `include_members` | 收藏夹视图（含成员名） |
| `shortlist.add_member` | `shortlist_id`、`player_uid`、可选 `note` | 成员行 |
| `shortlist.remove_member` | `shortlist_id`、`player_uid` | `{shortlist_id, player_uid, removed}` |
| `shortlist.delete` | `shortlist_id` | `{shortlist_id, deleted}` |
| `comparison_preset.save` | `name`、`player_uids`、`weights`、可选 `preset_id` | 预设视图 |
| `comparison_preset.list` | — | `{presets, count}` |
| `comparison_preset.delete` | `preset_id` | `{preset_id, deleted}` |
| `export.players_csv` | 筛选条件或 `player_uids`，可选 `destination`、`overwrite` | `{path,file_name,format,row_count,size_bytes,columns,...}` |
| `export.players_xlsx` | 同上 | 同上（`format: xlsx`） |
| `role.list` | — | `{profiles}`（内置角色画像与权重） |
| `role.score` | `player_uids`、`role_code`，可选 `weights` | 每位球员 0–20/0–100 评分、覆盖率、贡献明细 |

### 4.1 质量计数口径

`save.summary` 同时返回两个**不可相加**的口径：

- `quality_field_registry`：`field_quality.entity_uid = '*'` 的字段注册行，固定
  **86** 行（球员 70 + 俱乐部 13 + 国家队聚合 3）。这是 Save Import 页面默认展示的
  “字段级三态”数字；真实存档加载映射后为 62 verified / 23 unconfirmed / 0 missing /
  1 not_applicable。
- `quality`：全部 `field_quality` 行，包含 251 条 `nation.name` 逐国家映射行，共
  **337** 行。真实存档为 291 verified / 23 unconfirmed / 0 missing / 23 not_applicable。
  它回答“有多少条证据”，不是“有多少个注册字段”。

`save.import` 未显式传 `nation_map` 时默认加载包内资源；资源缺失/损坏时国家名降级为
`unconfirmed`，不中断导入。

## 5. `player.search` 参数

- 分页：`page`（≥1）、`page_size`（1–200，默认 50）。服务端分页，只返回表格所需字段，不返回 52 项属性。
- 筛选：
  - `query`：姓名、俱乐部名、`player_uid` 子串（LIKE 转义 `%_\`）；
  - `age_min` / `age_max`，`ca_min` / `ca_max`，`pa_min` / `pa_max`（闭区间，低值>高值报 `invalid_params`）；
  - `positions`（如 `["DC","STC"]`，匹配主位置或 natural/accomplished）、`position_groups`（`goalkeeper/defender/midfielder/attacker/unknown`）；
  - `nation_ids`、`nation_name`（国家名子串）、`club_ids`、`club_name`；
  - 排序：`sort_by` ∈ name/age/ca/pa/club_name/primary_position/player_uid，`sort_dir` asc/desc（NULL 永远排最后，次级键 `player_uid`）。
- 国籍展示：`nation` 为 `{nation_id,name,label,status}`。`label` 依次回退：`name` → `#<nation_id>` → `"Unknown"`，**绝不返回空字符串**；若映射表缺该国家名，`status=missing` / `note` 给出原因。

## 6. 字段级三态（`player.get`）

- 返回 `attributes/ability/positions` 中每个字段为 `{value, status, note}`，`status ∈ {verified, unconfirmed, missing, not_applicable}`。
- `attributes_json` 在库内按 5 个属性组分组存储；`player.get` / `player.compare` 在读取时统一扁平化为 52 个裸属性名（扁平输入也兼容），响应中不出现分组嵌套。
- 52 项属性按字段级证据返回：Task 2A 在导入时写入的 `attributes.*` 聚合证据为 `verified`，因此属性为 `verified`。
- CA/PA 为字段级状态：默认 `unconfirmed`；在 `game=FM27` 且 `build=27.1.1+2511875` 上，经 17/20 人工对拍并由用户批准升级为 `verified`（PL-DEC-025）。其他 build 不继承；**不因 snapshot 整体未 verified 而把属性降级**（快照级状态只在 `data_quality.snapshot_status` 中体现）。
- 空值 → `missing`；`ability.potential_range_code` 这类不适用字段 → `not_applicable`；合同为空 → `contract=null` 且 `contract_status=not_applicable`。
- `nation.name` 的证据来自外部映射（`source: external_map`），见 `PL-DEC-022`。

## 7. 进度与取消

- 长任务（`save.import`、`export.*`）在 worker 线程内通过回调发送 `progress`，`stage` 单调推进：`hashing → checking → copying → detecting → nations → clubs → players → quality → finalizing → done`；`percent` 单调不减（0–100）。
- 取消检查在阶段边界、导入分块与导出每 2000 行执行；取消的导入会把 `save_imports` 行标记为 `failed`（保留来源信息），取消的导出会清理半成品文件。

## 8. 写入边界

- 所有写库操作经过 Repository：`SaveRepository` / `PlayerRepository`（只读查询）/ `ShortlistRepository` / `ComparisonPresetRepository`；handler 不直接持有 SQL。
- 比较逻辑在 `engines/comparison.py`，角色评分在 `engines/role_scoring.py`；handler 只做参数装配与响应校验。
- 导出序列化在 `services/exporters.py`；最终用户路径选择仍由 Electron main 在 Task 4 负责（`PL-DEC-018` / `PL-DEC-024`）。

## 9. 性能验收

真实 42,347 球员数据集上的结果见 `docs/benchmark.md` §15：`player.search` 单页 p95 ≤300 ms，`player.compare` 2–6 人 ≤1 s。
