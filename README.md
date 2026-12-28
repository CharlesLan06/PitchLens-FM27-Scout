# PitchLens

![Version](https://img.shields.io/badge/version-v1.3.1-orange)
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

## v1.3.1 更新（正式版 · 2026-12-28）

- **球员详情：队内地位与合同类型正确解码**：fmsave 把 `contract.squad_status` 与
  `contract.kind` 提供为 `{label, raw}` 编码对象；此前被直接字符串化，页面显示
  `[object Object]`。现在后端原样保留编码值，前端按中文标签表解码（如 `star_player` →
  `明星球员`、`full_time` → `全职合同`），未知代码保留为 `未知（代码 N）`，不再出现
  `[object Object]`。
- **球员详情：身价状态语义化，不再误报缺失**：导入时读取并持久化身价的 fmsave 状态
  （`ok` / `placeholder` / `zero` / `unset`）；`placeholder`（存档写入 300,000,000 哨兵值，
  代表非卖品）显示为 `非卖品`，`unset` 显示为 `未评估`，`zero` 显示为 `0`，真实数值仍按
  万/亿简写显示；这些状态不再被归入 `missing`，字段说明保留原始存档语义。真实存档
  42,491 名球员中：`ok` 33,007、`placeholder` 1,113、`zero` 7,561、`unset` 280、
  无合同 530。
- **“我的俱乐部”多战术槽位**：每个导入可保存最多 5 个独立战术槽位，支持切换、重命名
  （≤24 字符）、新增（默认阵型自动排阵）、复制当前槽位与删除（至少保留 1 个）；每个槽位
  独立保存阵型、首发、职责与有球/无球阶段，切换槽位互不影响，并与当前槽位一同持久化到
  本机 `localStorage`，返回页面或重启后恢复；v1.3.0 的单槽位旧状态自动迁移为第一个槽位。
- **测试与文档**：Playwright mock 51 条（新增 5 条：多槽位与旧状态迁移 2 条、编码值解码 /
  哨兵身价状态 / 合同行展示 3 条）；后端 187 passed, 3 skipped（新增适配器与球员详情测试
  2 条）；`docs/API.md` 补充 `contract.value` 的 `value_state` 说明。RPC 方法数仍为 24，
  schema head 不变、无新迁移。已导入旧版本的数据库仍可直接使用（队内地位/合同类型即可
  正确显示）；`value_state` 是导入时写入的新字段，旧库需重新导入存档后才会显示
  「非卖品 / 未评估」等身价状态。

## v1.3.0 更新（正式版 · 2026-12-23）

- **球员详情身价按万/亿简写**：球员详情「合同」卡片中的身价（`contract.value`）在字段有值
  时按中文数量级显示，例如 `10000000 → 1000万`、`120000000 → 1.2亿`、
  `90250100 → 9025万`，最多保留 1 位小数，不足 1 万保持原整数（如 `9659`），不再展示
  一长串原始数字；`missing` / `not_applicable` 仍按四态显示 `—` / `N/A`；字段状态徽章、
  来源标签与 tooltip 不变。该简化仅作用于球员详情展示层，不改变底层数值：周薪等其他合同
  字段、后端 RPC 载荷与导出列（`contract_transfer_value_raw`）仍保留存档原始存储整数，
  不做货币换算，`万` / `亿` 只是数量级缩写而非游戏内货币单位。
- **球员详情属性配色（游戏同款）**：52 项属性数值按 1–20 分档着色——`15–20` 绿色
  （优秀）、`10–14` 黄色（良好）、`5–9` 白色（一般）、`1–4` 灰色（较低），属性区
  标题下附配色图例；深色与浅色主题各一套令牌。`unconfirmed` 仍为状态黄、
  `missing` / `not_applicable` 仍为占位灰，四态语义不变；颜色不是唯一线索（数值与
  图例同时在）。
- **“我的俱乐部”战术室**：侧边栏新增入口，可在战术板上用 30 套阵型、15 个位置与 79 项
  有球/无球阶段职责做首发实验（详下）。
- 本正式版包含 v1.3.0-beta.1 与 v1.3.0-beta.2 的全部内容；后端、IPC 契约与 schema
  （head `d6a2f7c18e4b`）与测试版相同，仍为 24 个 RPC 方法。

### “我的俱乐部”战术室

- **“我的俱乐部”战术室**：侧边栏新增入口。输入俱乐部名称或简称（或直接点击当前存档中的
  俱乐部建议），从当前导入快照读取该队全部球员；系统自动排出一套与阵型、职责最契合的首发，
  再在战术板上自由实验。首次进入默认 4-2-3-1 DM Wide，所选俱乐部、阵型、首发与阶段会按导入
  保存在本机（`localStorage`），返回页面或重启后自动恢复。
- **FM26/27 位置、阶段职责与阵型目录**：后端新增只读 `tactics.catalog`（24 个 RPC 方法之一），
  内置全部 15 个存档位置（14 个在 FM26/27 阵型中出场，`SW` 清道夫保留为旧版参考）、
  **40 项有球职责 + 39 项无球职责 = 79 项阶段职责**（FM26/27 已取消防守/策应/进攻三职责），
  以及 **30 套阵型**（12 套 FM26/27 预设 + 18 套经典与扩展）。每个阵型槽位按形态动态过滤
  可选职责（如双后腰、双前腰、双前锋、三中卫外侧中卫、左右路限制）。
- **战术板与编辑**：球场在亮/暗主题下均保持深绿；位置卡显示位置代码、综合契合、球员名与
  当前阶段职责短名。右侧检视面板可切换有球/无球职责并查看说明、标签与候选球员；点击已在
  场上的球员即可互换；支持移出、按位置/职责自动排阵（匈牙利算法最大权匹配）、清空阵容。
- **阵型库**：弹窗按 FM26/27 预设与经典扩展分组，每套阵型带迷你球场缩略图；切换阵型时
  保留仍能落位的球员（同槽位 → 同线同侧 → 同线 → 相邻线，如边后卫内收为三中卫外侧中卫），
  并把新位置不再允许的职责恢复为默认值。
- **阵容清单与手册**：完整阵容表支持位置组/未上场筛选，可从清单把球员放入当前选中位置；
  页面底部“FM 位置与职责手册”列出全部 15 个位置与 79 项阶段职责的说明、标签与可担任位置。
- **诚实边界**：位置契合优先使用存档位置熟练度（1–20，标为“存档位置熟练度”），缺失时回退
  到 PitchLens 编辑位置评分并标注来源；职责契合是 PitchLens 基于既有位置/角色画像构建的
  编辑属性权重评分（0–20），**不是 FM 官方职责评分**；缺失属性按可用权重折算、不补 0。
  综合契合 = 60% 位置 + 20% 有球职责 + 20% 无球职责（缺失项在可用权重上重新归一）。
- **新增 RPC 与 IPC**：`tactics.catalog`、`club.search`、`club.squad` 三个只读方法，经
  preload 白名单与 zod 校验暴露；安全隔离配置不变。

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

- **我的俱乐部（v1.3.0，v1.3.1 扩展多槽位）**：输入俱乐部名称调出当前导入快照中的全队阵容，
  在战术板上用 30 套阵型、15 个位置与 79 项有球/无球阶段职责做首发实验；支持自动排阵、
  候选球员换人/互换、移出、清空、阵型切换保留落位、阵容筛选与本机状态恢复。v1.3.1 起每个
  导入最多保存 5 个独立战术槽位（切换、重命名、新增、复制、删除），每个槽位各自保存阵型、
  首发、职责与阶段。
- **存档导入与数据质量概览**：手动选择 `.fm` 存档，复制副本后解析为本地 SQLite；
  展示阶段进度与最终结果（仅在现有数据提供时显示百分比，不制造进度）；四态分布、字段
  注册口径与实体×字段口径分开说明，状态卡可下钻字段详情。
- **导入记录管理**：查看存档名、build、球员/俱乐部数量、耗时、时间与状态；切换导入、刷新
  列表、删除非当前/当前记录，当前导入与实验性 build 清楚标识。
- **球员库**：服务端分页检索与筛选，支持关键词、俱乐部、国籍、年龄、CA/PA（上限 200）、
  位置/位置组以及多列排序；进入详情再返回后恢复筛选、分页、排序与隐藏列。年龄筛选无固定
  上下限，留空表示不限。
- **球员详情**：52 项属性、CA/PA、位置、合同与四态状态；属性数值按游戏同款 1–20 分档着色
  （15–20 绿 / 10–14 黄 / 5–9 白 / 1–4 灰，附图例）；队内地位与合同类型解码为中文标签
  （如 `明星球员`、`全职合同`）；身价有真实数值时按万/亿简写（如 `1000万`、`1.2亿`），
  非卖品 / 未评估 / 0 等哨兵状态分别显示 `非卖品` / `未评估` / `0`；新增合同终止日期、
  位置评分与原始存储单位字段的诚实展示。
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

### v1.3.1 启动方式

v1.3.1 是正式版（2026-12-28 已发布到 GitHub Release，未签名），推荐用免安装包体验：

```powershell
# 方式 A：直接运行解压后的免安装版（无需安装）
Start-Process -FilePath "apps\desktop\release-v1.3.1\win-unpacked\PitchLens.exe"
```

也可以把 `apps\desktop\release-v1.3.1\PitchLens-1.3.1-win-x64-unpacked.zip`
完整解压到任意文件夹后运行 `win-unpacked\PitchLens.exe`；或运行 NSIS 安装包
`apps\desktop\release-v1.3.1\PitchLens-Setup-1.3.1-x64.exe`（同样未签名，
SmartScreen 可能提示）。启动后在「导入存档」导入你的 FM27 `.fm` 存档，即可使用球员库、
球员详情（含队内地位/合同类型解码、属性配色与身价状态显示）、球员比较与「我的俱乐部」
多战术槽位。

从源码启动正式版（开发模式，Vite 热更新 + Python sidecar）：

```powershell
.\scripts\dev-start.ps1 -SeedDemo
```

`-SeedDemo` 会重建合成演示库；要使用自己的真实存档，在应用内「导入存档」选择 `.fm` 文件即可。
完整说明与已知边界见
[docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md)
（v1.3.0 的说明保留在 [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md)，两个测试版的
说明保留在 [docs/RELEASE_NOTES_v1.3.0-beta.2.md](docs/RELEASE_NOTES_v1.3.0-beta.2.md)
与 [docs/RELEASE_NOTES_v1.3.0-beta.1.md](docs/RELEASE_NOTES_v1.3.0-beta.1.md)）。

### 发布状态

v1.3.1 已于 2026-12-28 发布：GitHub Release
[PitchLens v1.3.1](https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.1)
提供 Windows x64 安装包 `PitchLens-Setup-1.3.1-x64.exe`、免安装包
`PitchLens-1.3.1-win-x64-unpacked.zip` 与 SHA-256 校验文件
`PitchLens-1.3.1-SHA256SUMS.txt`（均未签名）。本地构建产物位于 gitignored 目录
`apps/desktop/release-v1.3.1/`，来源提交为 tag `v1.3.1`（`a5749c0`）。产物大小、SHA-256
与发布前检查见 [docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md)。
上一正式版 v1.3.0 已于 2026-12-23 发布：
[PitchLens v1.3.0](https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.0)，
发布记录见 [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md)。所有打包产物均为
gitignored 的本地目录，不随源码提交，通过 Release 附件分发。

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
7. **我的俱乐部**：切换到已导入的存档，点击“我的俱乐部”，输入俱乐部名称或简称（例如
   「阿斯顿维拉」「Northbridge」）后回车；匹配到多家时从列表选择。进入战术室后：
   - 在“战术槽位”区切换、重命名、新增（自动排阵）、复制当前或删除槽位（最多 5 个、至少
     保留 1 个），每个槽位独立保存阵型、首发、职责与有球/无球阶段；
   - 用“阵型”下拉框或“阵型库”切换 30 套阵型；
   - 点击战术板上的位置卡，在右侧选择有球职责 / 无球职责，查看职责说明与候选球员并换人；
   - 点击候选名单中已在场上的球员可直接互换；“自动排阵”按当前职责重新选出最佳 11 人，
     “清空阵容”清空场上球员；
   - 在下方“俱乐部阵容”按位置组或未上场筛选，把球员放入当前选中的位置；
   - 页面底部“FM 位置与职责手册”可查阅全部 15 个位置与 79 项阶段职责。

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
  展示并标明单位，不做静默换算。v1.3.0 起球员详情页将身价有值按万/亿数量级简写显示
  （如 `1000万`、`1.2亿`），仅是表现层格式化，后端载荷与导出列仍保留原始整数。v1.3.1 起
  存档读取的身价状态随合同持久化（`value_state`：`ok` / `placeholder` / `zero` / `unset`）：
  占位哨兵值 300,000,000 显示为 `非卖品`、`unset` 显示为 `未评估`、`zero` 显示为 `0`，不再
  误归入 `missing`；状态徽章、来源标签与后端原始值口径不变。
- 队内地位（`contract.squad_status`）与合同类型（`contract.kind`）为 fmsave 编码值
  `{label, raw}`，界面按中文标签表解码显示；未知代码显示 `未知（代码 N）`，不编造名称。
  旧版本已导入的库仍可直接显示这两项；身价状态 `value_state` 为 v1.3.1 起导入时写入的新
  字段，旧库需重新导入存档后才会得到「非卖品 / 未评估」状态（旧库本身仍可正常使用）。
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
- “我的俱乐部”里的职责名称与可担任位置依据公开的 FM26/27 职责资料整理，中文说明、标签与
  契合评分属于 PitchLens 编辑内容，**不是 Sports Interactive 官方数据**；FM26/27 的 12 套
  预设阵型坐标来自公开阵型索引，18 套经典/扩展阵型是 PitchLens 为对比实验补充的形态。
  位置契合优先展示存档自身的位置熟练度（1–20，标注“存档位置熟练度”），缺失时回退编辑位置
  评分并写明“回退”；职责契合为编辑属性权重评分（0–20 / 0–100，缺失属性按可用权重折算、
  不补 0），二者都不是 FM 官方职责评分。阵容来自当前导入的球员快照（含梯队/预备队），
  不会写回存档。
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

- `pnpm typecheck`、`pnpm build` 通过（v1.3.1 正式版；2026-12-28）。
- Playwright `mock` 项目 **51 passed**（2.6m；46 条既有 + v1.3.1 新增 5 条：
  `my-club.spec.ts` 2 条验证多槽位独立阵型/首发/职责/阶段、上限 5 个、复制/删除回退/重命名、
  重载恢复与 v1.3.0 单槽位旧状态迁移；`profile.spec.ts` 3 条验证 coded 合同值中文解码与未知
  代码、`placeholder`/`unset`/`zero`/`ok` 身价状态文本，以及 Demo Striker 的
  `明星球员` / `全职合同` / `非卖品` 展示与缺失字段列表）。覆盖主题切换与跟随、筛选状态
  恢复、版本号、CA/PA 200、年龄无固定限制、四态/missing 诚实性、比较与位置评分/差距矩阵、
  导入页 V2 质量下钻、导入记录删除、渲染器安全隔离、最终主题一致性、验证来源角标/tooltip、
  继承 build 与签名变化提示、位置卡片与缺失字段列表隐藏缺失原始评分、我的俱乐部、属性值
  四档配色与身价万/亿简写。同时修正 `verification-provenance.spec.ts` 质量明细分页用例的
  加载等待（此前首屏未加载完成就翻页，会偶发跳过含 `user_override` 的第 1 页）。
- 后端 `pytest -q --ignore=tests/test_performance.py`（2026-12-28 复跑）：
  **187 passed, 3 skipped**（18.27s；在既有 185 条基础上新增 `test_adapter.py` 1 条验证四种
  `value_state` 与 coded 合同值，`test_player_detail.py` 1 条验证 coded 对象、
  `placeholder` 状态/说明与缺失列表；跳过项为 3 条需要本机真实 27.1.1 存档的可选夹具）。
  `tests/test_performance.py` 本轮未复跑；v1.3.0-beta.2 记录为 4 条中 3 条通过，
  `test_filtered_search_under_300ms` 实测约 317–390 ms，略超 300 ms 阈值（环境性能波动）。
- 真实存档验证（2026-12-28，本地临时库）：42,491 名球员的 `contract.value_state` 全部有效
  （ok 33,007 / placeholder 1,113 / zero 7,561 / unset 280 / 无合同 530）；Electron 真实
  页面确认 Lamine Yamal 显示「明星球员 / 全职合同 / 非卖品」，`zero` 与 `unset` 示例分别
  显示 `0`、`未评估`。
- v1.3.1 正式版打包验证（2026-12-28）：后端有改动，重新构建 PyInstaller sidecar 并执行
  `--check-bundle`（frozen、5 个 Alembic 迁移、229 条国家映射、fmsave 0.17.0）与
  `verify-sidecar.py`（退出码 0，`save.list` / `role.list` 成功，fresh DB 迁移可读）；unpacked
  启动冒烟通过（侧栏版本号 `v1.3.1`、5 个导航、Demo Anchor 身价 `9025万` 且不泄露原始数字
  或星号、周薪 `8001`、属性配色图例可见；Demo Striker 显示 `明星球员` / `全职合同` /
  `非卖品` 且状态为 `unconfirmed`、无 `[object Object]`、不含 `3亿`、身价不在缺失字段；
  零控制台/页面错误、退出后无新增残留 sidecar）；ZIP 完整性校验通过（169 条目，解压 162
  文件 / 418,947,512 B，无 `elevate.exe`，关键文件哈希与 `win-unpacked/` 一致）；`app.asar`
  仅含 `dist/**` 与 `package.json`（6 个文件，内嵌版本 `1.3.1`，无 `.map`，`index.html` 无
  内联脚本）。产物大小与 SHA-256 见 [docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md)
  （v1.3.0 验证记录见 [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md)）。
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

以下功能尚未实现，不计入 v1.3.1：

- 自动检测存档变化与增量重导
- Shortlist UI（后端 API 已存在）
- Dashboard 概览与球员趋势
- AI 球探助手
- 我的俱乐部：战术槽位导出/分享、多套槽位并排对比、伤病与停赛校验、球员职责熟练度
  （FM 不提供官方职责评分）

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
| [docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md) | v1.3.1 正式版发布说明（2026-12-28 已发布；我的俱乐部多战术槽位、队内地位/合同类型解码、身价状态语义化与构建产物） |
| [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md) | v1.3.0 正式版发布说明（2026-12-23 已发布；身价万/亿简写、属性配色、我的俱乐部与构建产物） |
| [docs/RELEASE_NOTES_v1.3.0-beta.2.md](docs/RELEASE_NOTES_v1.3.0-beta.2.md) | v1.3.0-beta.2 测试版发布说明（属性配色） |
| [docs/RELEASE_NOTES_v1.3.0-beta.1.md](docs/RELEASE_NOTES_v1.3.0-beta.1.md) | v1.3.0-beta.1 测试版发布说明（我的俱乐部） |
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
