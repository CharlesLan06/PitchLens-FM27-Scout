# PitchLens v1.2.0 — Design System V2 与全局壳

本文件同时作为 **Task 1 的独立交付报告**（设计系统、全局壳、响应式基础）和 v1.2.0 的组件规范。
Task 1 的提交为 `6225d96`；Task 6 在同一套令牌上完成了跨页面收口、图表主题统一与最终回归。

## 1. 根因与目标

- v1.1.0 的界面已经完成“去 AI 味”的基础收敛，但设计值仍存在三处不一致：
  语义表面/边框/文字层级的对比与密度不足以支撑专业桌面数据工作台；ECharts 颜色在
  `echartsSetup.ts` 中硬编码，并在旧 `heat.ts` 中重复维护一份；部分控件与页面各自定义
  背景、间距和状态色，导致跨页面节奏不统一。
- 目标不是换皮或增加装饰，而是让颜色、层级、密度和状态语义**单点定义、跨页面复用**：
  平铺表面层级、1px 边框、低阴影、无渐变、无霓虹发光；亮暗主题均为完整设计，而非反色补丁。

## 2. 颜色与四级语义令牌

定义位置：`apps/desktop/src/styles/tokens.css`。暗色为 `:root` / `@theme` 默认值，亮色通过
`html[data-theme='light']` 覆盖；`system` 解析后写入同一个 `data-theme`。

| 语义 | 暗色 | 亮色 | 用途 |
| --- | --- | --- | --- |
| surface-0 / canvas | `#0B1018` | `#F5F7FA` | 应用画布、凹陷区域 |
| surface-1 / panel | `#121C2A` | `#FFFFFF` | 主卡片、顶栏 |
| surface-2 / block | `#1C2939` | `#F0F3F6` | 次级块、表头、输入底色 |
| line-subtle | `#26364A` | `#E2E8F0` | 分隔线、弱边框 |
| line-strong | `#3A4E66` | `#C4CFDB` | 控件边框、强调边框 |
| text-primary | `#E6EDF5` | `#17212F` | 标题与正文 |
| text-secondary | `#A0AEC0` | `#64748B` | 次要说明 |
| text-muted | `#7F91A6` | `#78869A` | 弱元数据、占位 |
| text-inverse | `#052117` | `#FFFFFF` | 绿色 accent 背景上的文字 |
| accent / hover | `#18C58B` / `#35D7A2` | `#14875A` / `#0F6D49` | 主操作、选中、焦点 |
| accent-subtle | `rgba(24,197,139,.12)` | `rgba(20,135,90,.10)` | 选中/提示的极浅背景 |
| focus-ring | `0 0 0 2px #18C58B` | `0 0 0 2px #14875A` | 键盘焦点 |
| warning | `#E6AA48` | `#A96E1D` | 未确认、警示 |
| danger | `#E16B70` | `#D9535B` | 缺失、危险操作、错误 |
| danger-ink | `#26090C` | `#26090C` | 红色按钮背景上的深色文字（AA 对比） |
| info | `#6CA6E8` | `#3579C2` | 提示信息 |
| status verified / unconfirmed / missing / not_applicable | `#18C58B` / `#E6AA48` / `#E16B70` / `#94A3B8` | `#14875A` / `#A96E1D` / `#D9535B` / `#6B7788` | 四态语义色 |

说明：相较任务书参考色，亮色 warning、info、muted 被有意加深（例如 `#A96E1D`、`#3579C2`、
`#78869A`），暗色 muted 调整为 `#7F91A6`，以便在各自表面达到更稳定的可读性。危险按钮文字
统一使用 `danger-ink` 深色（`#26090C`），不再复用绿色强调背景专用的 `text-inverse`。
演示/对比色板 `series-1..6` 同样区分亮暗主题；它们只作为形状、纹理、文字之外的辅助编码。

## 3. 排版、间距与形状

- **排版**：`Inter` / `Segoe UI Variable` / `Microsoft YaHei` 中英文回退；等宽数字用于统计、
  评分与表格数值（`tabular-nums`）。字号阶梯使用 10–12（状态/元数据）、13–14（正文/控件）、
  15（卡片标题）、17–18（分区标题）、20–24（页面标题）、28（关键统计）。
- **间距**：4 / 6 / 10 / 18 / 24px 的基础节奏；页面区块用 24px 主间隙，卡片内部常用 18px，
  控件间 6–10px。网格使用 `repeat(auto-fit, minmax(...))` 或显式桌面列，在 1280–1920 之间
  重排而不产生横向滚动。
- **圆角**：cell 2px、chip/control 6px、panel/card 10px、pill 999px。
- **层次**：依靠 surface-0/1/2 与 1px border 建立层次；阴影只用于卡片（极轻）与浮层/Dialog
  （`shadow-pop`），不使用渐变按钮、发光与重阴影。
- **动效**：颜色/边框/透明度过渡 150–180ms；无循环装饰动画、无大 Hero、无卡片套卡片。
- **桌面壳**：220px 固定侧栏、紧凑顶栏、4 个导航项（导入存档 / 球员库 / 球员比较 / 设置）；
  active 有表面 + 文字 + 左侧指示，hover 有表面变化，均可键盘聚焦；底部保留动态版本号；
  logo 与产品名保留，不引入无功能折叠。筛选状态仍由应用状态保存，不因导航结构改变而丢失。

