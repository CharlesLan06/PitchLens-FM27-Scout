# PitchLens 数据字典（关键字段）

本文件记录需要特别解释来源与语义的字段；完整字段映射见 `docs/field_mapping.md`，数据契约见
`docs/data_quality_report.json`。字段级质量状态统一使用 `verified / unconfirmed / missing / not_applicable`
四值。

## nations.name

| 项目 | 说明 |
| --- | --- |
| 表 / 字段 | `nations.name` |
| 类型 | `TEXT NULL` |
| 来源 | **外部映射，非存档解析**。fmsave 不读取游戏安装目录中的国家名，存档本身也不存储名称；本项目以 `nations.database_id` 为键，从外部 CSV（`backend/pitchlens_backend/resources/nation_name_map.csv`，单一来源，说明见 `docs/nation_name_map.md`）解析名称。 |
| 语言 | 英文原名（如 `England`、`Spain`、`Cuba`）。不写中文翻译，避免不同供应商译名不一致。 |
| 质量标记 | 映射命中：`field_quality.status = verified`，`note = "source: external_map"`。未命中时按“是否有球员引用”区分：有球员 → `unconfirmed`，`note = "source: external_map, missing in map"`（真实数据缺口）；无球员的历史/停用条目 → `not_applicable`，`note = "historical/deprecated entry; no players in save; ignored"`。未提供映射时保持 Task 2A 的 `missing`。 |
| 聚合行 | `field_quality` 中另有 `entity_type='nation'`、`entity_uid='*'`、`field_name='name'` 的聚合行，供 `save.summary` 与 UI 概览使用。**语义：只看“适用国家”（存档中有球员引用的国家）是否全部有名字。** 全部有名字 → `verified`，note `source: external_map; 229/229 active nations named; 22 historical entries N/A`；任一适用国家缺名 → `unconfirmed`（note 写 resolved/applicable 计数）。历史条目（`not_applicable`）不参与分母。真实存档当前为 229/229 适用国家有名字，聚合行 `verified`。 |
| 回退展示 | 名称为空时，API 返回的 `nation.label` 回退为 `#<nation_id>`（如 `#238`），并保留 `nation.name = null`；不返回空字符串，也不报错。 |
| 未来本地化 | 若需要中文/其他语言，新增 `display_name` 列（或独立本地化表），`name` 列继续保留英文原名与来源语义，不改变导入 provenance。 |
| 分发限制 | 映射表随 backend 包分发（`backend/pitchlens_backend/resources/nation_name_map.csv` 为唯一来源）；发布前需复核来源条款。来源、交叉验证与许可证声明见 `docs/DEVIATIONS.md` §10。 |
