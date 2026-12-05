# Task 3C 截图索引

由 `apps/desktop/scripts/build-screenshot-index.mjs` 从 `before/` 与 `after/` 的 PNG 自动生成（含每张图的 sha256，见 `STATUS.json`）。

## 固定条件

| 项 | 固定值 |
| --- | --- |
| 数据源 | `backend/var/real.db`（导入 `9bf0b126-e706-49e9-b4b4-28be7d0eca1c`，42,347 球员）；演示库 `backend/var/demo-desktop.db`（`demo-experimental-import` / `demo-known-import`） |
| viewport | `1440x900` 与 `1920x1080`，CDP 设备指标覆盖、CSS 像素截图，逐张校验尺寸 |
| 生成命令 | `SHOT_PHASE=after pnpm exec playwright test --project=screenshots`；分块用 `SHOT_PAGES=heatmap,radar` |
| 冻结规则 | `before/` 为改造前基线，`before/.frozen` 存在时禁止重拍；after 每次重跑按页面前缀裁剪 |
| 文件数 | before 22 个状态 × 2 viewport = 44 张；after 43 个状态 × 2 viewport = 86 张 |

## 状态标记

- `fixed`：before 中记录的视觉/交互问题已在 after 修复，成对给出。
- `new`：after 新增的组件级或状态级截图，改造前未单独截取。
- 备注列写明 3C.1–3C.4 中对应的改动；未标注的为“外观统一，无结构变化”。

## Save Import

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 默认概览 | 1440x900 | [import-default-1440x900.png](before/import-default-1440x900.png) | [import-default-1440x900.png](after/import-default-1440x900.png) | 真实库单一导入的概览、数据质量口径与导入记录。 | fixed |
| 默认概览 | 1920x1080 | [import-default-1920x1080.png](before/import-default-1920x1080.png) | [import-default-1920x1080.png](after/import-default-1920x1080.png) | 真实库单一导入的概览、数据质量口径与导入记录。 | fixed |
| 导入记录面板（组件） | 1440x900 | — | [import-list-panel-1440x900.png](after/import-list-panel-1440x900.png) | 导入记录列表，含当前选中的 ready 导入。 | new |
| 导入记录面板（组件） | 1920x1080 | — | [import-list-panel-1920x1080.png](after/import-list-panel-1920x1080.png) | 导入记录列表，含当前选中的 ready 导入。 | new |
| 导入中 | 1440x900 | — | [import-progress-1440x900.png](after/import-progress-1440x900.png) | 真实存档导入进行中的进度条、阶段流水线与空状态。 | new |
| 导入中 | 1920x1080 | — | [import-progress-1920x1080.png](after/import-progress-1920x1080.png) | 真实存档导入进行中的进度条、阶段流水线与空状态。 | new |
| 进度条（组件） | 1440x900 | — | [import-progress-panel-1440x900.png](after/import-progress-panel-1440x900.png) | 进度百分比与 9 个阶段节点的流水线。 | new |
| 进度条（组件） | 1920x1080 | — | [import-progress-panel-1920x1080.png](after/import-progress-panel-1920x1080.png) | 进度百分比与 9 个阶段节点的流水线。 | new |
| 质量概览面板（组件） | 1440x900 | — | [import-quality-panel-1440x900.png](after/import-quality-panel-1440x900.png) | 字段注册口径：4 张计数卡 + nation.name 聚合说明。 | new |
| 质量概览面板（组件） | 1920x1080 | — | [import-quality-panel-1920x1080.png](after/import-quality-panel-1920x1080.png) | 字段注册口径：4 张计数卡 + nation.name 聚合说明。 | new |
| 导入完成 | 1440x900 | [import-result-1440x900.png](before/import-result-1440x900.png) | [import-result-1440x900.png](after/import-result-1440x900.png) | 真实存档导入完成后的概览与记录列表。 | fixed |
| 导入完成 | 1920x1080 | [import-result-1920x1080.png](before/import-result-1920x1080.png) | [import-result-1920x1080.png](after/import-result-1920x1080.png) | 真实存档导入完成后的概览与记录列表。 | fixed |

