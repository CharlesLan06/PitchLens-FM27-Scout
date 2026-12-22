# PitchLens v1.3.0-beta.1 测试版发布说明

> **状态**：`BETA`（本地测试版，2026-12-21）：源码验证、Windows x64 打包与 unpacked 启动
> 冒烟已完成；**未代码签名，未推送 GitHub，未创建 GitHub Release**。本文件记录测试版的真实
> 功能范围、验证结果与产物数值。

- **版本**：`1.3.0-beta.1`（`apps/desktop/package.json`，构建期注入 Renderer 与安装包）
- **平台**：Windows 11 x64
- **基线**：v1.2.0（Scout's Desk 界面与导入页 V2 等）
- **性质**：测试版 / 实验性功能；无官方授权或背书

## 如何启动实验版本

### 方式一：免安装测试包（推荐）

无需安装 Python、Node.js 或 pnpm，整个文件夹保持在一起即可：

```powershell
# 在仓库根目录直接启动免安装测试版
Start-Process -FilePath "apps\desktop\release-v1.3.0-beta.1\win-unpacked\PitchLens.exe"
```

也可以把 `apps\desktop\release-v1.3.0-beta.1\PitchLens-1.3.0-beta.1-win-x64-unpacked.zip`
完整解压到任意目录，再运行其中的 `win-unpacked\PitchLens.exe`。

### 方式二：NSIS 安装包

```powershell
Start-Process -FilePath "apps\desktop\release-v1.3.0-beta.1\PitchLens-Setup-1.3.0-beta.1-x64.exe"
```

本测试版未做代码签名，Windows SmartScreen 可能提示；安装/卸载/升级流程未在本轮冒烟。

### 方式三：源码开发模式（Vite 热更新）

需要 Node.js、pnpm 与 Python 3.12+（搭建见 [DEVELOPMENT.md](DEVELOPMENT.md)）：

```powershell
.\scripts\dev-start.ps1 -SeedDemo
```

`-SeedDemo` 会重建合成演示数据库；也可以在应用内「导入存档」选择自己的 FM27 `.fm` 存档。

### 启动后怎么用

1. 进入「导入存档」，导入 FM27 `.fm` 文件（或使用已就绪的演示导入）。
2. 点击左侧导航「我的俱乐部」。
3. 输入俱乐部全称或简称（如「阿斯顿维拉」「Northbridge」）后回车；只匹配一家时直接进入
   战术室，多家匹配时从列表中挑选；也可以点击当前存档中的俱乐部建议。
4. 在战术室里切换阵型/职责、换人、自动排阵或清空重排。所选俱乐部、阵型、首发与阶段会
   按导入保存在本机，下次进入自动恢复。

> 演示数据库里每支俱乐部只有 7–9 名球员（`demo-experimental-import`，60 名球员 / 8 家俱乐部），
> 因此自动排阵不会填满 11 人；使用自己的真实存档即可得到完整阵容（开发验证时以真实存档缓存
> 中的阿斯顿维拉为例，共 73 名球员）。

## 本次新增：我的俱乐部

- **俱乐部检索**：后端 `club.search` 在当前导入快照中按简称/全称匹配并排序（精确简称 →
  精确全称 → 前缀 → 包含 → 其他，再按球员人数），空查询返回人数较多的俱乐部作为建议；
  另新增只读 `club.squad` 与 `tactics.catalog`（RPC 方法 21 → 24）。
- **战术板**：亮/暗主题下球场均保持深绿，带割草条纹、标线与阵型名/阶段水印；位置卡显示
  位置代码、中文位置名、综合契合、球员名与当前阶段职责短名，空位显示“空位 / 点击安排”。
- **职责编辑**：每个位置分别选择一项有球职责与一项无球职责；右侧检视面板显示职责中文说明、
  标签与候选球员（按综合契合排序、可搜索）。FM26/27 已取消防守/策应/进攻职责，本测试版
  不复现旧三职责。
- **换人与互换**：从候选名单或下方阵容表把球员放入选中位置；若球员已在其他位置，则两人
  互换并给出提示；支持移出球员。
- **自动排阵 / 清空**：按当前位置职责做最大权匹配（TypeScript 实现矩形匈牙利算法），
  优先保证位置契合，再考虑有球与无球职责。
