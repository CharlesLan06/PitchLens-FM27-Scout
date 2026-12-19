# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与
[语义化版本](https://semver.org/lang/zh-CN/)。版本历史与日期以仓库现有 git 记录和发布文档为准。

## [Unreleased]

### Changed（2026-12-19：Scout's Desk 界面重设计）

- 桌面渲染层（仅 `apps/desktop/src/`，20 个文件）应用 “Scout's Desk” 重设计：亮色暖纸
  `#F2EFE7` + 森林绿 `#0C7550`、暗色深林炭色、常驻深色侧栏与 64px 顶栏；字号梯度整体上移，
  卡片改为 14px 圆角平铺层级，页面切换/切换存档时主滚动区回到顶部。
- 导入页、球员库、球员档案、球员比较与设置页重排信息层级：结论先行，口径说明降级为辅助
  说明；球员档案默认“已验证”不再逐行挂徽章，只标注未确认/缺失；设置页主题改为三张预览卡。
- 比较页新增“加权综合评分”面板（`WeightedScores.tsx`），直接展示后端 `result.scores` 的
  0–20 / 0–100 分数、权重覆盖度与缺失项数量；新增 `roleLabels.ts` 仅做内置角色中文名映射。
- 仅改渲染层：未改后端、Electron main/preload、`shared/types.ts`、`shared/labels.ts`、
  `package.json`、锁文件或测试；全部既有 `data-testid`、ARIA 名称与四态/诚实性文案保留。
- 验证（2026-12-19）：`pnpm typecheck` 通过；`pnpm build` 通过；Playwright
  `--project=mock` **41 passed**（未修改或跳过任何测试）。

### 打包与发布（2026-12-19）

- 重新构建 PyInstaller sidecar（40.5 MiB / 90 文件）并生成 Windows x64 NSIS 安装包
  `apps/desktop/release/PitchLens-Setup-1.2.0-x64.exe`（141,883,379 B，135.31 MiB，
  SHA-256 `8eefc19985829f31c2b6d9be92906dc7539c82292c938518b7c85cd247f7e929`），
  ProductVersion `1.2.0.0`；未代码签名。
- 同步刷新免安装测试包 `apps/desktop/release-v1.2.0-unpacked/`：`win-unpacked` 162 文件 /
  418,825,270 B（新 `app.asar` `effad8b2…`、新 `PitchLens.exe` `1a597ba9…`、重建 sidecar
  `c5744b5d…`），重新压缩为 `PitchLens-1.2.0-win-x64-unpacked.zip`（181,676,892 B，
  173.26 MiB，SHA-256 `e02784aaf55d53e8a0b04fc65b9491a92e3cf9c4e4d1cd61d073b3220ed544e0`），
  并更新 `unpacked-report.json` 与 `TESTING.txt`；旧版备份在
  `apps/desktop/release-v1.2.0-unpacked.backup-20261217/`。
- 打包验证：sidecar `--check-bundle` 通过（frozen、5 个 Alembic 迁移、229 条国家映射、
  fmsave 0.17.0）；`scripts/verify-sidecar.py` 的 `save.list`/`role.list` 通过且退出码 0；
  `app.asar` 仅含 `dist/**` 与 `package.json`，renderer 资源包含“加权综合评分”等新界面
  文案；fresh-profile 启动冒烟通过（v1.2.0、4 个导航、导入空态、无页面/控制台错误、
  退出后无残留 sidecar）。
- 2026-12-19 已推送 `main` 与 `v1.2.0` tag 到 GitHub，并创建 GitHub Release
  <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.2.0>，上传安装包、
  unpacked ZIP 与 `PitchLens-1.2.0-SHA256SUMS.txt`。安装/卸载/升级流程冒烟与完整真实存档
  packaged E2E 未执行。

### Added（2026-12-17：跨 build 验证继承 + 27.2.0 指定字段 verified）

- 新增字段级验证台账表 `field_verifications`（模型 `FieldVerification`，Alembic 迁移
  `d6a2f7c18e4b`）：记录 `field_key`、`build`、`verification_state`、
  `verification_source`（`fmsave_verified` / `manual_spotcheck` / `inherited_build` /
  `user_override`）、`evidence_ref`、`inherited_from_build`、`field_signature`、
  `updated_at` 与说明；`save_import_id IS NULL` 的行是 build 锚点，其余是每次导入的
  解析结论。迁移会幂等回填已存在的 ready 导入（写入台账行，仅按规则升级的
  `field_quality` 行会追加说明），不删除既有 `field_quality` 行或 27.1.1 的 CA/PA
  人工对拍证据。
- 字段签名 `pitchlens.field_signature.v1`：对规范 JSON 取 SHA-256，包含字段键、
  解析路径（带模型名）、值类型、单位、适配层版本（`ADAPTER_VERSION`，锚点固定在
  采集时的 `2a.1`）与字段映射标识；类型/单位/适配层/映射变化都会使签名失配。
- 跨 build 继承：同 game、来源 build 号更小的最新 `manual_spotcheck` 或
  `fmsave_verified` 锚点，签名一致 → `verified` 且 `verification_source=inherited_build`、
  记录 `inherited_from_build`；签名不一致 → 保持 `unconfirmed` 并写入“字段签名变化，
  需重新对拍”；字段缺失 → `missing`；不适用 → `not_applicable`。`user_override`
  **不参与**继承（待用户确认是否改为参与）。
- build `27.2.0+2531741` 的 8 个用户指定字段设为 `verified`，来源 `user_override`：
  CA（`player.ability.current`）、PA（`player.ability.potential`）、年龄
  （`player.age`）、球员俱乐部名（`player.club_name`）、Player Unique ID
  （`player.unique_id`）、周薪（`player.contract.wage`）、身价
  （`player.contract.value`）、合同开始日期（`player.contract.start`）。说明为
  “用户指定验证，未人工对拍：用户明确要求，无需人工对拍”，**不是** `manual_spotcheck`
  或 `fmsave_verified`，也不代表已完成人工对拍。只对精确匹配的 game+build 生效；其他
  字段（含 `uid`、`name`、`nation_id`、`club_uid` 等 `unconfirmed` 与
  `ability.potential_range_code` 的 `not_applicable`）保持原状态。
- 27.2.0 真实存档探测（只读）：存档 build `27.2.0+2531741`，42579 名球员；8 个目标字段
  均按预期路径/类型可读（非空计数：CA 42579/42579、PA 42579/42579、年龄 42569/42579、
  俱乐部 39738/42579、Unique ID 42573/42579、周薪 40658/42579、身价 32666/42579、
  合同开始日期 41162/42579；null 仍为 missing 占位）。完整探测表、字段签名与回填结果见
  [docs/v1.2.0_build_verification.md](docs/v1.2.0_build_verification.md)。

### Changed

- 球员详情“位置”卡片不再重复显示缺失的原始位置评分（`positions.rating.*`）：详情上方
  的“位置评分”面板已完整展示后端计算的 15 个位置评分，而当前 FM27 存档的原始位置
  评分只有缺失占位。仅隐藏 `status=missing` 的 `rating.*` 行；有值的原始评分、位置
  基础字段、数据质量概览与后端 RPC 载荷不变。详情“缺失字段”列表同样不再重复罗列
  这些 `positions.rating.*`：列表计数只按可见的真实缺失字段显示，真正的缺失（如合同
  到期）仍会列出，并说明原始位置评分由上方计算面板呈现。四态汇总仍按后端字段质量
  计数，这 15 项仍计入 `missing`；不删除字段、不补 0。
- 新增 Playwright mock 回归 `apps/desktop/tests/e2e/profile-position-ratings.spec.ts`：
  在演示库副本中把一名球员的 15 项原始位置评分置空，断言“位置”卡片只剩 4 个基础字段、
  上方计算评分仍有 15 项、缺失字段列表隐藏 15 条原始评分但保留合同到期、四态汇总的
  `missing` 仍为 16；另一用例断言有值的原始评分仍会显示且缺失列表不受影响。
  2026-12-17 复查：`pnpm typecheck`、`pnpm build` 通过，完整
  Playwright `--project=mock` **41 passed**（36 个既有 + 5 个新增，既有测试未删除）。
- 球员详情、数据质量概览下钻、关于页与导出增加来源追溯（文字角标 + tooltip +
  证据引用），不新增第五态；数据质量四态计数逻辑与百分比不变，来源分布
  （`verification_sources`）仅作附加信息。导出在原有列之后追加 `unique_id`、
  `contract_start_date`、8 个 `<字段>_verification_source` 列与
  `field_verification_sources` 汇总列。
- README、关于页说明 `verified` 的四种来源、27.2.0 用户覆盖性质与跨 build 继承规则。

### Security

- 未改动 Electron `webPreferences`（`contextIsolation=true`、`nodeIntegration=false`、
  `sandbox=true`）或 preload 白名单；无新增联网请求；未改动存档只读复制与 SHA-256
  校验流程；未改动解析器语义。

### Tests

- 后端新增 `backend/tests/test_field_verification.py`（14 个用例）；前端新增
  `apps/desktop/tests/e2e/verification-provenance.spec.ts`（3 个用例，合成演示台账夹具，
  非真实证据）与 `apps/desktop/tests/e2e/profile-position-ratings.spec.ts`（2 个用例，
  演示库副本夹具）。
- 2026-12-17 实跑结果：后端 `pytest -q` **178 passed, 3 skipped**（含 4 个性能用例；
  3 个跳过为需要本机真实 27.1.1 存档的可选夹具）；`pnpm typecheck`、`pnpm build` 通过；
  Playwright `--project=mock` **41 passed**（36 个既有 + 5 个新增，既有测试未删除）。
- 回填验证：在本机用户数据库的副本上运行迁移 `d6a2f7c18e4b`，两个 ready 导入的
  `quality_json` 变为 `verified 297 / unconfirmed 17 / missing 0 / not_applicable 23`；
  27.2.0 台账为 `fmsave_verified 60 / user_override 8 / unconfirmed 17 / not_applicable 1`，
  `manual_spotcheck 0`；27.1.1 原有 7 条 `manual_spotcheck` 锚点与人工对拍说明保留。

### 待确认

- `user_override` 是否应参与后续 build 的跨 build 继承：当前按默认策略不参与。

以下功能尚未实现，列入后续计划：

- 自动检测存档变化与增量重导。
- Shortlist UI（后端 API 已存在）。
- Dashboard 概览与球员趋势。
- AI 球探助手。

## [1.2.0] - 2026-12-16

> 2026-12-19：已完成 Scout's Desk 重设计应用、v1.2.0 安装包与 unpacked 测试包构建，并已
> 推送到 GitHub 与创建 GitHub Release（tag `v1.2.0`）。
> 字段证据边界与发布前检查见 [docs/RELEASE_NOTES_v1.2.0.md](docs/RELEASE_NOTES_v1.2.0.md)。

### Added

- Design System V2：集中 semantic tokens（surface / border / text / accent / warning / danger /
  info / 四态 / 数据系列），调整亮暗对比、字号、间距、圆角、焦点态与 220px 桌面侧栏；
  组件、导入页、比较图表与确认 Dialog 共用同一套样式。
- 导入页 V2：头部主操作、当前导入主统计与元数据两行、真实数据质量分布与可点击下钻的
  字段详情（后端 `save.quality_fields`）、普通/实验性导入分区、切换/刷新/加载/空态/错误态。
- 导入记录删除：后端 `save.delete` 事务与前端二次确认 Dialog；删除指定 importId 下的
  player/club/nation 快照与质量行，当前导入先切换到可用替代项，最后一个与运行中的导入
  禁止删除；原 FM 存档不受影响，Shortlist / 比较预设不级联删除。
- 字段扩展：`contract_end_date` 可空列与 Alembic 迁移；合同终止日期、身价原始存储值、
  合同开始日期与周薪的字段质量说明；`transfer_value` 不做静默单位换算。
- 位置评分：Python 后端补齐 15 个位置（GK、SW、DL、DC、DR、DM、ML、MC、MR、AML、AMC、
  AMR、STC、WBL、WBR）的透明属性权重评分，与官方评分和位置熟练度区分；球员详情/比较页
  以“位置评分”面板呈现，missing 不补 0、unconfirmed 保留标记。
- 属性差距哑铃矩阵：替代旧色块热力图，按技术/精神/身体/门将可折叠分组，后端返回每行
  min/max/mean、差距/偏离和排名；1–20 真实属性轴、形状+颜色+文字区分球员与状态。
- 新增 mock 回归：位置评分与差距矩阵、导入页 V2、导入删除、最终图表主题一致性；
  Task 6 最终截图 52 张覆盖四档桌面分辨率与亮暗主题。

### Changed

- 版本号升至 `1.2.0`（`apps/desktop/package.json`，仍由构建期注入，不通过 preload 扩展权限）。
- 雷达图、角色图改用计算后的语义令牌并在主题切换时重绘；ECharts 设置中移除硬编码颜色，
  旧 `HeatmapPanel` / `heat.ts` 删除。
- 导入页、质量卡、记录行、删除确认与基础 Button/Alert 等统一 hover / focus-visible /
  disabled / loading / empty / error 表现；危险按钮文字改用独立 `danger-ink` 令牌保证对比度。
- 发布/使用文档更新为 v1.2.0 真实功能范围与证据边界；2026-12-17 用户回填的 17 人对拍
  已登记为 build-scoped 证据：`contract.wage`、`contract.start`、玩家 `club_name`、玩家
  `unique_id` 各 17/17 一致并在目标 build 升级；fmsave 原始状态继续注明 unconfirmed。
- 年龄对拍 15/17 逐值一致（S01、S09 各差 1）；用户确认差异源于测试存档与游戏存档的
  时间差并接受，同日在目标 build 升级为人工 verified。CSV 保留 2 条“不一致”原始记录。

### Fixed

- 修复旧热力图依赖颜色分档的问题，改为形状、纹理、文字与图例共同编码，missing 不落在 0 轴。
- 修复图表在主题切换后不读取统一语义令牌硬编码颜色的问题。
- 修复暗色主题下旧 `danger-ink` 别名覆盖语义色、危险按钮文字复用强调色专用 `text-inverse`
  的对比度风险。
- 继续保证 missing 不显示 0、N/A 单独处理、CA/PA 上限 200、年龄无固定限制、筛选状态恢复与
  四态徽章测试选择器。

### Security

- Electron 保持 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；
  版本/主题改动未增加 preload 权限。
- 仍为本地优先、不上传、无新增联网请求；只读原存档与 SHA-256 校验语义不变；删除仅作用于
  PitchLens 数据集。
- 不将缺人工证据的字段升级为 verified；仅目标 build `27.1.1+2511875` 的已确认字段沿用
  证据，其他 build 不继承；年龄按用户审核接受的时间差口径升级，不宣称数值 17/17 全等。

### Tests

- `pnpm typecheck`、`pnpm build` 通过。
- Playwright `--project=mock` **36 passed**（无删除既有测试；新增最终图表主题一致性用例）。
- 后端 `pytest -q` **164 passed, 3 skipped**（含 2026-12-17 人工对拍升级后的字段验证）。
- Task 6 截图脚本通过：52 张亮/暗与四分辨率截图，并断言页面无水平溢出。

### Known limitations

- 2026-12-17 的 17 人对拍升级 `contract.start`、`contract.wage`、玩家 `club_name`、玩家
  `unique_id` 与 `age`（限目标 build）。年龄为 15/17 逐值一致，另 2 例经用户确认为存档
  时间差并接受；结论不宣称年龄在所有存档时点都相同。原始 85 行证据见
  `docs/audits/v1.2.0_manual_validation.csv`。
- `transfer_value` 展示存档原始存储单位（未转换），不是经过游戏内货币换算后的值。
- 自动存档检测、Shortlist UI、Dashboard、AI 球探助手、移动端适配未实现；位置评分为
  PitchLens 编辑权重，不是官方评分。

## [1.1.0] - 2026-12-14

### Added

- 新增设置页，支持亮色 / 暗色 / 跟随系统三种主题模式；主题偏好持久化，并在 React 挂载前
  应用首屏主题以避免闪烁；跟随系统模式下实时响应 Windows 主题变化。
- 侧栏版本号改为动态读取 `apps/desktop/package.json`（单一来源），由 Vite 构建期注入，
  界面显示 `v1.1.0`。
- 球员库 CA/PA 上限提升至 200，界面输入与 IPC 校验同步支持 200。
- 年龄筛选移除固定上下限，支持任意非负整数，留空表示不限。
- 球员库的筛选、分页、排序与隐藏列状态在进入球员详情并返回后恢复。
- 新增主题、版本号、CA/PA、年龄筛选与球员库状态恢复的回归测试。

### Changed

- 全应用 UI 去 AI 味重构，收敛视觉风格与文案。
- 引入语义化设计 token，重做基础组件与语义化图标。
- 导入存档页工作台化改造。
- 雷达图、热力图等图表适配亮色与暗色主题。
- 数据质量四态（`verified / unconfirmed / missing / not_applicable`）采用不依赖颜色的
  形状与文字编码。

### Fixed

- 修复进入球员详情再返回后球员库筛选条件丢失的问题。
- 修复左下角显示任务号/调试标签的问题，并显示 `package.json` 版本号。
- 修复 CA/PA 上限受限、无法输入或筛选 200 的问题。
- 修复年龄筛选存在固定上下限的问题。

### Security

- Electron BrowserWindow 保持 `contextIsolation=true`、`nodeIntegration=false`、
  `sandbox=true`。
- 本地优先、不上传、只读存档的语义未变。
- 版本号通过构建期注入 Renderer，未扩大 preload 或渲染器权限。

### Tests

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- Playwright mock 项目 **29 passed**，包含主题、版本号、CA/PA、年龄筛选、球员库状态恢复与
  安全隔离回归测试。
- 后端 130+ 基线未改动（本次未修改后端代码）。

## [1.0.0] - 2026-12-05

> 仓库标签 `v1.0.0` 为轻量标签，指向提交 `df13c8e`（2026-12-05），与 `1.0.0-rc2` 为同一提交。
> 本条目据现有 git tag、`RELEASE_NOTES.md` 与下方 rc2/rc1 历史条目整理。

### Added

- 手动导入 FM27 存档：复制副本后解析，SHA-256 幂等去重，支持阶段进度、取消、失败回滚与
  实验性 build 提示。
- 球员库：服务端分页与筛选（关键词、俱乐部、国籍、年龄、CA/PA、位置/位置组）、多列排序、
  球员档案（52 项属性 + CA/PA + 位置 + 合同）与字段级质量状态。
- 球员比较：2–6 人并排，雷达图与 11 档发散色阶热力图，可切换/自定义权重、角色评分与
  比较方案保存/加载。
- CSV / XLSX 导出：导出当前筛选结果。
- 数据质量：逐字段 `verified / unconfirmed / missing / not_applicable` 四态；86 行字段注册
  口径与 337 行全量证据口径分别展示；国家名外部映射与 `not_applicable` 历史条目处理。
- Windows x64 发布：PyInstaller onedir sidecar、electron-builder NSIS 安装包与安装后
  E2E 验收测试。

### Fixed

- 修复打包态中文/空格路径导入失败：sidecar stdio 显式使用 UTF-8 读写，不依赖平台 locale。
- 无法解码的路径返回明确中文错误，不崩溃、不回显 traceback。

### Tests

- 据 `RELEASE_NOTES.md`：后端 `pytest -q` **134 passed**；Playwright mock **21 passed**；
  Playwright real **3 passed**；安装后 packaged E2E 全流程与编码用例通过。

## [1.0.0-rc2] - 2026-12-05

### 修复

- **打包态中文/空格路径导入失败**：sidecar 的 NDJSON 读写不再依赖
  `sys.stdin.encoding` / `sys.stdout.encoding` 或平台 locale，改为显式 UTF-8 二进制缓冲区；
  启动时把 stdio 重配为 `utf-8`。修复 `unable to parse raw data as a unicode string`，
  支持中文文件名、中文目录与空格路径（见 `docs/DEVIATIONS.md` §17）。
- 非法 UTF-8 帧与无法解码的路径返回明确中文错误
  `存档路径包含无法识别的字符，请将存档复制到英文路径后重试`，不崩溃、不回显 traceback。

### 测试

- 新增 `backend/tests/test_stdio_encoding.py`（模拟 gbk/surrogateescape 管道）。
- 安装版验收补充原路径与中文副本导入、原存档 SHA256 不变检查。
- 文档补充 sidecar stdio 硬约束、中文路径支持说明与故障排查指引。

## [1.0.0-rc1] - 2026-12-05

### 新增

- **存档导入**：手动选择 FM27 存档，复制副本并按 `fmsave 0.17.0` 解析；SHA-256 幂等去重；
  阶段进度、取消、失败回滚；实验性 build 提示。
- **球员库**：服务端分页与筛选（关键词、俱乐部、国籍、年龄、CA/PA、位置/位置组）、
  多列排序、球员档案（52 项属性 + CA/PA + 位置 + 合同），字段级质量状态。
- **比较页**：2–6 人并排，雷达图与 11 档发散色阶热力图、可切换/自定义权重、
  角色评分、缺失与未验证字段标记。
- **比较方案**：保存/加载/删除方案（球员组合 + 权重 + 可选角色与导入上下文）。
- **导出**：当前筛选结果导出 CSV / XLSX（42,347 行约数秒）。
- **数据质量**：逐字段 `verified / unconfirmed / missing / not_applicable` 四态；
  86 行字段注册口径与 337 行全量证据口径分别展示；国家名外部映射与 `not_applicable` 历史条目处理。
- **UI**：Task 3C 统一 design token、11 档热力色阶、组件级与状态级截图基线（133 张，仅存于 git）。

### 打包与发布

- PyInstaller **onedir** sidecar（约 40.5 MB），随包 `nation_name_map.csv`、
  `alembic.ini` + 迁移脚本；启动时自动迁移；stdout 仅协议消息。
- electron-builder **NSIS** Windows x64 安装包（appId `com.pitchlens.desktop`），
  自带 Electron 与 Python 运行时，用户无需安装 Python/Node.js。
- 安装包排除 `docs/`、`backend/var/`、`backend/tests/`、开发依赖与用户数据。
- 生成应用图标（原创，不含 FM 素材）、`NOTICE`、依赖许可证清单
  [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)、README/开发/API/数据字典/限制文档。
- 新增打包后验收测试 `apps/desktop/tests/e2e/packaged.spec.ts`，在安装后的 exe 上跑完整流程。

### 修复

- 修正 `docs/rpc_contract.md` 中过期的质量计数（86 行 62/23/0/1；337 行 291/23/0/23）。

### 已知限制

见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)：仅 Windows x64；实验性 build
`27.1.1+2511875`；CA/PA 仅该 build 人工验证；22 个历史国家 `not_applicable`；
无自动存档检测、无 Shortlist UI、无 Dashboard（均曾计划在 v1.1 实现，当前仍未实现）。