## Player Database

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 默认列表 | 1440x900 | [database-default-1440x900.png](before/database-default-1440x900.png) | [database-default-1440x900.png](after/database-default-1440x900.png) | 42,347 名球员的虚拟化列表，默认按 CA 降序。 | fixed |
| 默认列表 | 1920x1080 | [database-default-1920x1080.png](before/database-default-1920x1080.png) | [database-default-1920x1080.png](after/database-default-1920x1080.png) | 42,347 名球员的虚拟化列表，默认按 CA 降序。 | fixed |
| 空结果 | 1440x900 | [database-empty-1440x900.png](before/database-empty-1440x900.png) | [database-empty-1440x900.png](after/database-empty-1440x900.png) | 关键词无命中时的空状态，文案带上实际查询词。 | fixed · 3C.3：空态文案按实际查询词生成，此前仍是“这个导入还没有球员”。 |
| 空结果 | 1920x1080 | [database-empty-1920x1080.png](before/database-empty-1920x1080.png) | [database-empty-1920x1080.png](after/database-empty-1920x1080.png) | 关键词无命中时的空状态，文案带上实际查询词。 | fixed · 3C.3：空态文案按实际查询词生成，此前仍是“这个导入还没有球员”。 |
| 关键词筛选后 | 1440x900 | [database-filtered-1440x900.png](before/database-filtered-1440x900.png) | [database-filtered-1440x900.png](after/database-filtered-1440x900.png) | 关键词 Haaland 应用筛选后的结果与分页文案。 | fixed |
| 关键词筛选后 | 1920x1080 | [database-filtered-1920x1080.png](before/database-filtered-1920x1080.png) | [database-filtered-1920x1080.png](after/database-filtered-1920x1080.png) | 关键词 Haaland 应用筛选后的结果与分页文案。 | fixed |
| 筛选面板（组件） | 1440x900 | — | [database-filters-1440x900.png](after/database-filters-1440x900.png) | 关键词/俱乐部/国籍/年龄/CA/PA/位置筛选器。 | new |
| 筛选面板（组件） | 1920x1080 | — | [database-filters-1920x1080.png](after/database-filters-1920x1080.png) | 关键词/俱乐部/国籍/年龄/CA/PA/位置筛选器。 | new |
| 加载骨架 | 1440x900 | [database-loading-1440x900.png](before/database-loading-1440x900.png) | [database-loading-1440x900.png](after/database-loading-1440x900.png) | 限速后暂停在骨架帧，记录统一加载组件。 | fixed · 3C.3：统一为 PageLoading 组件，此前各页面重复实现骨架。 |
| 加载骨架 | 1920x1080 | [database-loading-1920x1080.png](before/database-loading-1920x1080.png) | [database-loading-1920x1080.png](after/database-loading-1920x1080.png) | 限速后暂停在骨架帧，记录统一加载组件。 | fixed · 3C.3：统一为 PageLoading 组件，此前各页面重复实现骨架。 |
| 分页 | 1440x900 | [database-paginated-1440x900.png](before/database-paginated-1440x900.png) | [database-paginated-1440x900.png](after/database-paginated-1440x900.png) | 翻到第 2 页后的分页控件与列表。 | fixed |
| 分页 | 1920x1080 | [database-paginated-1920x1080.png](before/database-paginated-1920x1080.png) | [database-paginated-1920x1080.png](after/database-paginated-1920x1080.png) | 翻到第 2 页后的分页控件与列表。 | fixed |
| 球员表（组件） | 1440x900 | — | [database-table-1440x900.png](after/database-table-1440x900.png) | 表头、排序、列设置与虚拟化行。 | new |
| 球员表（组件） | 1920x1080 | — | [database-table-1920x1080.png](after/database-table-1920x1080.png) | 表头、排序、列设置与虚拟化行。 | new |

