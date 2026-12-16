# Task 3C 截图索引

由 `apps/desktop/scripts/build-screenshot-index.mjs` 从 `after/` 的 PNG 自动生成（含每张图的 sha256，见 `STATUS.json`）。

> 历史 `before/` 基线因其中一张错误截图包含本机绝对路径，已从公开仓库移除（本地备份保留）；本索引只列 `after/` 当前构建截图。

## 固定条件

| 项 | 固定值 |
| --- | --- |
| 数据源 | `backend/var/real.db`（导入 `9bf0b126-e706-49e9-b4b4-28be7d0eca1c`，42,347 球员）；演示库 `backend/var/demo-desktop.db`（`demo-experimental-import` / `demo-known-import`） |
| viewport | `1440x900` 与 `1920x1080`，CDP 设备指标覆盖、CSS 像素截图，逐张校验尺寸 |
| 生成命令 | `SHOT_PHASE=after pnpm exec playwright test --project=screenshots`；分块用 `SHOT_PAGES=gapmatrix,radar` |
| 冻结规则 | `before/` 已因隐私原因移除；`after/` 每次重跑按页面前缀裁剪 |
| 文件数 | after 44 个状态 × 2 viewport = 88 张 |

## 状态标记

- `fixed`：before 中记录的视觉/交互问题已在 after 修复，成对给出。
- `new`：after 新增的组件级或状态级截图，改造前未单独截取。
- `after`：历史 before 基线已移除，仅保留当前构建截图。
- 备注列写明 3C.1–3C.4 中对应的改动；未标注的为“外观统一，无结构变化”。

## Save Import

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 默认概览 | 1440x900 | — | [import-default-1440x900.png](after/import-default-1440x900.png) | 真实库单一导入的概览、数据质量口径与导入记录。 | after |
| 默认概览 | 1920x1080 | — | [import-default-1920x1080.png](after/import-default-1920x1080.png) | 真实库单一导入的概览、数据质量口径与导入记录。 | after |
| 导入记录面板（组件） | 1440x900 | — | [import-list-panel-1440x900.png](after/import-list-panel-1440x900.png) | 导入记录列表，含当前选中的 ready 导入。 | after |
| 导入记录面板（组件） | 1920x1080 | — | [import-list-panel-1920x1080.png](after/import-list-panel-1920x1080.png) | 导入记录列表，含当前选中的 ready 导入。 | after |
| 导入中 | 1440x900 | — | [import-progress-1440x900.png](after/import-progress-1440x900.png) | 真实存档导入进行中的进度条、阶段流水线与空状态。 | after |
| 导入中 | 1920x1080 | — | [import-progress-1920x1080.png](after/import-progress-1920x1080.png) | 真实存档导入进行中的进度条、阶段流水线与空状态。 | after |
| 进度条（组件） | 1440x900 | — | [import-progress-panel-1440x900.png](after/import-progress-panel-1440x900.png) | 进度百分比与 9 个阶段节点的流水线。 | after |
| 进度条（组件） | 1920x1080 | — | [import-progress-panel-1920x1080.png](after/import-progress-panel-1920x1080.png) | 进度百分比与 9 个阶段节点的流水线。 | after |
| 质量概览面板（组件） | 1440x900 | — | [import-quality-panel-1440x900.png](after/import-quality-panel-1440x900.png) | 字段注册口径：4 张计数卡 + nation.name 聚合说明。 | after |
| 质量概览面板（组件） | 1920x1080 | — | [import-quality-panel-1920x1080.png](after/import-quality-panel-1920x1080.png) | 字段注册口径：4 张计数卡 + nation.name 聚合说明。 | after |
| 导入完成 | 1440x900 | — | [import-result-1440x900.png](after/import-result-1440x900.png) | 真实存档导入完成后的概览与记录列表。 | after |
| 导入完成 | 1920x1080 | — | [import-result-1920x1080.png](after/import-result-1920x1080.png) | 真实存档导入完成后的概览与记录列表。 | after |

