# 国家映射表：说明与单一来源

国家名映射表的**唯一来源**是包内资源文件：

```
backend/pitchlens_backend/resources/nation_name_map.csv
```

`docs/` 目录下**不再保存**映射表副本。历史上曾有一份 `docs/nation_name_map.csv`，
在补齐 Monaco（8162661）与 Zanzibar（13100103）时出现过两份内容不一致的问题
（包内资源被 Excel 锁定时只有 docs 副本被改到，导致打包后的桌面端与测试读取到
不同的 251 行数据）。自 Task 3A 起收敛为单一来源，`docs/nation_name_map.csv` 已删除，
由本文件替代说明；`backend/tests/test_nation_name_map_complete.py::
test_map_has_a_single_home` 会验证 docs 目录下没有 CSV 副本。

## 文件格式

CSV，UTF-8（带或不带 BOM 均可），列：

| 列 | 说明 |
| --- | --- |
| `nation_database_id` | FM 数据库内的国家 ID（`nations.database_id`），用于与存档内的国家记录匹配 |
| `name` | 英文国家/地区名；留空表示该国家条目为历史/停用条目 |
| `note` | 名字来源与置信度说明 |

## 覆盖情况（251 行）

- 共 251 行，覆盖真实存档 `Lan Charles-阿斯顿维拉 (v03).fm` 中出现的全部国家；
- **229 行有名字**：208 行来自 FM Base 2010 UID 列表（`source: FM Base 2010 UID list`），
  19 行由俱乐部/球员证据旁证（`confirmed via club/player evidence`），
  2 行由用户确认（Monaco 8162661、Zanzibar 13100103）；
- **22 行留空**：这些国家在存档中没有任何球员或俱乐部，属于历史/停用条目，
  导入时标为 `not_applicable`，note 为
  `historical/deprecated entry; no players in save; ignored`，
  不参与 `nation.name` 聚合判定。

## 导入时如何使用

`pitchlens_backend/services/nation_name_resolver.py` 优先读取打包资源
（PyInstaller 的 `_MEIPASS/pitchlens_backend/resources/`），开发环境下读取
包内 `resources/`；文件缺失或损坏时降级为空映射（全部国家 `unconfirmed`，不崩溃）。
`pitchlens_backend/services/nation_mapping.py` 依据「是否有名字」与「是否有球员引用」
生成逐国家 `name` 行与 `nation.name` 聚合行：

- 有名字 → `verified`；
- 无名字但有球员 → `unconfirmed`（真实数据缺口，需要补名）；
- 无名字且无球员 → `not_applicable`（历史条目，忽略）；
- 聚合行 → 仅当全部**适用**国家（有球员）都有名字时才 `verified`。