## Player Profile

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 精神属性（组件） | 1440x900 | — | [profile-attributes-mental-1440x900.png](after/profile-attributes-mental-1440x900.png) | 精神属性表：数值、分档条与字段状态徽章。 | new |
| 精神属性（组件） | 1920x1080 | — | [profile-attributes-mental-1920x1080.png](after/profile-attributes-mental-1920x1080.png) | 精神属性表：数值、分档条与字段状态徽章。 | new |
| 缺失属性（组件） | 1440x900 | — | [profile-attributes-missing-1440x900.png](after/profile-attributes-missing-1440x900.png) | 缺失属性在表格中的占位与状态标记。 | new |
| 缺失属性（组件） | 1920x1080 | — | [profile-attributes-missing-1920x1080.png](after/profile-attributes-missing-1920x1080.png) | 缺失属性在表格中的占位与状态标记。 | new |
| 技术属性（组件） | 1440x900 | — | [profile-attributes-technical-1440x900.png](after/profile-attributes-technical-1440x900.png) | 技术属性表：数值、分档条与字段状态徽章。 | new |
| 技术属性（组件） | 1920x1080 | — | [profile-attributes-technical-1920x1080.png](after/profile-attributes-technical-1920x1080.png) | 技术属性表：数值、分档条与字段状态徽章。 | new |
| missing 属性 | 1440x900 | [profile-missing-1440x900.png](before/profile-missing-1440x900.png) | [profile-missing-1440x900.png](after/profile-missing-1440x900.png) | 演示球员 Demo Prospect：finishing 缺失显示占位符而非 0。 | fixed |
| missing 属性 | 1920x1080 | [profile-missing-1920x1080.png](before/profile-missing-1920x1080.png) | [profile-missing-1920x1080.png](after/profile-missing-1920x1080.png) | 演示球员 Demo Prospect：finishing 缺失显示占位符而非 0。 | fixed |
| unconfirmed CA/PA | 1440x900 | [profile-unconfirmed-1440x900.png](before/profile-unconfirmed-1440x900.png) | [profile-unconfirmed-1440x900.png](after/profile-unconfirmed-1440x900.png) | 实验性演示导入球员：CA/PA 为 unconfirmed 徽章。 | fixed |
| unconfirmed CA/PA | 1920x1080 | [profile-unconfirmed-1920x1080.png](before/profile-unconfirmed-1920x1080.png) | [profile-unconfirmed-1920x1080.png](after/profile-unconfirmed-1920x1080.png) | 实验性演示导入球员：CA/PA 为 unconfirmed 徽章。 | fixed |
| verified 球员 | 1440x900 | [profile-verified-1440x900.png](before/profile-verified-1440x900.png) | [profile-verified-1440x900.png](after/profile-verified-1440x900.png) | 真实库球员详情：CA/PA verified、52 属性按组展示。 | fixed |
| verified 球员 | 1920x1080 | [profile-verified-1920x1080.png](before/profile-verified-1920x1080.png) | [profile-verified-1920x1080.png](after/profile-verified-1920x1080.png) | 真实库球员详情：CA/PA verified、52 属性按组展示。 | fixed |