## Player Database

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 默认列表 | 1440x900 | — | [database-default-1440x900.png](after/database-default-1440x900.png) | 42,347 名球员的虚拟化列表，默认按 CA 降序。 | after |
| 默认列表 | 1920x1080 | — | [database-default-1920x1080.png](after/database-default-1920x1080.png) | 42,347 名球员的虚拟化列表，默认按 CA 降序。 | after |
| 空结果 | 1440x900 | — | [database-empty-1440x900.png](after/database-empty-1440x900.png) | 关键词无命中时的空状态，文案带上实际查询词。 | after · 3C.3：空态文案按实际查询词生成，此前仍是“这个导入还没有球员”。 |
| 空结果 | 1920x1080 | — | [database-empty-1920x1080.png](after/database-empty-1920x1080.png) | 关键词无命中时的空状态，文案带上实际查询词。 | after · 3C.3：空态文案按实际查询词生成，此前仍是“这个导入还没有球员”。 |
| 关键词筛选后 | 1440x900 | — | [database-filtered-1440x900.png](after/database-filtered-1440x900.png) | 关键词 Haaland 应用筛选后的结果与分页文案。 | after |
| 关键词筛选后 | 1920x1080 | — | [database-filtered-1920x1080.png](after/database-filtered-1920x1080.png) | 关键词 Haaland 应用筛选后的结果与分页文案。 | after |
| 筛选面板（组件） | 1440x900 | — | [database-filters-1440x900.png](after/database-filters-1440x900.png) | 关键词/俱乐部/国籍/年龄/CA/PA/位置筛选器。 | after |
| 筛选面板（组件） | 1920x1080 | — | [database-filters-1920x1080.png](after/database-filters-1920x1080.png) | 关键词/俱乐部/国籍/年龄/CA/PA/位置筛选器。 | after |
| 加载骨架 | 1440x900 | — | [database-loading-1440x900.png](after/database-loading-1440x900.png) | 限速后暂停在骨架帧，记录统一加载组件。 | after · 3C.3：统一为 PageLoading 组件，此前各页面重复实现骨架。 |
| 加载骨架 | 1920x1080 | — | [database-loading-1920x1080.png](after/database-loading-1920x1080.png) | 限速后暂停在骨架帧，记录统一加载组件。 | after · 3C.3：统一为 PageLoading 组件，此前各页面重复实现骨架。 |
| 分页 | 1440x900 | — | [database-paginated-1440x900.png](after/database-paginated-1440x900.png) | 翻到第 2 页后的分页控件与列表。 | after |
| 分页 | 1920x1080 | — | [database-paginated-1920x1080.png](after/database-paginated-1920x1080.png) | 翻到第 2 页后的分页控件与列表。 | after |
| 球员表（组件） | 1440x900 | — | [database-table-1440x900.png](after/database-table-1440x900.png) | 表头、排序、列设置与虚拟化行。 | after |
| 球员表（组件） | 1920x1080 | — | [database-table-1920x1080.png](after/database-table-1920x1080.png) | 表头、排序、列设置与虚拟化行。 | after |

## Player Profile

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 精神属性（组件） | 1440x900 | — | [profile-attributes-mental-1440x900.png](after/profile-attributes-mental-1440x900.png) | 精神属性表：数值、分档条与字段状态徽章。 | after |
| 精神属性（组件） | 1920x1080 | — | [profile-attributes-mental-1920x1080.png](after/profile-attributes-mental-1920x1080.png) | 精神属性表：数值、分档条与字段状态徽章。 | after |
| 缺失属性（组件） | 1440x900 | — | [profile-attributes-missing-1440x900.png](after/profile-attributes-missing-1440x900.png) | 缺失属性在表格中的占位与状态标记。 | after |
| 缺失属性（组件） | 1920x1080 | — | [profile-attributes-missing-1920x1080.png](after/profile-attributes-missing-1920x1080.png) | 缺失属性在表格中的占位与状态标记。 | after |
| 技术属性（组件） | 1440x900 | — | [profile-attributes-technical-1440x900.png](after/profile-attributes-technical-1440x900.png) | 技术属性表：数值、分档条与字段状态徽章。 | after |
| 技术属性（组件） | 1920x1080 | — | [profile-attributes-technical-1920x1080.png](after/profile-attributes-technical-1920x1080.png) | 技术属性表：数值、分档条与字段状态徽章。 | after |
| missing 属性 | 1440x900 | — | [profile-missing-1440x900.png](after/profile-missing-1440x900.png) | 演示球员 Demo Prospect：finishing 缺失显示占位符而非 0。 | after |
| missing 属性 | 1920x1080 | — | [profile-missing-1920x1080.png](after/profile-missing-1920x1080.png) | 演示球员 Demo Prospect：finishing 缺失显示占位符而非 0。 | after |
| unconfirmed CA/PA | 1440x900 | — | [profile-unconfirmed-1440x900.png](after/profile-unconfirmed-1440x900.png) | 实验性演示导入球员：CA/PA 为 unconfirmed 徽章。 | after |
| unconfirmed CA/PA | 1920x1080 | — | [profile-unconfirmed-1920x1080.png](after/profile-unconfirmed-1920x1080.png) | 实验性演示导入球员：CA/PA 为 unconfirmed 徽章。 | after |
| verified 球员 | 1440x900 | — | [profile-verified-1440x900.png](after/profile-verified-1440x900.png) | 真实库球员详情：CA/PA verified、52 属性按组展示。 | after |
| verified 球员 | 1920x1080 | — | [profile-verified-1920x1080.png](after/profile-verified-1920x1080.png) | 真实库球员详情：CA/PA verified、52 属性按组展示。 | after |