- **阵型库**：30 套阵型按“FM26/27 预设（12）”与“经典与扩展（18）”分组，带迷你球场缩略图；
  切换阵型时按“同槽位 → 同线同侧 → 同线 → 相邻线（同侧优先）”保留仍能落位的球员（如
  4-2-3-1 → 3-2-4-1 保留 10/11 人），不再适用的职责恢复为该位置默认值。
- **阵容清单**：完整阵容表可按门将/后卫/中场/前锋/未上场筛选，显示位置、年龄、CA/PA、
  位置契合来源与当前落位。
- **参考手册**：页面底部列出全部 15 个位置与 79 项阶段职责（名称、中文说明、标签、可担任
  槽位），并写明资料性质与 FM26/27 模型。

## 战术目录覆盖

| 类别 | 数量 | 说明 |
| --- | --- | --- |
| 存档位置 | 15 | `GK, DL, DC, DR, WBL, WBR, DM, ML, MC, MR, AML, AMC, AMR, STC, SW`；其中 14 个在 FM26/27 阵型中出场，`SW`（清道夫）保留为旧版参考 |
| 有球职责（In Possession） | 40 | 门将 3、边后卫 2、翼卫 4、中后卫 6、后腰 5、中前卫 4、边前卫 1、边锋 5、前腰 4、中锋 6 |
| 无球职责（Out of Possession） | 39 | 门将 3、边后卫 3、翼卫 3、中后卫 6、后腰 5、中前卫 4、边前卫 3、边锋 4、前腰 4、中锋 4 |
| 阶段职责合计 | 79 | 每名球员在每个位置分别选择一项有球职责与一项无球职责 |
| FM26/27 预设阵型 | 12 | 3-2-4-1、4-2-2-2 AM Narrow、4-2-3-1 DM Wide、4-4-2 Diamond Narrow、4-2-4 DM Wide、4-2-2-2 DM Wide、4-3-2-1 DM Narrow、5-2-1-2 DM WB、3-4-3 DM Narrow、3-4-3 DM Wide、5-1-2-2 DM WB、4-3-3 DM Wide |
| 经典与扩展阵型 | 18 | 4-4-2、4-3-3、4-1-4-1、4-4-1-1、4-1-2-1-2 Wide、4-3-1-2 Narrow、4-1-3-2、4-1-2-3、4-1-1-3-1、3-5-2、3-5-1-1、3-4-1-2、3-4-3、3-2-3-2、3-2-2-3、3-3-3-1、5-3-2、5-4-1 |
| 阵型合计 | 30 | 每套 11 个槽位，按形态动态过滤可选职责 |

形态相关过滤：双后腰阵型只开放 Box-To-Box 类及对应阵型限定的后腰职责；双前腰阵型限定
Splitting Outlet 前腰；双前锋阵型限定 Splitting Outlet 中锋；三中卫阵型只允许外侧中卫
选择 Wide Centre-Back 类职责；左右路职责只出现在对应侧槽位。

## 契合评分口径（编辑指标，不是官方评分）

- **位置契合**（综合权重 60%）：优先使用存档 `positions_json.ratings` 的原始位置熟练度
  （1–20，UI 标为“存档位置熟练度”）；存档未提供该值时回退到 PitchLens 既有 15 位置编辑
  评分（UI 标为“回退”），不会把编辑分数冒充存档数据。
- **职责契合**（有球 20% + 无球 20%）：由 PitchLens 既有位置画像与角色画像混合出的编辑属性
  权重对 52 项属性加权平均（0–20 / 0–100）；缺失或不适用属性按可用权重折算覆盖率、不补 0，
  含未确认属性时保留未确认状态。
- **综合契合**：`60% 位置 + 20% 有球职责 + 20% 无球职责`，某项缺失时在其余可用权重上
  重新归一；界面明确标注“编辑指标 / 不是 FM 官方评分”。