## Comparison

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 已选卡片（6 人，组件） | 1440x900 | — | [comparison-cards-six-1440x900.png](after/comparison-cards-six-1440x900.png) | 6 人时卡片自适应换行，姓名与徽章保持可读。 | new · 3C.4：修复截断与竖排换行。 |
| 已选卡片（6 人，组件） | 1920x1080 | — | [comparison-cards-six-1920x1080.png](after/comparison-cards-six-1920x1080.png) | 6 人时卡片自适应换行，姓名与徽章保持可读。 | new · 3C.4：修复截断与竖排换行。 |
| 已选卡片（2 人，组件） | 1440x900 | — | [comparison-cards-two-1440x900.png](after/comparison-cards-two-1440x900.png) | 姓名两行不截断、CA/PA 横排、状态徽章不换行。 | new · 3C.4：卡片改为自适应网格，姓名两行、CA/PA 横排。 |
| 已选卡片（2 人，组件） | 1920x1080 | — | [comparison-cards-two-1920x1080.png](after/comparison-cards-two-1920x1080.png) | 姓名两行不截断、CA/PA 横排、状态徽章不换行。 | new · 3C.4：卡片改为自适应网格，姓名两行、CA/PA 横排。 |
| 未选择球员 | 1440x900 | [comparison-empty-1440x900.png](before/comparison-empty-1440x900.png) | [comparison-empty-1440x900.png](after/comparison-empty-1440x900.png) | 比较页空状态：少于 2 人时的明确提示。 | fixed |
| 未选择球员 | 1920x1080 | [comparison-empty-1920x1080.png](before/comparison-empty-1920x1080.png) | [comparison-empty-1920x1080.png](after/comparison-empty-1920x1080.png) | 比较页空状态：少于 2 人时的明确提示。 | fixed |
| 含缺失值（演示库） | 1440x900 | [comparison-missing-1440x900.png](before/comparison-missing-1440x900.png) | [comparison-missing-1440x900.png](after/comparison-missing-1440x900.png) | Demo Prospect 参与比较：缺失属性显示占位并跳过异常维度。 | fixed |
| 含缺失值（演示库） | 1920x1080 | [comparison-missing-1920x1080.png](before/comparison-missing-1920x1080.png) | [comparison-missing-1920x1080.png](after/comparison-missing-1920x1080.png) | Demo Prospect 参与比较：缺失属性显示占位并跳过异常维度。 | fixed |
| 方案工具条（组件） | 1440x900 | — | [comparison-preset-bar-1440x900.png](after/comparison-preset-bar-1440x900.png) | 保存/刷新/加载/删除比较方案的工具条。 | new |
| 方案工具条（组件） | 1920x1080 | — | [comparison-preset-bar-1920x1080.png](after/comparison-preset-bar-1920x1080.png) | 保存/刷新/加载/删除比较方案的工具条。 | new |
| 方案已保存 | 1440x900 | [comparison-preset-saved-1440x900.png](before/comparison-preset-saved-1440x900.png) | [comparison-preset-saved-1440x900.png](after/comparison-preset-saved-1440x900.png) | 保存比较方案后的方案列表状态。 | fixed |
| 方案已保存 | 1920x1080 | [comparison-preset-saved-1920x1080.png](before/comparison-preset-saved-1920x1080.png) | [comparison-preset-saved-1920x1080.png](after/comparison-preset-saved-1920x1080.png) | 保存比较方案后的方案列表状态。 | fixed |
| 6 人比较 | 1440x900 | [comparison-six-1440x900.png](before/comparison-six-1440x900.png) | [comparison-six-1440x900.png](after/comparison-six-1440x900.png) | 6 名球员满额比较，含已选卡片与图表。 | fixed · 3C.4：卡片姓名与徽章不再截断/竖排。 |
| 6 人比较 | 1920x1080 | [comparison-six-1920x1080.png](before/comparison-six-1920x1080.png) | [comparison-six-1920x1080.png](after/comparison-six-1920x1080.png) | 6 名球员满额比较，含已选卡片与图表。 | fixed · 3C.4：卡片姓名与徽章不再截断/竖排。 |
| 2 人比较 | 1440x900 | [comparison-two-1440x900.png](before/comparison-two-1440x900.png) | [comparison-two-1440x900.png](after/comparison-two-1440x900.png) | Haaland + Bellingham 的卡片、矩阵、热力图、雷达与角色评分。 | fixed |
| 2 人比较 | 1920x1080 | [comparison-two-1920x1080.png](before/comparison-two-1920x1080.png) | [comparison-two-1920x1080.png](after/comparison-two-1920x1080.png) | Haaland + Bellingham 的卡片、矩阵、热力图、雷达与角色评分。 | fixed |
| 含 unconfirmed（演示库） | 1440x900 | [comparison-unconfirmed-1440x900.png](before/comparison-unconfirmed-1440x900.png) | [comparison-unconfirmed-1440x900.png](after/comparison-unconfirmed-1440x900.png) | 实验性导入球员比较：CA/PA 未确认提示与矩阵徽章。 | fixed |
| 含 unconfirmed（演示库） | 1920x1080 | [comparison-unconfirmed-1920x1080.png](before/comparison-unconfirmed-1920x1080.png) | [comparison-unconfirmed-1920x1080.png](after/comparison-unconfirmed-1920x1080.png) | 实验性导入球员比较：CA/PA 未确认提示与矩阵徽章。 | fixed |