## Comparison

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 已选卡片（6 人，组件） | 1440x900 | — | [comparison-cards-six-1440x900.png](after/comparison-cards-six-1440x900.png) | 6 人时卡片自适应换行，姓名与徽章保持可读。 | after · 3C.4：修复截断与竖排换行。 |
| 已选卡片（6 人，组件） | 1920x1080 | — | [comparison-cards-six-1920x1080.png](after/comparison-cards-six-1920x1080.png) | 6 人时卡片自适应换行，姓名与徽章保持可读。 | after · 3C.4：修复截断与竖排换行。 |
| 已选卡片（2 人，组件） | 1440x900 | — | [comparison-cards-two-1440x900.png](after/comparison-cards-two-1440x900.png) | 姓名两行不截断、CA/PA 横排、状态徽章不换行。 | after · 3C.4：卡片改为自适应网格，姓名两行、CA/PA 横排。 |
| 已选卡片（2 人，组件） | 1920x1080 | — | [comparison-cards-two-1920x1080.png](after/comparison-cards-two-1920x1080.png) | 姓名两行不截断、CA/PA 横排、状态徽章不换行。 | after · 3C.4：卡片改为自适应网格，姓名两行、CA/PA 横排。 |
| 未选择球员 | 1440x900 | — | [comparison-empty-1440x900.png](after/comparison-empty-1440x900.png) | 比较页空状态：少于 2 人时的明确提示。 | after |
| 未选择球员 | 1920x1080 | — | [comparison-empty-1920x1080.png](after/comparison-empty-1920x1080.png) | 比较页空状态：少于 2 人时的明确提示。 | after |
| 含缺失值（演示库） | 1440x900 | — | [comparison-missing-1440x900.png](after/comparison-missing-1440x900.png) | Demo Prospect 参与比较：缺失属性显示占位并跳过异常维度。 | after |
| 含缺失值（演示库） | 1920x1080 | — | [comparison-missing-1920x1080.png](after/comparison-missing-1920x1080.png) | Demo Prospect 参与比较：缺失属性显示占位并跳过异常维度。 | after |
| 方案工具条（组件） | 1440x900 | — | [comparison-preset-bar-1440x900.png](after/comparison-preset-bar-1440x900.png) | 保存/刷新/加载/删除比较方案的工具条。 | after |
| 方案工具条（组件） | 1920x1080 | — | [comparison-preset-bar-1920x1080.png](after/comparison-preset-bar-1920x1080.png) | 保存/刷新/加载/删除比较方案的工具条。 | after |
| 方案已保存 | 1440x900 | — | [comparison-preset-saved-1440x900.png](after/comparison-preset-saved-1440x900.png) | 保存比较方案后的方案列表状态。 | after |
| 方案已保存 | 1920x1080 | — | [comparison-preset-saved-1920x1080.png](after/comparison-preset-saved-1920x1080.png) | 保存比较方案后的方案列表状态。 | after |
| 6 人比较 | 1440x900 | — | [comparison-six-1440x900.png](after/comparison-six-1440x900.png) | 6 名球员满额比较，含已选卡片与图表。 | after · 3C.4：卡片姓名与徽章不再截断/竖排。 |
| 6 人比较 | 1920x1080 | — | [comparison-six-1920x1080.png](after/comparison-six-1920x1080.png) | 6 名球员满额比较，含已选卡片与图表。 | after · 3C.4：卡片姓名与徽章不再截断/竖排。 |
| 2 人比较 | 1440x900 | — | [comparison-two-1440x900.png](after/comparison-two-1440x900.png) | Haaland + Bellingham 的卡片、属性差距矩阵、雷达与位置/角色评分。 | after |
| 2 人比较 | 1920x1080 | — | [comparison-two-1920x1080.png](after/comparison-two-1920x1080.png) | Haaland + Bellingham 的卡片、属性差距矩阵、雷达与位置/角色评分。 | after |
| 含 unconfirmed（演示库） | 1440x900 | — | [comparison-unconfirmed-1440x900.png](after/comparison-unconfirmed-1440x900.png) | 实验性导入球员比较：CA/PA 未确认提示与矩阵徽章。 | after |
| 含 unconfirmed（演示库） | 1920x1080 | — | [comparison-unconfirmed-1920x1080.png](after/comparison-unconfirmed-1920x1080.png) | 实验性导入球员比较：CA/PA 未确认提示与矩阵徽章。 | after |