## 验证结果（2026-12-21）

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过（仅既有的 renderer chunk 体积提示） |
| `pnpm exec playwright test --project=mock` | **43 passed**（41 条既有 + `my-club.spec.ts` 2 条；`security.spec.ts` 白名单同步） |
| 后端 `pytest tests -q` | **189 passed, 3 skipped**（含 `test_tactics.py` 11 条；跳过项为需要本机真实存档夹具的既有用例） |
| 后端性能用例 `tests/test_performance.py` | 4 passed（全量并发运行时曾偶发 1 次 300ms 阈值抖动，单独复跑通过） |
| 我的俱乐部视觉冒烟（真实存档缓存复制库，阿斯顿维拉 73 人） | 1440×900 亮/暗主题截图检查通过；无页面错误、无水平溢出；搜索填满 11/11，综合契合 17.7；切换 3-2-4-1 保留 10/11 |
| 打包与 unpacked 启动冒烟 | 通过：sidecar `--check-bundle`（frozen、5 迁移、229 国家映射、fmsave 0.17.0）、`verify-sidecar.py` 退出码 0、fresh-profile 启动（5 导航、版本号、无控制台/页面错误、无残留 sidecar）、真实存档副本下打包版“我的俱乐部”流程（11/11、切换 3-2-4-1 保留 10 人、无水平溢出）、ZIP 完整性与关键文件哈希一致 |

新增自动化测试覆盖：

- 后端 `test_tactics.py`：目录计数（15/40/39/79/12/18/30）、全部职责至少被一个槽位使用、
  每套阵型 11 槽、形态相关职责过滤、缺失属性覆盖率感知职责评分、位置评分优先存档值并回退
  编辑评分、俱乐部搜索排序/空查询/简称匹配、俱乐部阵容与未找到错误。
- 前端 `my-club.spec.ts`：入口、落地页计数与无结果提示、单一匹配回车进入并自动排阵、有球/
  无球职责切换与说明变化、已在场球员互换、移出与未上场筛选放回、清空与自动排阵、阵型库
  30 套与切换保留落位、Escape 关闭、手册 15 位置 / 40+39 职责、侧栏往返与刷新后的持久化、
  多结果匹配列表、更换俱乐部与建议芯片打开。

## 构建产物（2026-12-21）

本地 Windows x64 构建，均**未代码签名**（无证书，SmartScreen 可能提示）；产物位于
gitignored 目录 `apps/desktop/release-v1.3.0-beta.1/`，不随源码提交，也尚未上传 GitHub
Release。

| 产物 | 本地路径 | 大小 | SHA-256 |
| --- | --- | --- | --- |
| NSIS 安装包 | `apps/desktop/release-v1.3.0-beta.1/PitchLens-Setup-1.3.0-beta.1-x64.exe` | 141,931,054 B（135.36 MiB） | `a2a3022ba470bff757348d84c9cf43d8485de02129b1a1764ea791366057d220` |
| 免安装测试包 | `apps/desktop/release-v1.3.0-beta.1/PitchLens-1.3.0-beta.1-win-x64-unpacked.zip` | 181,729,049 B（173.31 MiB） | `f3c0f469f787a4329b3ef16f77529ba4e1317fb2a0e3beb29c805c2f3a33cc16` |
| 一键启动脚本 | `apps/desktop/release-v1.3.0-beta.1/启动 PitchLens v1.3.0 测试版.bat` | — | 启动 `win-unpacked\PitchLens.exe` |

unpacked `win-unpacked/`（162 文件，418,934,224 B；按便携包惯例移除了 NSIS 阶段生成的
`resources/elevate.exe`）：

| 文件 | SHA-256 |
| --- | --- |
| `win-unpacked/PitchLens.exe`（ProductVersion 1.3.0.0 / FileVersion 1.3.0-beta.1） | `bf8ce575354b6ca9bee3d97200fcca07b1bdf08b22c56a07297fdb502346c083` |
| `win-unpacked/resources/app.asar`（仅 `dist/**` 与 `package.json`；`dist/renderer/index.html` 无内联脚本） | `dcc1621154ff0c39ec23c7fea53a30d1cecec53158aff9f25e33ab5c8997768a` |
| `win-unpacked/resources/sidecar/pitchlens-backend/pitchlens-backend.exe` | `efb29547f2d159707c7be4d0f80cb461658ffa7ce6c48728ab43b4d3dd6e6863` |

