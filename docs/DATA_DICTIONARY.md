# PitchLens 数据字典（关键字段）

本文件记录需要特别解释来源与语义的字段；完整字段映射见 `docs/field_mapping.md`，数据契约见
`docs/data_quality_report.json`。字段级质量状态统一使用 `verified / unconfirmed / missing / not_applicable`
四值。

## nations.name

| 项目 | 说明 |
| --- | --- |
| 表 / 字段 | `nations.name` |
| 类型 | `TEXT NULL` |
| 来源 | **外部映射，非存档解析**。fmsave 不读取游戏安装目录中的国家名，存档本身也不存储名称；本项目以 `nations.database_id` 为键，从外部 CSV（`docs/nation_name_map.csv`）解析名称。 |
| 语言 | 英文原名（如 `England`、`Spain`、`Cuba`）。不写中文翻译，避免不同供应商译名不一致。 |
| 质量标记 | 映射命中：`field_quality.status = verified`，`note = "source: external_map"`；未命中：`unconfirmed`，`note = "source: external_map, missing in map"`；未提供映射时保持 Task 2A 的 `missing`。 |
| 回退展示 | 名称为空时，API 返回的 `nation.label` 回退为 `#<nation_id>`（如 `#238`），并保留 `nation.name = null`；不返回空字符串，也不报错。 |
| 未来本地化 | 若需要中文/其他语言，新增 `display_name` 列（或独立本地化表），`name` 列继续保留英文原名与来源语义，不改变导入 provenance。 |
| 分发限制 | 映射表仅本地使用，不随产品分发；来源、交叉验证与许可证声明见 `docs/DEVIATIONS.md` §10。 |