## Comparison · 热力图

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 显示全部属性 | 1440x900 | — | [heatmap-all-attributes-1440x900.png](after/heatmap-all-attributes-1440x900.png) | 关闭“仅显示有差异的属性”后的完整 52 列视图。 | new |
| 显示全部属性 | 1920x1080 | — | [heatmap-all-attributes-1920x1080.png](after/heatmap-all-attributes-1920x1080.png) | 关闭“仅显示有差异的属性”后的完整 52 列视图。 | new |
| 发散色阶（组件） | 1440x900 | [comparison-heatmap-current-1440x900.png](before/comparison-heatmap-current-1440x900.png) | [heatmap-diverging-1440x900.png](after/heatmap-diverging-1440x900.png) | 两名球员 49 个属性列的差值热力图。 | fixed · 3C.1：新增 ±差值数字；after 冻结。 |
| 发散色阶（组件） | 1920x1080 | [comparison-heatmap-current-1920x1080.png](before/comparison-heatmap-current-1920x1080.png) | [heatmap-diverging-1920x1080.png](after/heatmap-diverging-1920x1080.png) | 两名球员 49 个属性列的差值热力图。 | fixed · 3C.1：新增 ±差值数字；after 冻结。 |
| 发散图例（组件） | 1440x900 | — | [heatmap-diverging-legend-1440x900.png](after/heatmap-diverging-legend-1440x900.png) | 11 个差值档位 + 基线缺失/未确认虚框/缺失（不绘制）。 | new · 3C.1：分档图例为新增。 |
| 发散图例（组件） | 1920x1080 | — | [heatmap-diverging-legend-1920x1080.png](after/heatmap-diverging-legend-1920x1080.png) | 11 个差值档位 + 基线缺失/未确认虚框/缺失（不绘制）。 | new · 3C.1：分档图例为新增。 |
| 发散色阶面板 | 1440x900 | — | [heatmap-diverging-panel-1440x900.png](after/heatmap-diverging-panel-1440x900.png) | 红-灰-蓝 11 档色阶、每格 ±delta、分档图例与统计行。 | new · 3C.1：由连续单色渐变改为 11 档发散色阶，新增每格差值与图例。 |
| 发散色阶面板 | 1920x1080 | — | [heatmap-diverging-panel-1920x1080.png](after/heatmap-diverging-panel-1920x1080.png) | 红-灰-蓝 11 档色阶、每格 ±delta、分档图例与统计行。 | new · 3C.1：由连续单色渐变改为 11 档发散色阶，新增每格差值与图例。 |
| 缺失值（组件） | 1440x900 | [comparison-heatmap-missing-1440x900.png](before/comparison-heatmap-missing-1440x900.png) | [heatmap-missing-1440x900.png](after/heatmap-missing-1440x900.png) | 缺失属性不生成单元格；y 轴标注（缺 N），统计行计入缺失。 | fixed · 3C.1：缺失格保持不绘制并计入统计行。 |
| 缺失值（组件） | 1920x1080 | [comparison-heatmap-missing-1920x1080.png](before/comparison-heatmap-missing-1920x1080.png) | [heatmap-missing-1920x1080.png](after/heatmap-missing-1920x1080.png) | 缺失属性不生成单元格；y 轴标注（缺 N），统计行计入缺失。 | fixed · 3C.1：缺失格保持不绘制并计入统计行。 |
| 缺失值图例（组件） | 1440x900 | — | [heatmap-missing-legend-1440x900.png](after/heatmap-missing-legend-1440x900.png) | 图例中的“缺失（不绘制）”和“基线缺失”条目。 | new · 3C.1：新增。 |
| 缺失值图例（组件） | 1920x1080 | — | [heatmap-missing-legend-1920x1080.png](after/heatmap-missing-legend-1920x1080.png) | 图例中的“缺失（不绘制）”和“基线缺失”条目。 | new · 3C.1：新增。 |
| 顺序色阶（组件） | 1440x900 | — | [heatmap-sequential-1440x900.png](after/heatmap-sequential-1440x900.png) | 同一数据切换到 1~20 绝对值的 5 档顺序色阶。 | new · 3C.1：顺序色阶保留为可选视图。 |
| 顺序色阶（组件） | 1920x1080 | — | [heatmap-sequential-1920x1080.png](after/heatmap-sequential-1920x1080.png) | 同一数据切换到 1~20 绝对值的 5 档顺序色阶。 | new · 3C.1：顺序色阶保留为可选视图。 |
| 顺序图例（组件） | 1440x900 | — | [heatmap-sequential-legend-1440x900.png](after/heatmap-sequential-legend-1440x900.png) | 顺序色阶的 5 个绝对值档位图例。 | new · 3C.1：新增。 |
| 顺序图例（组件） | 1920x1080 | — | [heatmap-sequential-legend-1920x1080.png](after/heatmap-sequential-legend-1920x1080.png) | 顺序色阶的 5 个绝对值档位图例。 | new · 3C.1：新增。 |
| 未确认虚框（组件） | 1440x900 | — | [heatmap-unconfirmed-1440x900.png](after/heatmap-unconfirmed-1440x900.png) | 未确认属性用琥珀色虚线边框标记，图例同步说明。 | new · 3C.1：新增。 |
| 未确认虚框（组件） | 1920x1080 | — | [heatmap-unconfirmed-1920x1080.png](after/heatmap-unconfirmed-1920x1080.png) | 未确认属性用琥珀色虚线边框标记，图例同步说明。 | new · 3C.1：新增。 |