- 构建来源：`scripts/build-sidecar.ps1`（PyInstaller onedir：40.6 MiB / 90 文件，exe 11.7 MiB，
  耗时 68.4s）与 `scripts/build-installer.ps1 -SkipSidecar -OutputDir release-v1.3.0-beta.1`
  （electron-builder 26.18.0、Electron 45.6.1）。
- schema 迁移 head：`d6a2f7c18e4b`（与 v1.2.0 相同，无新迁移）。
- `apps/desktop/release-v1.3.0-beta.1/` 同时包含 `TESTING.txt`、`unpacked-report.json` 与
  `SHA256SUMS.txt`。
- 打包验证：packaged sidecar `--check-bundle` 通过（frozen、5 个 Alembic 迁移、229 条国家
  映射、fmsave 0.17.0）；`scripts/verify-sidecar.py` 对打包 sidecar 退出码 0、
  `save.list`/`role.list` 成功且 stdout 仅协议消息；fresh-profile 启动冒烟通过（版本号
  `v1.3.0-beta.1`、5 个导航、导入空态、初始主题生效、无页面/控制台错误、退出后无残留
  sidecar）；打包版“我的俱乐部”冒烟（真实存档缓存只读副本）通过：搜索“阿斯顿维拉”加载
  俱乐部、自动排阵 11/11（综合 17.74）、4-2-3-1 → 3-2-4-1 保留 10 人、阵型库 30 套、手册
  15 位置 / 40+39 职责、1440×900 无水平溢出、无页面/控制台错误、退出后无残留 sidecar；
  ZIP `testzip` 通过，ZIP 内 `PitchLens.exe`、`app.asar`、sidecar exe 哈希与 `win-unpacked/`
  一致；`app.asar` 仅含 `dist/**` 与 `package.json`，renderer 含“我的俱乐部 / 把存档里的
  球队 / 自动排阵 / FM 位置与职责手册 / tactics.catalog”等字符串。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E、`git push` 与
  GitHub Release。

## 升级说明

- 本次未新增数据库迁移；新 RPC（`tactics.catalog`、`club.search`、`club.squad`）均为只读，
  既有 v1.2.0 本地数据库可直接使用。
- 我的俱乐部状态保存在 Renderer 的 `localStorage`（按导入 ID 区分），不写入 SQLite，不随
  导入删除或存档迁移。
- 安装包 appId 与 v1.2.0 相同；从 v1.2.0 覆盖安装/升级的流程本轮未冒烟。

## 已知限制

- 职责名称与可担任位置依据公开 FM26/27 资料整理；中文说明、标签与契合权重是 PitchLens
  编辑内容，**不是 Sports Interactive 官方数据**，也不是 FM 官方职责评分。
- 12 套 FM26/27 预设阵型使用公开阵型索引坐标；18 套经典/扩展阵型是 PitchLens 补充形态，
  不模拟 FM 的宽度/深度/逼抢等球队指令微调。
- 位置契合的“存档位置熟练度”分支依赖存档提供 `positions_json.ratings`；当前已对拍的存档
  未暴露原始评分，因此该分支仅在合成测试中验证，真实存档下会看到编辑评分回退提示。
- 自动排阵为静态契合最优匹配，不考虑伤病、停赛、体能、惯用脚、训练与成长；不提供多套
  阵容保存、导出或分享。
- 阵容快照包含梯队/预备队球员，俱乐部人数可能多于一线队。
- 产物未签名；安装/卸载/升级流程与完整真实存档 packaged E2E 未执行。

## 参考与来源

职责名称、可担任位置与阵型站位参考了以下公开资料；PitchLens 仅整理这些事实性名称/站位，
中文说明、标签与评分权重为自行编写的编辑内容，未复制其版式或素材：

- AssMan.AI — FM26/FM27 Roles Explained：<https://assman.ai/en-GB/guides/fm-roles-explained>
- FM Scout — Football Manager 2026 Player Roles：<https://www.fmscout.com/a-football-manager-2026-player-roles.html>
- AssMan.AI — FM27 formation statistics：<https://assman.ai/en-GB/stats?game=fm27&tab=formations>
- fmsidekick — formations API（FM26 预设阵型坐标）：<https://fmsidekick.com/api/formations>
- FM26 Tactics — Formations：<https://www.fm26tactics.com/formations>