## Comparison · 属性差距矩阵与位置评分

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 2 人比较 · 暗色 | 1440x900 | — | [comparison-gapmatrix-dark-1440x900.png](after/comparison-gapmatrix-dark-1440x900.png) | Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。 | after · 3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。 |
| 2 人比较 · 暗色 | 1920x1080 | — | [comparison-gapmatrix-dark-1920x1080.png](after/comparison-gapmatrix-dark-1920x1080.png) | Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。 | after · 3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。 |
| 2 人比较 · 亮色 | 1440x900 | — | [comparison-gapmatrix-light-1440x900.png](after/comparison-gapmatrix-light-1440x900.png) | Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。 | after · 3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。 |
| 2 人比较 · 亮色 | 1920x1080 | — | [comparison-gapmatrix-light-1920x1080.png](after/comparison-gapmatrix-light-1920x1080.png) | Haaland + Bellingham：属性差距矩阵与位置评分面板，旧色块热力图已从比较页移除。 | after · 3B：区间条/哑铃矩阵替代色块热力图，默认展开五个分组。 |
| missing 不在轴 0 位 · 暗色 | 1440x900 | — | [gapmatrix-missing-dark-1440x900.png](after/gapmatrix-missing-dark-1440x900.png) | Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。 | after · 3B：缺失与 N/A 独立处理。 |
| missing 不在轴 0 位 · 暗色 | 1920x1080 | — | [gapmatrix-missing-dark-1920x1080.png](after/gapmatrix-missing-dark-1920x1080.png) | Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。 | after · 3B：缺失与 N/A 独立处理。 |
| missing 不在轴 0 位 · 亮色 | 1440x900 | — | [gapmatrix-missing-light-1440x900.png](after/gapmatrix-missing-light-1440x900.png) | Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。 | after · 3B：缺失与 N/A 独立处理。 |
| missing 不在轴 0 位 · 亮色 | 1920x1080 | — | [gapmatrix-missing-light-1920x1080.png](after/gapmatrix-missing-light-1920x1080.png) | Demo Prospect 的 finishing 缺失：该球员不绘制标记，也不参与 min/max/mean；值列显示“— / 缺失”。 | after · 3B：缺失与 N/A 独立处理。 |
| 属性差距矩阵 · 2 人 · 暗色 | 1440x900 | — | [gapmatrix-two-dark-1440x900.png](after/gapmatrix-two-dark-1440x900.png) | 原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。 | after · 3B：后端返回分组、区间与统计；暗色示例。 |
| 属性差距矩阵 · 2 人 · 暗色 | 1920x1080 | — | [gapmatrix-two-dark-1920x1080.png](after/gapmatrix-two-dark-1920x1080.png) | 原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。 | after · 3B：后端返回分组、区间与统计；暗色示例。 |
| 属性差距矩阵 · 2 人 · 亮色 | 1440x900 | — | [gapmatrix-two-light-1440x900.png](after/gapmatrix-two-light-1440x900.png) | 原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。 | after · 3B：后端返回分组、区间与统计；亮色示例。 |
| 属性差距矩阵 · 2 人 · 亮色 | 1920x1080 | — | [gapmatrix-two-light-1920x1080.png](after/gapmatrix-two-light-1920x1080.png) | 原始属性 0–20 数值轴、球员形状+色+文字、行内最小/最大/均值/差距与键盘检查器。 | after · 3B：后端返回分组、区间与统计；亮色示例。 |
| unconfirmed 非颜色标记 · 暗色 | 1440x900 | — | [gapmatrix-unconfirmed-dark-1440x900.png](after/gapmatrix-unconfirmed-dark-1440x900.png) | 实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。 | after · 3B：不依赖颜色区分验证状态。 |
| unconfirmed 非颜色标记 · 暗色 | 1920x1080 | — | [gapmatrix-unconfirmed-dark-1920x1080.png](after/gapmatrix-unconfirmed-dark-1920x1080.png) | 实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。 | after · 3B：不依赖颜色区分验证状态。 |
| unconfirmed 非颜色标记 · 亮色 | 1440x900 | — | [gapmatrix-unconfirmed-light-1440x900.png](after/gapmatrix-unconfirmed-light-1440x900.png) | 实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。 | after · 3B：不依赖颜色区分验证状态。 |
| unconfirmed 非颜色标记 · 亮色 | 1920x1080 | — | [gapmatrix-unconfirmed-light-1920x1080.png](after/gapmatrix-unconfirmed-light-1920x1080.png) | 实验性导入球员的未确认属性使用虚线空心标记，并在图形与文字值旁标注“未确认”。 | after · 3B：不依赖颜色区分验证状态。 |
| 位置评分面板 · 暗色 | 1440x900 | — | [position-scores-dark-1440x900.png](after/position-scores-dark-1440x900.png) | 15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。 | after · 3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。 |
| 位置评分面板 · 暗色 | 1920x1080 | — | [position-scores-dark-1920x1080.png](after/position-scores-dark-1920x1080.png) | 15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。 | after · 3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。 |
| 位置评分面板 · 亮色 | 1440x900 | — | [position-scores-light-1440x900.png](after/position-scores-light-1440x900.png) | 15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。 | after · 3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。 |
| 位置评分面板 · 亮色 | 1920x1080 | — | [position-scores-light-1920x1080.png](after/position-scores-light-1920x1080.png) | 15 个位置的自建属性权重评分，显示已验证/未确认/无法计算计数与来源口径。 | after · 3A：位置评分与角色评分语义分开，权重为 PitchLens 自建规则而非官方评分。 |