## 4. 四态与可访问性规范

| 状态 | 形状/线型（非颜色） | 文字 | 说明 |
| --- | --- | --- | --- |
| verified | 实心圆点 + 实线 | `已验证` | 仅对具备证据的字段/build 使用 |
| unconfirmed | 空心斜纹点 + 虚线 | `未确认` | 必须有文字；图形中同时用空心/虚线/斜纹 |
| missing | 空心环 + 无实心填充 | `缺失` / `—` | 永不渲染为 0，不参与统计 |
| not_applicable | 斜线纹理 | `不适用` / `N/A` | 独立语义，不与 missing 混用 |

- 状态色从不单独承载语义；徽章始终带文字，图表矩阵带图例与逐行状态文字。
- 控件与导航使用 `focus-visible` 外轮廓；Dialog 有 `role="alertdialog"`、焦点陷阱、Escape 关闭
  与关闭后焦点返回。
- ECharts 主题：`components/charts/echartsSetup.ts` 的 `readChartTokens(theme)` 临时切换
  `data-theme` 读取计算后的 CSS 变量，再恢复原值；`RadarPanel` 与 `RolePanel` 使用同一套
  semantic/series 令牌，主题切换后立即重绘。组件中不再保留硬编码十六进制图表色。

## 5. 组件与页面落位

- 基础控件：`components/ui.tsx`（Button primary/secondary/ghost/danger、Input、Badge、Alert、
  Dialog/Spinner 等）统一控件高度、圆角、hover、disabled、focus 与加载态。
- 全局壳：`App.tsx` 应用紧凑侧栏/顶栏与内容区；`index.css` 定义共享组件类。
- 球员库与详情：统一表头、筛选面板、字段徽章、空态/错误态、卡片间距与数字样式。
- 比较页：`AttributeMatrix`、`PlayerPicker`、`PresetBar`、`SelectedPlayers`、`WeightEditor`、
  `RadarPanel`、`RolePanel`、新的 `AttributeGapMatrix` 与 `PositionScoresPanel` 共用语义表面、
  间距和状态样式；旧热力图已删除。
- 导入页：四段式布局（头部 / 当前导入 / 数据质量 / 导入记录），质量卡下钻表格、记录行
  悬停/选中、删除确认 Dialog 全部沿用同一组按钮、表面与四态样式。

## 6. 改动文件（Task 1 与 Task 6 收口）

- Task 1 `6225d96`：`apps/desktop/src/styles/tokens.css`、`apps/desktop/src/index.css`、
  `apps/desktop/src/App.tsx`。
- Task 6：`apps/desktop/src/components/charts/echartsSetup.ts`、`RadarPanel.tsx`、
  `RolePanel.tsx`、`components/ui.tsx`（危险按钮文字令牌）、`styles/tokens.css`（删除冲突的
  旧 `danger-ink` 别名并修正注释、danger-ink 对比度）、`index.css`（危险按钮使用语义令牌）。
- 新增回归：`apps/desktop/tests/e2e/final-consistency.spec.ts`；截图脚本
  `apps/desktop/tests/task6-screenshots.spec.ts`。

## 7. 验证记录

- **Task 1 独立验证**：`pnpm typecheck`、`pnpm build` 通过；`theme.spec.ts`、`security.spec.ts`、
  `version.spec.ts` 共 5 个 mock 用例通过。
- **Task 6 最终回归**：`pnpm typecheck`、`pnpm build` 通过；完整 `mock` 项目 **36 passed**；
  后端 `pytest`（含 2026-12-17 对拍升级后的字段验证）**164 passed, 3 skipped**。移动端不在本轮范围。
- **截图**：`docs/screenshots/task-6-final/`，含 1280×800、1440×900、1600×900、1920×1080
  四档桌面尺寸的亮/暗截图（导入页、球员库、比较页、位置评分、属性差距矩阵，另有雷达图/
  角色图 1440 证据），共 52 张；截图同时断言无水平溢出。亮暗示例：

| 亮色 | 暗色 |
| --- | --- |
| ![亮色导入页](screenshots/task-6-final/import-light-1280x800.png) | ![暗色导入页](screenshots/task-6-final/import-dark-1280x800.png) |
| ![亮色球员库](screenshots/task-6-final/database-light-1280x800.png) | ![暗色球员库](screenshots/task-6-final/database-dark-1280x800.png) |
| ![亮色比较页](screenshots/task-6-final/compare-light-1280x800.png) | ![暗色比较页](screenshots/task-6-final/compare-dark-1280x800.png) |

## 8. 已知边界

- 应用仍为桌面优先，不承诺手机布局；本轮只验证四档桌面分辨率。
- 截图使用仓库内脚本生成的合成演示数据，不含真实存档或球员数据。
- 人工对拍结果与字段证据边界见 `docs/v1.2.0_manual_validation.md`、`docs/v1.2.0_task2_fields.md`；五项均已按人工对拍升级（年龄的时点差异经用户审核接受）
  与 `docs/v1.2.0_task6_final.md`；未把缺证据字段包装为 verified。