## Comparison · 雷达图

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 6 人雷达图（组件） | 1440x900 | — | [radar-six-1440x900.png](after/radar-six-1440x900.png) | 6 条系列叠加的雷达图。 | new |
| 6 人雷达图（组件） | 1920x1080 | — | [radar-six-1920x1080.png](after/radar-six-1920x1080.png) | 6 条系列叠加的雷达图。 | new |
| 2 人雷达图（组件） | 1440x900 | [comparison-radar-two-1440x900.png](before/comparison-radar-two-1440x900.png) | [radar-two-1440x900.png](after/radar-two-1440x900.png) | 12 个维度、每名球员一条系列。 | fixed |
| 2 人雷达图（组件） | 1920x1080 | [comparison-radar-two-1920x1080.png](before/comparison-radar-two-1920x1080.png) | [radar-two-1920x1080.png](after/radar-two-1920x1080.png) | 12 个维度、每名球员一条系列。 | fixed |
| 雷达面板 | 1440x900 | — | [radar-two-panel-1440x900.png](after/radar-two-panel-1440x900.png) | 维度说明、跳过维度提示与图例。 | new |
| 雷达面板 | 1920x1080 | — | [radar-two-panel-1920x1080.png](after/radar-two-panel-1920x1080.png) | 维度说明、跳过维度提示与图例。 | new |

## 通用状态

| 状态 | viewport | before | after | 说明 | 状态 · 备注 |
| --- | --- | --- | --- | --- | --- |
| 空库：导入空态 | 1440x900 | [import-empty-1440x900.png](before/import-empty-1440x900.png) | [state-empty-import-1440x900.png](after/state-empty-import-1440x900.png) | 全新数据库首屏：空状态卡与“导入第一个存档”。 | fixed · 3C.3：空态统一为 EmptyState 组件。 |
| 空库：导入空态 | 1920x1080 | [import-empty-1920x1080.png](before/import-empty-1920x1080.png) | [state-empty-import-1920x1080.png](after/state-empty-import-1920x1080.png) | 全新数据库首屏：空状态卡与“导入第一个存档”。 | fixed · 3C.3：空态统一为 EmptyState 组件。 |
| 侧车启动失败 | 1440x900 | [global-error-1440x900.png](before/global-error-1440x900.png) | [state-error-1440x900.png](after/state-error-1440x900.png) | 数据库文件损坏时后端退出：只显示可读摘要与重试。 | fixed · 3C.3：不再向用户展示 Python 堆栈与绝对路径，堆栈仅写日志/stderr。 |
| 侧车启动失败 | 1920x1080 | [global-error-1920x1080.png](before/global-error-1920x1080.png) | [state-error-1920x1080.png](after/state-error-1920x1080.png) | 数据库文件损坏时后端退出：只显示可读摘要与重试。 | fixed · 3C.3：不再向用户展示 Python 堆栈与绝对路径，堆栈仅写日志/stderr。 |
| 错误面板（组件） | 1440x900 | — | [state-error-panel-1440x900.png](after/state-error-panel-1440x900.png) | 错误摘要 + 日志提示 + 重试按钮。 | new · 3C.3：新增 testid 与“详细堆栈不会展示给用户”说明。 |
| 错误面板（组件） | 1920x1080 | — | [state-error-panel-1920x1080.png](after/state-error-panel-1920x1080.png) | 错误摘要 + 日志提示 + 重试按钮。 | new · 3C.3：新增 testid 与“详细堆栈不会展示给用户”说明。 |

## 已知限制

- 空库时侧边栏的“球员库/球员比较”入口为禁用状态，因此这两页没有“无导入”的空态截图；其空态分别由关键词无命中（`database-empty`）与未选择球员（`comparison-empty`）覆盖。
- 未确认属性只在演示库的 800001（`Aaron Anchor`）上构造（`finishing` / `passing`），用于验证热力图虚框与 tooltip 提示。
- ECharts 画布内部配色无法读取 CSS 变量，`heat.ts` / `echartsSetup.ts` 中的十六进制色值有注释说明来源。