## Comparison · 雷达图

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 6 人雷达图（组件） | 1440x900 | — | [radar-six-1440x900.png](after/radar-six-1440x900.png) | 6 条系列叠加的雷达图。 | after |
| 6 人雷达图（组件） | 1920x1080 | — | [radar-six-1920x1080.png](after/radar-six-1920x1080.png) | 6 条系列叠加的雷达图。 | after |
| 2 人雷达图（组件） | 1440x900 | — | [radar-two-1440x900.png](after/radar-two-1440x900.png) | 12 个维度、每名球员一条系列。 | after |
| 2 人雷达图（组件） | 1920x1080 | — | [radar-two-1920x1080.png](after/radar-two-1920x1080.png) | 12 个维度、每名球员一条系列。 | after |
| 雷达面板 | 1440x900 | — | [radar-two-panel-1440x900.png](after/radar-two-panel-1440x900.png) | 维度说明、跳过维度提示与图例。 | after |
| 雷达面板 | 1920x1080 | — | [radar-two-panel-1920x1080.png](after/radar-two-panel-1920x1080.png) | 维度说明、跳过维度提示与图例。 | after |

## 通用状态

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 空库：导入空态 | 1440x900 | — | [state-empty-import-1440x900.png](after/state-empty-import-1440x900.png) | 全新数据库首屏：空状态卡与“导入第一个存档”。 | after · 3C.3：空态统一为 EmptyState 组件。 |
| 空库：导入空态 | 1920x1080 | — | [state-empty-import-1920x1080.png](after/state-empty-import-1920x1080.png) | 全新数据库首屏：空状态卡与“导入第一个存档”。 | after · 3C.3：空态统一为 EmptyState 组件。 |
| 侧车启动失败 | 1440x900 | — | [state-error-1440x900.png](after/state-error-1440x900.png) | 数据库文件损坏时后端退出：只显示可读摘要与重试。 | after · 3C.3：不再向用户展示 Python 堆栈与绝对路径，堆栈仅写日志/stderr。 |
| 侧车启动失败 | 1920x1080 | — | [state-error-1920x1080.png](after/state-error-1920x1080.png) | 数据库文件损坏时后端退出：只显示可读摘要与重试。 | after · 3C.3：不再向用户展示 Python 堆栈与绝对路径，堆栈仅写日志/stderr。 |
| 错误面板（组件） | 1440x900 | — | [state-error-panel-1440x900.png](after/state-error-panel-1440x900.png) | 错误摘要 + 日志提示 + 重试按钮。 | after · 3C.3：新增 testid 与“详细堆栈不会展示给用户”说明。 |
| 错误面板（组件） | 1920x1080 | — | [state-error-panel-1920x1080.png](after/state-error-panel-1920x1080.png) | 错误摘要 + 日志提示 + 重试按钮。 | after · 3C.3：新增 testid 与“详细堆栈不会展示给用户”说明。 |

## 已知限制

- 空库时侧边栏的“球员库/球员比较”入口为禁用状态，因此这两页没有“无导入”的空态截图；其空态分别由关键词无命中（`database-empty`）与未选择球员（`comparison-empty`）覆盖。
- 未确认属性只在演示库的 800001（`Aaron Anchor`）上构造（`finishing` / `passing`），用于验证哑铃矩阵的虚线空心标记与图例/检查器文字。
- 旧色块热力图的组件与截图已移除；本索引只列出当前属性差距矩阵、位置评分与其余界面截图。

