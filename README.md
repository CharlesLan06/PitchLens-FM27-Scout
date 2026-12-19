# PitchLens

![Version](https://img.shields.io/badge/version-v1.2.0-blue)
![Platform](https://img.shields.io/badge/platform-Windows%2011-0078D6)
![License](https://img.shields.io/badge/license-MIT-green)

**本地优先、非官方的 FM27 存档球探分析工作台（Windows 11 桌面端）。**
PitchLens 读取你的 Football Manager 2027 存档，在本机生成可检索的球员数据库，提供球员档案、
2–6 人比较、位置/角色评分与导出能力。存档只读、数据不上传。

> **非官方项目声明**
> PitchLens 是非官方、爱好者项目，与 Sports Interactive 及 SEGA **无任何关联**，未获授权、
> 未获赞助或背书。本项目不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或官方字体。
> “Football Manager”“Sports Interactive”“SEGA” 是其各自权利人的商标或注册商标，本项目仅在
> 说明兼容性时以文字提及。详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 核心原则

- **只读存档**：PitchLens 从不修改原始存档。导入前先复制副本，并对副本做 SHA-256 校验；
  重复导入同一存档是幂等的。删除导入记录只删除 PitchLens 工作台数据集，**不会删除原 FM 存档**。
- **数据诚实性**：每个字段都带有 `verified / unconfirmed / missing / not_applicable` 四态。
  `missing` 不显示为 0；`unconfirmed` 使用不依赖颜色的形状/文字标记；`N/A` 单独处理。
  `verified` 现在包含四种可追溯来源：`fmsave_verified`（fmsave 注册表已验证）、
  `manual_spotcheck`（人工对拍已验证）、`inherited_build`（继承自已验证 build）与
  `user_override`（用户指定验证，未人工对拍）；来源只作说明，不新增第五态。
- **本地优先**：解析、SQLite 数据库、查询与导出全部在本机完成，不上传存档或球员数据，
  不需要账号。
- **Electron 安全隔离**：`contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；
  Renderer 只能通过 preload IPC 白名单访问后端。

## v1.2.0 亮点

- **Scout's Desk 界面重设计**：暖纸/森林绿亮色与深林炭色暗色主题、常驻深色侧栏、上移的
  字号梯度与平铺卡片层级；球员档案默认不再逐行显示“已验证”徽章，只突出未确认/缺失；
  比较页新增“加权综合评分”面板，直接展示后端 `result.scores`，调整权重即可看到反馈。
  仅改渲染层，保留全部既有测试选择器、ARIA 名称与四态诚实性文案。
- **Design System V2 与全局壳**：集中语义令牌覆盖 surface / border / text / accent / 四态 /
  数据系列；重新校准亮暗对比、字号节奏、圆角、间距与桌面侧栏。完整规范见
  [docs/DESIGN_SYSTEM_V2.md](docs/DESIGN_SYSTEM_V2.md)。
- **导入页 V2**：头部主操作、当前导入概览（主统计与元数据两行）、可下钻的数据质量分布、
  普通/实验性导入记录分区。点击任一质量状态卡可查看真实字段行并翻页，数据来自后端
  `save.quality_fields`，不改验证逻辑、不编造进度百分比。
- **导入记录安全删除**：可删除非当前或当前导入的 PitchLens 数据集（当前导入先切换到可用
  替代项，最后一个不可删且有前后端双重保护）；二次确认明确展示将删除的球员/俱乐部/国家
  快照数量，并提示不删除原存档。Shortlist / 比较预设等用户数据不会被级联删除。
- **字段证据扩展**：`contract_end_date` 可空字段与迁移；`transfer_value` 保留存档原始存储值
  与单位说明，不静默换算；2026-12-17 的 17 人对拍让合同开始日期、周薪、球员俱乐部名、
  Player Unique ID 与年龄仅在目标 build 上按 PitchLens 人工证据升级（年龄的 2 例时点差异
  经用户确认接受）；说明中保留 fmsave 原始状态与年龄原始 15/17 一致、2 例差 1 的记录。
- **跨 build 验证继承与 27.2.0 指定字段**：新增字段级验证台账 `field_verifications`。
  `manual_spotcheck` / `fmsave_verified` 的 build 锚点在后续 build 导入时按签名（解析路径、
  值类型、单位、适配层版本、字段映射标识）比较：签名一致才继承为
  `verified/inherited_build`，签名变化退回 `unconfirmed` 并提示“字段签名变化，需重新对拍”，
  缺字段为 `missing`、不适用为 `not_applicable`。27.2.0+2531741 的 CA、PA、年龄、俱乐部
  （`player.club_name`）、Unique ID、周薪、身价、合同开始日期 8 个字段按用户明确要求设为
  `verified`，来源是 `user_override`，**未经人工对拍**；其他字段不升级，`user_override`
  不参与后续继承。详见
  [docs/v1.2.0_build_verification.md](docs/v1.2.0_build_verification.md)。
- **位置评分补全**：后端补齐 15 个位置的透明权重评分（与官方评分、位置熟练度区分）；
  missing 必需属性不补 0、unconfirmed 保留标记。权重来源与覆盖见
  [docs/v1.2.0_task3_position_matrix.md](docs/v1.2.0_task3_position_matrix.md)。
- **球员详情位置卡片去重**：详情上方已有后端计算的位置评分面板，下方“位置”卡片不再
  重复罗列缺失的原始位置评分（`positions.rating.*`，当前 FM27 存档只返回缺失占位）；
  有值的原始评分仍会显示。“缺失字段”列表也隐藏这些重复的缺失占位，只显示真正的缺失
  字段（如合同到期）；后端返回字段与四态统计不变，15 项缺失的原始位置评分仍计入
  `missing`，不删除字段、不补 0。
- **属性差距哑铃矩阵**：旧 `HeatmapPanel` 色块热力图已删除，改为按技术/精神/身体/门将
  可折叠分组的属性差距矩阵；数值轴 1–20，逐行显示每名球员值、min/max/mean、差距/偏离，
  统计由 Python 后端返回。missing 留空不落轴、unconfirmed 用空心虚线与文字标记。
- **亮暗一致**：雷达图、角色图改为读取计算后的语义令牌并在主题切换时重绘；全局壳、
  球员库、比较页、导入页和确认对话框共用同一套组件与状态样式。

## 功能清单

- **存档导入与数据质量概览**：手动选择 `.fm` 存档，复制副本后解析为本地 SQLite；
  展示阶段进度与最终结果（仅在现有数据提供时显示百分比，不制造进度）；四态分布、字段
  注册口径与实体×字段口径分开说明，状态卡可下钻字段详情。
- **导入记录管理**：查看存档名、build、球员/俱乐部数量、耗时、时间与状态；切换导入、刷新
  列表、删除非当前/当前记录，当前导入与实验性 build 清楚标识。
- **球员库**：服务端分页检索与筛选，支持关键词、俱乐部、国籍、年龄、CA/PA（上限 200）、
  位置/位置组以及多列排序；进入详情再返回后恢复筛选、分页、排序与隐藏列。年龄筛选无固定
  上下限，留空表示不限。
- **球员详情**：52 项属性、CA/PA、位置、合同与四态状态；新增合同终止日期、位置评分与原始
  存储单位字段的诚实展示。
- **球员比较**：2–6 人并排比较，属性矩阵、雷达图、位置评分、角色评分与权重调整，可保存/
  加载/删除比较方案；属性差距矩阵已替代旧色块热力图。
- **导出**：当前筛选结果导出 CSV / XLSX；新字段与字段质量状态随导出口径同步。
- **Shortlist**：后端 Shortlist API 仍保留，但 UI 入口尚未实现（见 Roadmap）。

## 截图

以下为 v1.2.0 Task 6 阶段（Scout's Desk 重设计前）的亮/暗主题截图，使用仓库脚本生成的
合成演示数据；完整 52 张见
[docs/screenshots/task-6-final](docs/screenshots/task-6-final)。当前构建已包含 Scout's Desk
重设计，界面配色、侧栏与层级与这些历史基线截图不同。

| 亮色 · 导入存档 | 暗色 · 导入存档 |
| --- | --- |
| ![亮色主题导入页](docs/screenshots/task-6-final/import-light-1280x800.png) | ![暗色主题导入页](docs/screenshots/task-6-final/import-dark-1280x800.png) |

| 亮色 · 球员库 | 暗色 · 球员库 |
| --- | --- |
| ![亮色主题球员库](docs/screenshots/task-6-final/database-light-1280x800.png) | ![暗色主题球员库](docs/screenshots/task-6-final/database-dark-1280x800.png) |

| 亮色 · 球员比较 | 暗色 · 球员比较 |
| --- | --- |
| ![亮色主题比较页](docs/screenshots/task-6-final/compare-light-1280x800.png) | ![暗色主题比较页](docs/screenshots/task-6-final/compare-dark-1280x800.png) |

| 亮色 · 位置评分 | 暗色 · 位置评分 |
| --- | --- |
| ![亮色主题位置评分](docs/screenshots/task-6-final/position-scores-light-1280x800.png) | ![暗色主题位置评分](docs/screenshots/task-6-final/position-scores-dark-1280x800.png) |

| 亮色 · 属性差距矩阵 | 暗色 · 属性差距矩阵 |
| --- | --- |
| ![亮色主题属性差距矩阵](docs/screenshots/task-6-final/gap-matrix-light-1280x800.png) | ![暗色主题属性差距矩阵](docs/screenshots/task-6-final/gap-matrix-dark-1280x800.png) |

## 安装与运行

### 发布状态

v1.2.0 已于 2026-12-19 发布：GitHub Release
[PitchLens v1.2.0](https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.2.0)
提供 Windows x64 安装包 `PitchLens-Setup-1.2.0-x64.exe`、免安装测试包
`PitchLens-1.2.0-win-x64-unpacked.zip` 与 SHA-256 校验文件（均未签名）。本地构建产物位于
gitignored 目录 `apps/desktop/release/` 与 `apps/desktop/release-v1.2.0-unpacked/`；来源
提交为 tag `v1.2.0`。产物大小、SHA-256 与发布前检查见
[docs/RELEASE_NOTES_v1.2.0.md](docs/RELEASE_NOTES_v1.2.0.md)。

### 本地开发

开发环境需要 Node.js、pnpm 与 Python 3.12+，完整搭建步骤见
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。前端命令在 `apps/desktop` 目录执行：

```powershell
cd apps/desktop
pnpm dev
pnpm typecheck
pnpm build
pnpm exec playwright test --project=mock
```

后端测试在仓库根目录运行：

```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests -q
```

## 快速开始

1. **导入存档**：打开应用，进入“导入存档”，点击“选择存档并导入”，选择 FM27 的 `.fm` 文件。
   应用会复制存档副本并做 SHA-256 校验，只读解析；原始存档不会被修改。重复导入同一文件
   不会产生重复数据。
2. **查看数据质量**：导入页展示字段注册口径与实体×字段证据口径（两者不可相加），以及
   `verified / unconfirmed / missing / not_applicable` 四态计数、百分比和分段条；点击任一
   状态卡展开该状态的字段行与证据说明，Escape 或关闭按钮退出。
3. **管理导入记录**：在“导入记录”区切换当前导入或刷新列表；删除按钮仅删除该 importId 下的
   PitchLens 数据集，对话框会再次确认。当前导入删除前会切换到其他可用导入；最后一个导入
   不可删除。
4. **切换主题**：进入“设置 → 外观”，选择“亮色 / 暗色 / 跟随系统”。选择会持久化，并在下次
   启动首屏生效。
5. **使用球员库**：按关键词、国籍、俱乐部、年龄、CA/PA、位置筛选并排序；进入球员详情再返回，
   当前筛选、分页、排序与隐藏列状态会保持。
6. **比较与导出**：在“球员比较”中添加 2–6 名球员，查看雷达图、位置评分、角色评分与属性
   差距矩阵，调整权重或保存方案；在球员库中可将当前筛选结果导出为 CSV / XLSX。

## 数据诚实性与已知边界

- 仅对 FM27 build `27.1.1+2511875` 做过真实存档人工对拍；其他 build 默认按实验性处理。
  字段级验证按 build 记录在 `field_verifications` 台账：`manual_spotcheck` 或
  `fmsave_verified` 的锚点在后续 build 导入时，只有 game 相同、来源 build 号更小且字段
  签名（解析路径、值类型、单位、适配层版本、字段映射标识）一致，才自动继承为
  `verified/inherited_build` 并记录 `inherited_from_build`；签名变化时该字段退回
  `unconfirmed` 并提示“字段签名变化，需重新对拍”；字段缺失为 `missing`，不适用为
  `not_applicable`。`user_override` **不参与**跨 build 继承。
- `verified` 不再等同于“人工对拍”：来源可以是 `fmsave_verified`、`manual_spotcheck`、
  `inherited_build` 或 `user_override`。球员详情/数据质量概览/导出/关于页均可见来源文字
  与证据引用；`user_override` 显示“用户指定验证，未人工对拍”，`inherited_build` 显示
  “继承自已验证 build”及来源 build。来源分布是附加信息，四态统计仍按原四态计数。
- build `27.2.0+2531741`：CA、PA、年龄、球员俱乐部名（`player.club_name`）、Player
  Unique ID、周薪、身价、合同开始日期共 8 个字段按用户明确要求设为 `verified`，来源是
  `user_override`（用户指定验证，未人工对拍），**不是 `manual_spotcheck`，也不代表已完成
  人工对拍**。其他字段保持原状态（含 `uid`、`name`、`nation_id`、`club_uid` 等
  `unconfirmed`）；`club.*` 等未列字段不升级。周薪与身价沿用存档原始整数存储值与单位，
  不做货币换算。27.2.0 的探测结果、元数据与迁移见
  [docs/v1.2.0_build_verification.md](docs/v1.2.0_build_verification.md)。
- CA/PA、`contract.end` 与 `transfer_value` 等字段的证据按字段、按 build 单独记录；详见
  [docs/v1.2.0_task2_fields.md](docs/v1.2.0_task2_fields.md)。`transfer_value` 以存档原始存储值
  展示并标明单位，不做静默换算。
- 2026-12-17 的 17 人对拍结果：合同开始日期、周薪（原始存储单位）、球员俱乐部名与 Player
  Unique ID 各 17/17 一致；年龄 15/17 逐值一致（S01、S09 各差 1），用户确认差异来自测试
  存档与游戏存档的时间差并接受。五项仅在 FM27 `27.1.1+2511875` 上按 PitchLens 人工对拍
  升级为 verified（`manual_spotcheck`；fmsave 原始状态仍是 unconfirmed，UI/说明保留）；
  年龄的 CSV 仍如实记录
  2 条“不一致”，不改值、不写成 17/17 全等。完整证据见
  [docs/v1.2.0_manual_validation.md](docs/v1.2.0_manual_validation.md)，原始 85 行明细见
  [docs/audits/v1.2.0_manual_validation.csv](docs/audits/v1.2.0_manual_validation.csv)。
- 位置评分是 PitchLens 的透明编辑权重计算，**不是官方评分**，也不等同于“位置熟练度”字段；
  缺失必需属性无法计算、不补 0，含未确认属性时保留未确认标记。
- 国籍映射 229/251 验证通过；其余 22 个历史消亡国家条目标记为 `not_applicable`，不参与
  国家名完整率统计。
- 删除导入记录只删除工作台中的 CSV/DB 快照数据，不会删除原 FM 存档；Shortlist 与比较预设
  属于用户数据，不随导入删除级联。
- 自动检测存档变化、Shortlist UI、Dashboard 与 AI 球探助手尚未实现。
- 当前仅支持 Windows x64；完整限制见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)。

## 技术架构

| 层 | 技术 |
| --- | --- |
| 桌面端 | Electron + React + TypeScript + Vite + Tailwind CSS + TanStack Table + ECharts |
| 后端 | Python 3.12+ sidecar |
| 通信 | JSON-RPC over stdio；sidecar 使用二进制 stdio 并显式 UTF-8，支持中文/空格路径 |
| 存储 | SQLite + SQLAlchemy + Alembic |
| 打包 | electron-builder（NSIS）+ PyInstaller |

版本号在 Vite 构建期从 `apps/desktop/package.json` 注入到 Renderer，不通过 preload 扩大权限。

## 测试与质量

- `pnpm typecheck`、`pnpm build` 通过（v1.2.0 最终代码；2026-12-19 Scout's Desk 重设计后复验）。
- Playwright `mock` 项目 **41 passed**（36 个既有用例 + 3 个来源追溯用例 + 2 个位置卡片去重用例；
  2026-12-17 新增，2026-12-19 重设计后全量复验仍为 41 passed，未修改或跳过测试），
  覆盖主题切换与跟随、筛选状态恢复、版本号、CA/PA 200、年龄无固定限制、
  四态/missing 诚实性、比较与位置评分/差距矩阵、导入页 V2 质量下钻、导入记录删除、
  渲染器安全隔离、最终主题一致性、验证来源角标/tooltip、继承 build 与签名变化提示，
  以及位置卡片与缺失字段列表隐藏缺失原始评分，但仍保留计算评分、真实缺失与缺失统计。
- 后端 `pytest -q` **178 passed, 3 skipped**（2026-12-17，含 4 个性能用例与新增的 14 个
  验证台账测试）；跳过项为需要本机真实 27.1.1 存档的可选夹具。新增迁移、字段状态、
  位置评分、质量字段下钻与删除事务测试均在基线内。
- 桌面端截图在 1280×800、1440×900、1600×900、1920×1080 四档尺寸的亮/暗主题下检查，
  无水平溢出；脚本见 `apps/desktop/tests/task6-screenshots.spec.ts`。

更多测试与打包说明见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 安全与隐私

- 存档与球员数据仅保存在本机，不上传、不联网、不需要账号。
- 原始存档只读；应用只解析导入前复制的副本，并校验 SHA-256。
- Electron 保持 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`。
- 版本号通过构建期注入 Renderer，不通过 preload 暴露额外能力或扩大渲染器权限。
- 本地数据默认位于 `%APPDATA%\PitchLens`，日志位于 `%APPDATA%\PitchLens\logs`。

## Roadmap / 未做

以下功能尚未实现，不计入 v1.2.0：

- 自动检测存档变化与增量重导
- Shortlist UI（后端 API 已存在）
- Dashboard 概览与球员趋势
- AI 球探助手

## 免责声明

PitchLens 是非官方工具，与 Sports Interactive / SEGA 无关联，未获授权或背书。
PitchLens 不会修改原始存档；使用前请自行备份。Football Manager、Sports Interactive、
SEGA 及相关商标与素材归其各自权利人所有。本项目不包含官方 Logo、UI 素材、数据库或字体。
详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## License

PitchLens 代码与文档采用 [MIT License](LICENSE)。第三方组件许可见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md)。
存档解析依赖 [fmsave](https://github.com/rhiever/fmsave)（MIT）。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/DESIGN_SYSTEM_V2.md](docs/DESIGN_SYSTEM_V2.md) | Design System V2、全局壳与 Task 1 报告 |
| [docs/v1.2.0_task6_final.md](docs/v1.2.0_task6_final.md) | v1.2.0 最终验证、限制与待确认项 |
| [docs/RELEASE_NOTES_v1.2.0.md](docs/RELEASE_NOTES_v1.2.0.md) | v1.2.0 发布说明（2026-12-19 已发布） |
| [docs/v1.2.0_task2_fields.md](docs/v1.2.0_task2_fields.md) | 字段扩展与证据状态 |
| [docs/v1.2.0_manual_validation.md](docs/v1.2.0_manual_validation.md) | 17 人人工对拍验收与升级边界（2026-12-17） |
| [docs/v1.2.0_build_verification.md](docs/v1.2.0_build_verification.md) | 27.2.0 探测、字段验证台账、字段签名、跨 build 继承与 user_override 规则 |
| [docs/v1.2.0_task3_position_matrix.md](docs/v1.2.0_task3_position_matrix.md) | 位置评分与属性差距矩阵 |
| [docs/v1.2.0_task4_import_v2.md](docs/v1.2.0_task4_import_v2.md) | 导入页 V2 与质量下钻 |
| [docs/v1.2.0_task5_import_delete.md](docs/v1.2.0_task5_import_delete.md) | 导入记录删除策略与验证 |
| [docs/audits/v1.2.0_task0_audit.md](docs/audits/v1.2.0_task0_audit.md) | Task 0 基线审计与 fmsave 能力探测 |
| [docs/audits/v1.2.0_manual_validation.csv](docs/audits/v1.2.0_manual_validation.csv) | 17 人人工对拍已完成证据（85 行） |
| [docs/audits/v1.2.0_manual_validation_template.csv](docs/audits/v1.2.0_manual_validation_template.csv) | 已修正表头的 17 人空白对拍模板 |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 开发环境、启动、测试、打包 |
| [docs/API.md](docs/API.md) | RPC 方法清单与调用约定 |
| [docs/DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md) | 表结构、字段语义、质量四态、国家聚合 |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | 已知限制 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构与模块边界 |
| [docs/RELEASE_NOTES_v1.1.0.md](docs/RELEASE_NOTES_v1.1.0.md) | v1.1.0 发布说明（历史） |
| [CHANGELOG.md](CHANGELOG.md) | 版本变更记录 |
