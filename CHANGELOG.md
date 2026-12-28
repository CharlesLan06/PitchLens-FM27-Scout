# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与
[语义化版本](https://semver.org/lang/zh-CN/)。版本历史与日期以仓库现有 git 记录和发布文档为准。

## [1.3.1] - 2026-12-28

> 正式版：在 v1.3.0 基础上新增“我的俱乐部”多战术槽位、球员详情队内地位/合同类型解码与
> 身价状态语义化（非卖品 / 未评估 / 0）。完整发布说明与产物哈希见
> [docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md)。

### Added（我的俱乐部多战术槽位）

- 每个导入最多保存 5 个独立战术槽位（`MAX_TACTIC_SLOTS = 5`、名称最长 24 字符）：
  切换、重命名、新增（默认 4-2-3-1 DM Wide 并自动排阵）、复制当前槽位（命名如
  `阵型 2 副本`，重名追加序号）、删除（至少保留 1 个，删除当前槽位后回退到相邻槽位）；
  每个槽位独立保存阵型、首发、职责与有球/无球阶段，切换槽位互不影响。
- 状态持久化到 `localStorage`（`pitchlens.myclub.v1:{importId}`）新增 `slots` 与
  `activeSlotId` 并保留 v1 旧字段镜像；读取 v1.3.0 单槽位旧状态时自动迁移为第一个槽位
  （`阵型 1`），活动槽位无效时回退到首个槽位；空名称失焦时恢复默认名。
- 战术板新增“战术槽位”区：槽位卡片显示迷你球场、名称、阵型、综合契合、已排人数与阶段；
  新增 `PlusIcon` / `CopyIcon` 与 `tactic-slot-*` 测试标识。
- 测试：`apps/desktop/tests/e2e/my-club.spec.ts` 新增 2 条用例（多槽位独立性、上限、
  删除回退、重命名与重载恢复；v1.3.0 单槽位旧状态迁移）。

### Added（合同编码值与身价状态）

- 后端：`ContractSchema` 与 fmsave 适配器持久化身价状态 `value_state`
  （`ok` / `unset` / `placeholder` / `zero`）；`player.get` 的 `contract.value` 附带
  `value_state` 字段级说明（`FieldValue.value_state`）。
- 哨兵身价状态（`placeholder` = 存档 300,000,000 占位值，代表非卖品；`unset` 未评估；
  `zero` 存储 0）在 `player.get` 中不再按 `missing` 处理：保留导入时字段质量状态（若原状态
  为 `missing` 则用 `unconfirmed`），并附对应说明文字（`VALUE_STATE_NOTES`）。
- 前端：`SQUAD_STATUS_LABELS`、`CONTRACT_KIND_LABELS`、`formatCodedValue` 解码
  `contract.squad_status` / `contract.kind`，不再显示 `[object Object]`；未知代码显示
  `未知（代码 N）`，旧字符串值直通，空值显示 `—`。`contractValueText` 将 `placeholder` /
  `unset` / `zero` 分别显示为 `非卖品` / `未评估` / `0`，`ok` 仍按 v1.3.0 的万/亿简写；
  非卖品不显示 3 亿，哨兵状态不出现在“缺失字段”列表。
- 演示库：`scripts/seed_demo_db.py` 的 Demo Striker（900002）改为非卖品占位合同
  （`value=None, value_state="placeholder"`、`squad_status` / `kind` 为 coded 对象）；
  真实存档验证（2028-02-24，42,491 名球员）：`ok` 33,007、`placeholder` 1,113、
  `zero` 7,561、`unset` 280、无合同 530；Lamine Yamal 显示「明星球员 / 全职合同 / 非卖品」。
- 测试：后端 `test_adapter.py` 新增 1 条（四种 `value_state` 与 coded 合同值），
  `test_player_detail.py` 新增 1 条（coded 对象、`placeholder` 状态与说明、缺失列表）；
  `apps/desktop/tests/e2e/profile.spec.ts` 新增 3 条（coded 解码、哨兵身价文本、Demo Striker
  合同行）。
- 文档：`docs/API.md` 更新版本行与 `player.get` 的 `contract.value` 说明。

### Changed

- `.gitignore` 增加本地实验通道忽略规则（`/scripts/experimental-*.ps1`、
  `/*实验版*.bat`、`/var/experimental/`），避免本地实验启动脚本与隔离数据被提交或上传。
- Electron 主进程支持 `PITCHLENS_EXPERIMENTAL=1`：窗口标题显示「PitchLens 实验版」并记录
  启动日志；默认构建行为不变。
- 版本：`apps/desktop/package.json` 升至 `1.3.1`；RPC 方法数仍为 24，schema head 仍为
  `d6a2f7c18e4b`，无数据库迁移。
- 测试：修正 `verification-provenance.spec.ts` 质量明细分页用例的加载等待（先等待第 1 页
  加载完成再翻页，避免因加载竞态跳过含 `user_override` 的第 1 页）；仅提高测试稳定性，
  不改产品代码。

### 打包与发布准备（2026-12-28）

- 后端源码有改动，重新构建 PyInstaller onedir sidecar（`scripts/build-sidecar.ps1`，
  `--check-bundle`：frozen、5 个 Alembic 迁移、229 条国家映射、fmsave 0.17.0）。
- 生成 Windows x64 正式版产物（均未签名，位于 gitignored 的
  `apps/desktop/release-v1.3.1/`）：
  - NSIS 安装包 `PitchLens-Setup-1.3.1-x64.exe`：141,935,453 B（135.36 MiB），
    SHA-256 `79ab54d69eb29d695ff807c9aaddfde494561c0ab621cb82e601b015122e8349`；
  - 免安装包 `PitchLens-1.3.1-win-x64-unpacked.zip`：181,732,161 B（173.31 MiB），
    SHA-256 `e00bd8c6be832e528e9c1b4cbb4f39e98cb94da966812325f7352664d067e3c7`；
  - `win-unpacked/` 162 文件 / 418,947,512 B（已移除 NSIS 阶段生成的
    `resources/elevate.exe`）：`PitchLens.exe` `6038cbfd…`（ProductVersion
    1.3.1.0 / FileVersion 1.3.1）、`app.asar`
    `cb3f25dd…`（内嵌版本 1.3.1，仅含 `dist/**` 与 `package.json`）、sidecar exe
    `29092dcc…`；
  - 同步写入 `TESTING.txt`、`unpacked-report.json`、`SHA256SUMS.txt`、`release-report.json`
    与一键启动脚本 `启动 PitchLens v1.3.1.bat`；v1.3.0 及更早产物保留在原目录。
- 验证（2026-12-28）：`pnpm typecheck`、`pnpm build` 通过；Playwright `--project=mock`
  **51 passed**（2.6m）；后端非性能用例 **187 passed, 3 skipped**（18.27s，
  `tests/test_performance.py` 未复跑）；打包 sidecar `verify-sidecar.py` 退出码 0
  （save.list / role.list 成功，fresh DB 迁移可读）；unpacked 启动冒烟通过（版本号 v1.3.1、
  5 导航、Demo Anchor 9025万、Demo Striker 明星球员 / 全职合同 / 非卖品、无
  [object Object]、零控制台/页面错误、无新增残留 sidecar）；ZIP 完整性校验通过（169 条目，
  解压 162 文件 / 418,947,512 B，无 elevate.exe，关键文件哈希一致）。
- 2026-12-28 已推送 `main` 与 tag `v1.3.1`（提交 `a5749c0`）到 GitHub，并创建 GitHub Release
  <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.1>，上传安装包、
  免安装 ZIP 与 `PitchLens-1.3.1-SHA256SUMS.txt`。未执行：代码签名、安装/卸载/升级流程
  冒烟与完整真实存档 packaged E2E。详细说明见
  [docs/RELEASE_NOTES_v1.3.1.md](docs/RELEASE_NOTES_v1.3.1.md)。

## [1.3.0] - 2026-12-23

> 正式版：整合 v1.3.0-beta.1（“我的俱乐部”战术室）与 v1.3.0-beta.2（球员详情属性配色），
> 并新增球员详情身价按万/亿数量级简写显示。完整发布说明与产物哈希见
> [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md)。

### Added（我的俱乐部战术室 · 自 v1.3.0-beta.1）

- 桌面端新增“我的俱乐部”页面（`src/pages/MyClubPage.tsx`，侧边栏 `nav-club`）：按简称、
  全称或部分名称检索当前导入快照中的俱乐部，或用俱乐部建议直接进入战术室；多家匹配显示列表。
- 后端新增只读 `tactics.catalog`、`club.search`、`club.squad`（RPC 21 → 24 个方法）与
  `engines/tactics_scoring.py`：15 个存档位置（14 个在 FM26/27 阵型中出场，`SW` 为旧版参考）、
  40 项有球 + 39 项无球 = 79 项阶段职责、30 套阵型（12 套 FM26/27 预设 + 18 套经典/扩展），
  槽位按阵型形态过滤可选职责；位置契合优先读取存档熟练度（1–20），缺失时回退编辑位置评分
  并标注来源；职责契合为 PitchLens 编辑属性权重评分，不是 FM 官方职责评分；缺失属性按可用
  权重折算、不补 0；综合契合 = 60% 位置 + 20% 有球职责 + 20% 无球职责。
- 战术板、阵型库弹窗、右侧检视面板、完整阵容表与“FM 位置与职责手册”：支持切换 30 套阵型
  （按“同槽位 → 同线同侧 → 同线 → 相邻线”保留落位）、有球/无球职责切换与候选球员换人/互换、
  移出/清空、自动排阵（匈牙利算法最大权匹配）、位置组/未上场筛选；本机 `localStorage`
  （`pitchlens.myclub.v1:{importId}`）按导入保存俱乐部、阵型、首发与阶段并在返回/重启后恢复。
- 新增 IPC/类型/校验：`shared/types.ts`、`shared/ipc.ts`、`electron/ipc.ts`、
  `electron/preload.ts` 与 `src/lib/api.ts` 暴露 `tactics.catalog`、`club.search`、
  `club.squad`；preload 白名单与 `security.spec.ts` 同步，安全隔离配置不变。
- 测试：`backend/tests/test_tactics.py` 11 条、`apps/desktop/tests/e2e/my-club.spec.ts` 2 条。
- 另修复打包渲染层既有 CSP 问题：内联主题初始化脚本移入 `src/main.tsx` 主 bundle，
  不放松生产 CSP。详见 [1.3.0-beta.1] 小节。

### Added（球员详情属性配色 · 自 v1.3.0-beta.2）

- 球员详情页 52 项属性按游戏内 1–20 属性配色着色：`15–20` 绿色（优秀，
  `--color-attr-elite`）、`10–14` 黄色（良好，`--color-attr-good`）、`5–9` 白色（一般，
  `--color-attr-average`）、`1–4` 灰色（较低，`--color-attr-low`）；深色与浅色主题各一套
  令牌（`apps/desktop/src/styles/tokens.css`）。
- 属性区标题下新增“数值配色（同游戏）”图例（四档区间、颜色与中文含义，并注明未确认/缺失
  仍按状态着色）；属性数值带 `data-testid="attr-value-<属性>"` 与
  `data-tone="elite|good|average|low"`（仅已验证数值）。四态语义保持不变：`unconfirmed`
  仍为状态黄，`missing` / `not_applicable` 仍为占位灰且不写入 `data-tone`。
- 测试：`apps/desktop/tests/e2e/profile.spec.ts` 新增 1 条用例
  “attribute values use the game colour tiers”。详见 [1.3.0-beta.2] 小节。

### Changed（球员详情身价显示 · 2026-12-23）

- 球员详情「合同」卡片中的身价（`contract.value`）在字段有值时按中文数量级简写显示：
  `10000000 → 1000万`、`120000000 → 1.2亿`、`90250100 → 9025万`，最多保留 1 位小数
  （四舍五入，如 125000000 → `1.3亿`），不足 1 万保持原整数（如 `9659`）；`missing` /
  `not_applicable` 仍按四态显示 `—` / `N/A`；字段状态徽章、来源标签与提示（tooltip）
  保持不变。
- `apps/desktop/shared/labels.ts` 新增 `formatCompactAmount`（基于
  `Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 })`）；
  仅改渲染层与共享格式化函数（`PlayerProfilePage.tsx`、`shared/labels.ts`）：新增
  `contractFieldText` 与 `FieldRow` 可选 `displayText` 覆盖显示文本，并为合同各行添加
  `data-testid="contract-row-<字段>"`。周薪等其他合同字段、后端 RPC 载荷与导出列
  （`contract_transfer_value_raw`）均未改动，仍保留存档原始存储值，不做货币换算；`万` /
  `亿` 只是数量级缩写，不代表已换算为游戏内货币。
- 测试：`apps/desktop/tests/e2e/profile.spec.ts` 新增 2 条用例：
  “market value uses 万/亿 units while other contract figures stay raw”（演示球员 900001
  原始值 90,250,100 显示为 `9025万`，`unconfirmed` 状态保持、不包含原始数字；周薪仍显示
  `8001`；无合同球员仍显示“合同信息未发布”）与“compact amount formatting switches from
  plain to 万 and 亿”（`9659`、`1万`、`1000万`、`1亿`、`1.2亿`、`2.9亿` 阈值）。
- 版本：`apps/desktop/package.json` 保持 `1.3.0`（2026-12-23 重新构建）。

### 打包与发布准备（2026-12-23）

- 复用与 v1.3.0-beta.1 / beta.2 相同的 PyInstaller onedir sidecar（后端源码未改动，exe 哈希
  `efb29547…` 一致）；`--check-bundle` 通过（frozen、5 个 Alembic 迁移、229 条国家映射、
  fmsave 0.17.0），schema head 仍为 `d6a2f7c18e4b`，无新迁移。
- 重新生成 Windows x64 正式版产物（均未签名，位于 gitignored 的
  `apps/desktop/release-v1.3.0/`，替换 2026-12-22 首次构建的旧产物）：
  - NSIS 安装包 `PitchLens-Setup-1.3.0-x64.exe`：141,931,678 B（135.36 MiB），
    SHA-256 `ef8c7c8b9cd1a731e6fbd4aafa33e8a42445655734cb4fda5e685c8944315c5a`；
  - 免安装包 `PitchLens-1.3.0-win-x64-unpacked.zip`：181,731,166 B（173.31 MiB），
    SHA-256 `e2ce588b603eaef193e5fbd403778927eb677b818cf0b1218d5f3a00daad04b4`；
  - `win-unpacked/` 162 文件 / 418,936,156 B（已移除 NSIS 阶段生成的
    `resources/elevate.exe`）：`PitchLens.exe` `a84bd398…`（ProductVersion 1.3.0.0 /
    FileVersion 1.3.0）、`app.asar` `2e4acedc…`（内嵌版本 1.3.0，仅含 `dist/**` 与
    `package.json`）、sidecar exe `efb29547…`；
  - 同步写入 `TESTING.txt`、`unpacked-report.json`、`SHA256SUMS.txt`、`release-report.json`
    与一键启动脚本 `启动 PitchLens v1.3.0.bat`；v1.2.0 与两个测试版产物保留在原目录。
- 验证（2026-12-23）：`pnpm typecheck`、`pnpm build` 通过；Playwright `--project=mock`
  **46 passed**（2.8m；44 条既有 + 身价万/亿显示与纯格式化阈值用例各 1 条）；后端非性能用例
  **185 passed, 3 skipped**（2026-12-22 复跑，后端自 v1.3.0-beta.1 未改动，
  `tests/test_performance.py` 未复跑）；打包 sidecar `verify-sidecar.py` 退出码 0；
  unpacked 启动与身价显示冒烟通过（版本号 `v1.3.0`、5 导航、球员 900001 身价显示 `9025万`
  且状态仍为 `unconfirmed`、不泄露原始数字、周薪保持 `8001`、属性配色图例可见、无控制台/
  页面错误、退出后无新增残留 sidecar）；ZIP 完整性（169 条目，解压 162 文件哈希一致、无
  `elevate.exe`）与 `app.asar` 内容检查通过（renderer 含 `notation:"compact"` 与
  `maximumFractionDigits:1`，不含 `****万`）。
- 2026-12-23 已推送 `main` 与 tag `v1.3.0`（提交 `a13adf2`）到 GitHub，并创建 GitHub Release
  <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.0>，上传安装包、
  免安装 ZIP 与 `PitchLens-1.3.0-SHA256SUMS.txt`。此前 2026-12-22 首次上传的旧构建已按维护者
  要求全部撤回。未执行：代码签名、安装/卸载/升级流程冒烟与完整真实存档 packaged E2E。
  详细说明见 [docs/RELEASE_NOTES_v1.3.0.md](docs/RELEASE_NOTES_v1.3.0.md)。

## [1.3.0-beta.2] - 2026-12-22

### Added（球员详情属性配色 · 测试版）

- 球员详情页 52 项属性按游戏内 1–20 属性配色着色：`15–20` 绿色（优秀，`--color-attr-elite`）、
  `10–14` 黄色（良好，`--color-attr-good`）、`5–9` 白色（一般，`--color-attr-average`）、
  `1–4` 灰色（较低，`--color-attr-low`）；深色与浅色主题各一套令牌
  （`apps/desktop/src/styles/tokens.css`）。
- 属性区标题下新增“数值配色（同游戏）”图例（四档区间、颜色与中文含义，并注明未确认/缺失
  仍按状态着色）；属性数值带 `data-testid="attr-value-<属性>"` 与
  `data-tone="elite|good|average|low"`（仅已验证数值）。
- 四态语义保持不变：`unconfirmed` 仍使用状态黄，`missing` / `not_applicable` 仍为
  占位灰（`—` / `N/A`）且不写入 `data-tone`；颜色不是唯一线索（数值与图例同时在）。
- 仅改渲染层（`PlayerProfilePage.tsx` 与 `tokens.css`）；后端、Electron main/preload、
  IPC/RPC 契约（仍为 24 个方法）、数据库迁移均未改动。
- 测试：`apps/desktop/tests/e2e/profile.spec.ts` 新增 1 条用例
  “attribute values use the game colour tiers”（覆盖 `good` / `elite` / `average`
  与缺失值不带 `data-tone`）。
- 版本：`apps/desktop/package.json` 升至 `1.3.0-beta.2`。

### 打包与发布（2026-12-22）

- 复用与 v1.3.0-beta.1 相同的 PyInstaller onedir sidecar（后端源码自 v1.3.0-beta.1 打包后
  未改动，exe 哈希 `efb29547…` 一致）；`--check-bundle` 通过（frozen、5 个 Alembic 迁移、
  229 条国家映射、fmsave 0.17.0），schema head 仍为 `d6a2f7c18e4b`，无新迁移。
- 生成 Windows x64 测试版产物（均未签名，位于 `apps/desktop/release-v1.3.0-beta.2/`）：
  - NSIS 安装包 `PitchLens-Setup-1.3.0-beta.2-x64.exe`：141,931,542 B（135.36 MiB），
    SHA-256 `0ddf4d8576f58b65f138458cda7a4ca32cad8c8e6c5a85c5fb8a27e2e9256ea3`；
  - 免安装测试包 `PitchLens-1.3.0-beta.2-win-x64-unpacked.zip`：181,730,770 B
    （173.31 MiB），SHA-256 `d0e736a8034e804ee490fa4f888b062f61250a391e59ec2a0c59eceb12c1969b`；
  - `win-unpacked/` 162 文件 / 418,935,776 B（已移除 NSIS 阶段生成的
    `resources/elevate.exe`）：`PitchLens.exe` `31d0800f…`（ProductVersion 1.3.0.0 /
    FileVersion 1.3.0-beta.2）、`app.asar` `2c19085a…`（内嵌版本 1.3.0-beta.2，仅含
    `dist/**` 与 `package.json`）、sidecar exe `efb29547…`；
  - 同步写入 `TESTING.txt`、`unpacked-report.json`、`SHA256SUMS.txt` 与一键启动脚本
    `启动 PitchLens v1.3.0-beta.2 测试版.bat`；v1.3.0-beta.1 产物保留在原目录。
- 验证（2026-12-22）：`pnpm typecheck`、`pnpm build` 通过；Playwright `--project=mock`
  **44 passed**（3.3m；43 条既有 + 属性配色档位 1 条）；后端非性能用例 185 passed, 3 skipped，
  `test_performance.py` 3 passed / 1 failed（`test_filtered_search_under_300ms` 约
  317–390 ms，略超 300 ms 阈值，后端未改动，属环境性能波动）；打包 sidecar
  `verify-sidecar.py` 退出码 0；fresh-profile 启动冒烟（版本号 `v1.3.0-beta.2`、5 导航、
  无控制台/页面错误、退出后无残留 sidecar）与打包版属性配色冒烟（图例、`data-tone`、亮/暗
  主题色值）通过；ZIP 完整性与关键文件哈希一致；`app.asar` 仅含 `dist/**` 与
  `package.json`，`dist/renderer/index.html` 无内联脚本。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E、`git push` 与
  GitHub Release。

## [1.3.0-beta.1] - 2026-12-21

### Added（我的俱乐部：球队战术实验，测试版）

- 桌面端新增“我的俱乐部”页面（`src/pages/MyClubPage.tsx`，侧边栏 `nav-club`，默认位于
  「球员库」与「球员比较」之间）：输入俱乐部全称、简称或部分名称检索当前导入快照，或点击
  当前存档中的俱乐部建议；单家匹配直接进入战术室，多家匹配显示列表。未找到时给出明确说明。
- 后端新增只读战术目录 `tactics.catalog`：15 个存档位置（`GK, DL, DC, DR, WBL, WBR, DM, ML,
  MC, MR, AML, AMC, AMR, STC` 共 14 个在 FM26/27 阵型中出场，`SW` 清道夫保留为旧版参考）、
  **40 项有球职责 + 39 项无球职责 = 79 项阶段职责**（FM26/27 已取消防守/策应/进攻三职责），
  以及 **30 套阵型**（12 套 FM26/27 预设，坐标取自公开阵型索引 + 18 套经典与扩展形态）；
  每个槽位按阵型形态过滤可选职责（双后腰、双前腰、双前锋、三中卫外侧中卫、左右路限制）。
- 后端新增只读 `club.search`（按简称/全称匹配与排序，空查询返回人数较多的俱乐部）与
  `club.squad`（返回俱乐部信息与每名球员的 15 位置契合、79 职责契合、CA/PA、国籍与合同
  到期日）；无存档位置评分时以 `warnings` 说明已回退编辑评分。共新增 3 个 RPC 方法
  （21 → 24）。
- 位置与职责评分（`engines/tactics_scoring.py`）：位置契合优先读取存档
  `positions_json.ratings`（1–20，source=`save_position_rating`），缺失时回退到既有编辑位置
  评分（source=`editorial_position_score`）并标注“回退”；职责契合由既有位置/角色画像混合出
  编辑属性权重，输出 0–20 / 0–100、覆盖率、缺失与未确认计数；缺失属性按可用权重折算、不补 0。
  综合契合 = 60% 位置 + 20% 有球职责 + 20% 无球职责（可用权重重新归一）。
- 战术板（`components/club/TacticsPitch.tsx`）：亮/暗主题下均保持深绿球场与割草条纹、
  球场标线、阵型名水印与阶段水印；位置卡显示位置代码、中文位置名、综合契合、球员名与当前
  阶段职责短名；空位可点击安排；选中态、键盘焦点与 ARIA 标签完整。
- 阵型库弹窗：按“FM26/27 预设阵型（12）”与“经典与扩展阵型（18）”分组，每套带迷你球场
  缩略图；支持 Escape/遮罩关闭。切换阵型时按“同槽位 → 同线同侧 → 同线 → 相邻线（同侧优先）”
  保留球员落位（如 4-2-3-1 → 3-2-4-1 可保留 10/11 人），职责仅在仍被新位置允许时保留。
- 编辑交互：右侧检视面板可切换有球/无球职责并查看中文说明、标签、候选球员（按综合契合
  排序、可搜索），点击已在场球员与当前槽位互换并提示；支持移出球员、清空阵容与“自动排阵”
  （TS 实现矩形匈牙利最大权匹配）；下方完整阵容表支持门将/后卫/中场/前锋/未上场筛选，并可
  把未上场球员放入当前选中位置。
- 参考手册（`components/club/RoleReference.tsx`）：列出全部 15 个位置与 79 项阶段职责的
  中英文名、说明、标签、可担任槽位与数量统计；明确标注编辑内容与 FM26/27 无三职责。
- 本机状态：按导入 ID 在 `localStorage`（`pitchlens.myclub.v1:{importId}`）保存俱乐部、阵型、
  首发与阶段；切换页面或刷新后恢复，并通过 `restoreLineup` 校验球员仍在阵容中、职责仍合法。
- IPC / 类型 / 校验：`shared/types.ts`、`shared/ipc.ts`（zod schema）、`electron/ipc.ts`、
  `electron/preload.ts` 与 `src/lib/api.ts` 增加 `tactics.catalog`、`club.search`、`club.squad`；
  preload 白名单与 `security.spec.ts` 同步；安全隔离配置未变。
- 测试：`backend/tests/test_tactics.py` 11 条；`apps/desktop/tests/e2e/my-club.spec.ts` 2 条；
  `apps/desktop/tests/e2e/security.spec.ts` 期望的桥接键加入 `tactics` 与 `club`。
- 版本：`apps/desktop/package.json` 升至 `1.3.0-beta.1`。

### 打包与发布（2026-12-21）

- 重建 PyInstaller onedir sidecar（40.6 MiB / 90 文件，exe 11.7 MiB，耗时 68.4s），
  `--check-bundle` 通过（frozen、5 个 Alembic 迁移、229 条国家映射、fmsave 0.17.0）；
  schema head 仍为 `d6a2f7c18e4b`，无新迁移。
- 修复打包渲染层既有 CSP 问题：`src/index.html` 的内联主题初始化脚本在
  `script-src 'self'` 下会被拦截；现将主题初始化移入 `src/main.tsx` 主 bundle，
  不放松生产 CSP，打包版控制台无 CSP 错误。
- 生成 Windows x64 测试版产物（均未签名，位于 `apps/desktop/release-v1.3.0-beta.1/`）：
  - NSIS 安装包 `PitchLens-Setup-1.3.0-beta.1-x64.exe`：141,931,054 B（135.36 MiB），
    SHA-256 `a2a3022ba470bff757348d84c9cf43d8485de02129b1a1764ea791366057d220`；
  - 免安装测试包 `PitchLens-1.3.0-beta.1-win-x64-unpacked.zip`：181,729,049 B
    （173.31 MiB），SHA-256 `f3c0f469f787a4329b3ef16f77529ba4e1317fb2a0e3beb29c805c2f3a33cc16`；
  - `win-unpacked/` 162 文件 / 418,934,224 B（已移除 NSIS 阶段生成的
    `resources/elevate.exe`）：`PitchLens.exe` `bf8ce575…`（ProductVersion 1.3.0.0 /
    FileVersion 1.3.0-beta.1）、`app.asar` `dcc16211…`、sidecar exe `efb29547…`；
  - 同步写入 `TESTING.txt`、`unpacked-report.json`、`SHA256SUMS.txt` 与一键启动脚本
    `启动 PitchLens v1.3.0 测试版.bat`。
- 打包验证：`verify-sidecar.py` 对打包 sidecar 退出码 0（`save.list`/`role.list` 成功、
  stdout 仅协议消息）；fresh-profile 启动冒烟通过（版本号 `v1.3.0-beta.1`、5 个导航、
  导入空态、无页面/控制台错误、退出后无残留 sidecar）；打包版“我的俱乐部”冒烟通过
  （真实存档缓存副本：阿斯顿维拉自动排阵 11/11、综合 17.74，切换 3-2-4-1 保留 10 人，
  阵型库 30 套，手册 15 位置与 40/39 职责，1440×900 无水平溢出，无错误、无残留 sidecar）；
  ZIP 完整性与关键文件哈希一致。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E、`git push` 与
  GitHub Release。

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
