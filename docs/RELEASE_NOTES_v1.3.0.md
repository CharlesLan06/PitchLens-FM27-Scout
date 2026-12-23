# PitchLens v1.3.0 发布说明

> **状态**：`PUBLISHED`（2026-12-23）：源码已推送到 GitHub `main`（tag `v1.3.0`，提交
> `a13adf2`），并创建 GitHub Release：
> <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.0>
> （资产：安装包、免安装 ZIP、SHA-256 校验文件）。本文件记录构建时的真实产物数值与验证
> 结果；发布状态于发布后更新，构建均未签名。（2026-12-22 首次上传的旧构建已按维护者要求
> 全部撤回，本文件与产物均为 2026-12-23 修正身价显示后的重新构建。）

- **版本**：`1.3.0`（`apps/desktop/package.json`，构建期注入 Renderer、侧栏与安装包）
- **发布类型**：正式版（整合 v1.3.0-beta.1 与 v1.3.0-beta.2，并新增身价按万/亿简写显示）
- **平台**：Windows 11 x64
- **基线**：v1.2.0；测试版记录见
  [RELEASE_NOTES_v1.3.0-beta.1.md](RELEASE_NOTES_v1.3.0-beta.1.md) 与
  [RELEASE_NOTES_v1.3.0-beta.2.md](RELEASE_NOTES_v1.3.0-beta.2.md)
- **性质**：非官方项目，无 SI / SEGA 授权或背书

## 亮点

### 球员详情：身价按万/亿简写（2026-12-23）

- 球员详情「合同」卡片中的身价（`contract.value`）在字段有值时按中文数量级简写显示，
  不再展示一长串存档原始整数：

  | 原始存储值 | 界面显示 |
  | --- | --- |
  | `9659` | `9659`（不足 1 万保持原整数） |
  | `10000` | `1万` |
  | `10000000` | `1000万` |
  | `90250100` | `9025万` |
  | `100000000` | `1亿` |
  | `120000000` | `1.2亿` |
  | `292935844` | `2.9亿` |

- 规则：`Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 })`，
  最多保留 1 位小数（四舍五入，如 125000000 → `1.3亿`），不足 1 万保持原整数。
- `missing` / `not_applicable` 仍按四态显示 `—` / `N/A`；字段状态徽章（如 `unconfirmed`）、
  验证来源标签与 tooltip 均保持不变。
- 实现位置：`apps/desktop/shared/labels.ts` 新增 `formatCompactAmount`；
  `apps/desktop/src/pages/PlayerProfilePage.tsx` 新增 `contractFieldText` 与 `FieldRow`
  可选 `displayText` 覆盖显示文本，并为合同各行添加 `data-testid="contract-row-<字段>"`。
- **诚实边界**：`万` / `亿` 只是对存档原始存储整数的数量级缩写，属表现层格式化，**不表示
  已换算为游戏内货币**；周薪（`contract.wage`）等其他合同字段、后端 RPC 载荷与导出列
  （`contract_transfer_value_raw`）均未改动，仍保留存档原始存储整数、不做货币换算。

### 球员详情：属性配色（游戏同款，自 v1.3.0-beta.2）

- 52 项属性按游戏内 1–20 属性配色着色：`15–20` 绿（优秀，`--color-attr-elite`）、
  `10–14` 黄（良好，`--color-attr-good`）、`5–9` 白（一般，`--color-attr-average`）、
  `1–4` 灰（较低，`--color-attr-low`）；深色与浅色主题各一套令牌。
- 属性区标题下新增“数值配色（同游戏）”图例；仅已验证数值写入 `data-tone`，
  `unconfirmed` 仍为状态黄，`missing` / `not_applicable` 仍为占位灰，四态语义不变。
- 仅球员详情页生效；比较页属性矩阵与位置评分保持原有状态/领先值着色。

### “我的俱乐部”战术室（自 v1.3.0-beta.1）

- 侧边栏新增“我的俱乐部”入口：输入俱乐部全称、简称或部分名称检索当前导入快照，
  或用俱乐部建议直接进入战术室；多家匹配显示列表。
- 后端新增只读 `tactics.catalog`、`club.search`、`club.squad`（RPC 21 → 24 个方法）：
  15 个存档位置（14 个在 FM26/27 阵型中出场，`SW` 保留为旧版参考）、40 项有球 +
  39 项无球 = 79 项阶段职责、30 套阵型（12 套 FM26/27 预设 + 18 套经典/扩展），
  槽位按阵型形态过滤可选职责。
- 战术板、阵型库弹窗、右侧检视面板、完整阵容表与“FM 位置与职责手册”：支持切换阵型并
  保留落位、有球/无球职责切换、候选球员换人/互换、移出/清空、自动排阵（匈牙利算法
  最大权匹配）、位置组/未上场筛选；状态按导入保存在本机 `localStorage` 并在返回/重启后恢复。
- 位置契合优先读取存档位置熟练度（1–20），缺失时回退编辑位置评分并标注来源；职责契合
  是 PitchLens 编辑属性权重评分，**不是 FM 官方职责评分**；缺失属性按可用权重折算、不补 0；
  综合契合 = 60% 位置 + 20% 有球职责 + 20% 无球职责。
- 同时修复打包渲染层既有 CSP 问题：内联主题初始化脚本移入 `src/main.tsx` 主 bundle，
  不放松生产 CSP。完整细节见 [RELEASE_NOTES_v1.3.0-beta.1.md](RELEASE_NOTES_v1.3.0-beta.1.md)。

## 如何运行

### 方式一：免安装包（推荐）

无需安装 Python、Node.js 或 pnpm，整个文件夹保持在一起即可：

```powershell
# 在仓库根目录直接启动免安装版
Start-Process -FilePath "apps\desktop\release-v1.3.0\win-unpacked\PitchLens.exe"
```

也可以把 `apps\desktop\release-v1.3.0\PitchLens-1.3.0-win-x64-unpacked.zip`
完整解压到任意目录，再运行其中的 `win-unpacked\PitchLens.exe`（或双击
`启动 PitchLens v1.3.0.bat`）。

### 方式二：NSIS 安装包

```powershell
Start-Process -FilePath "apps\desktop\release-v1.3.0\PitchLens-Setup-1.3.0-x64.exe"
```

本版本未做代码签名，Windows SmartScreen 可能提示；安装/卸载/升级流程未在本轮冒烟。

### 方式三：源码开发模式（Vite 热更新）

需要 Node.js、pnpm 与 Python 3.12+（搭建见 [DEVELOPMENT.md](DEVELOPMENT.md)）：

```powershell
.\scripts\dev-start.ps1 -SeedDemo
```

`-SeedDemo` 会重建合成演示数据库；也可以在应用内「导入存档」选择自己的 FM27 `.fm` 存档。

### 启动后怎么看身价显示

1. 进入「球员库」，点击任意有合同身价的球员打开「球员详情」。
2. 在右侧「合同」卡片中，“身价（存档单位，未转换）”一行按万/亿简写显示：演示库球员
   900001 的原始存储值 90,250,100 显示为 `9025万`；真实存档中达到 1 亿的值显示为
   `1.2亿` 这样的形式。
3. 该球员无合同时仍显示“合同信息未发布”，不会出现身价行。

## 验证结果（2026-12-23）

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过（仅既有 renderer chunk 体积提示） |
| `pnpm exec playwright test --project=mock` | **46 passed**（2.8m；44 条既有 + `profile.spec.ts` 新增 2 条：身价万/亿显示与纯格式化阈值） |
| 后端 `pytest tests -q --ignore=tests/test_performance.py` | **185 passed, 3 skipped**（2026-12-22 复跑，36.9s；跳过项为 3 条需要本机真实存档的可选夹具；后端自 v1.3.0-beta.1 打包后未改动，本轮未重跑；性能用例未复跑——v1.3.0-beta.2 记录为 3 passed / 1 failed，`test_filtered_search_under_300ms` 属环境性能波动） |
| 打包 sidecar `--check-bundle` | 通过：`frozen=true`、5 个 Alembic 迁移、229 条国家映射、fmsave 0.17.0 |
| `scripts/verify-sidecar.py`（打包 sidecar） | 退出码 0；`save.list` / `role.list` 成功，stdout 仅协议消息，fresh DB 迁移可读；schema head `d6a2f7c18e4b` |
| 打包版启动冒烟（unpacked） | 通过：侧栏版本号 `v1.3.0`、5 个导航、演示库球员 900001 打开详情后身价显示 `9025万`（状态仍为 `unconfirmed`、不含原始数字 `90,250,100` 或 `****`）、周薪仍为原始值 `8001`、属性配色图例可见、零控制台/页面错误、退出后无新增残留 sidecar 进程 |
| ZIP 完整性 | 通过：169 个条目；解压得 162 文件 / 418,936,156 B（无 `resources/elevate.exe`）；`PitchLens.exe`、`app.asar`、sidecar exe 哈希与 `win-unpacked/` 一致 |
| `app.asar` 内容 | 仅 `dist/**` 与 `package.json`（6 个文件，无 `.map`、`node_modules`、`docs`）；内嵌 `package.json` 版本 `1.3.0`、`main: dist/main/main.cjs`；`dist/renderer/index.html` 无内联脚本；renderer bundle 含 `notation:"compact"`、`maximumFractionDigits:1`、`contract-row-`、`数值配色（同游戏）`、`attr-value-`、`data-tone`、`text-attr-elite`、`我的俱乐部`、`tactics.catalog`，不含 `****万` |

新增自动化测试覆盖（`profile.spec.ts`）：

- Demo Anchor（`contract.value` 原始值 90,250,100，状态 `unconfirmed`）：`contract-row-value`
  显示 `9025万`，不含 `90,250,100` / `90250100` / `****`，`data-status` 保持 `unconfirmed`；
  `contract-row-wage` 仍显示原始值 `8001`，不显示 `万`。
- Demo Prospect（无合同）：不存在 `contract-row-value`，显示“合同信息未发布”。
- 纯格式化阈值：`9659 → 9659`、`10000 → 1万`、`10000000 → 1000万`、
  `90250100 → 9025万`、`100000000 → 1亿`、`120000000 → 1.2亿`、`292935844 → 2.9亿`。
- 原有属性配色、缺失占位、N/A、实验性导入等断言全部通过。

## 构建产物（2026-12-23）

本地 Windows x64 构建，均**未代码签名**（无证书，SmartScreen 可能提示）；产物原本位于
gitignored 目录 `apps/desktop/release-v1.3.0/`，不随源码提交，已作为 v1.3.0 GitHub Release
附件上传。v1.2.0 与两个测试版的产物保留在各自旧目录中。

| 产物 | 本地路径 | 大小 | SHA-256 |
| --- | --- | --- | --- |
| NSIS 安装包 | `apps/desktop/release-v1.3.0/PitchLens-Setup-1.3.0-x64.exe` | 141,931,678 B（135.36 MiB） | `ef8c7c8b9cd1a731e6fbd4aafa33e8a42445655734cb4fda5e685c8944315c5a` |
| 免安装包 | `apps/desktop/release-v1.3.0/PitchLens-1.3.0-win-x64-unpacked.zip` | 181,731,166 B（173.31 MiB） | `e2ce588b603eaef193e5fbd403778927eb677b818cf0b1218d5f3a00daad04b4` |
| 一键启动脚本 | `apps/desktop/release-v1.3.0/启动 PitchLens v1.3.0.bat` | — | 启动 `win-unpacked\PitchLens.exe` |

unpacked `win-unpacked/`（162 文件，418,936,156 B；按便携包惯例移除了
NSIS 阶段生成的 `resources/elevate.exe`）：

| 文件 | SHA-256 |
| --- | --- |
| `win-unpacked/PitchLens.exe`（250,810,880 B；ProductVersion 1.3.0.0 / FileVersion 1.3.0） | `a84bd398a8688c313ba48d28705ebba79585389e7f3db45413aac7a17a1e51ed` |
| `win-unpacked/resources/app.asar`（1,378,727 B；仅 `dist/**` 与 `package.json`） | `2e4acedc2d88f7fd6eaf116fc12908711458e1faaca055e9dc2425cbc35c3e86` |
| `win-unpacked/resources/sidecar/pitchlens-backend/pitchlens-backend.exe`（12,277,490 B） | `efb29547f2d159707c7be4d0f80cb461658ffa7ce6c48728ab43b4d3dd6e6863` |

- 构建来源：后端源码自 v1.3.0-beta.1 打包后未改动，复用同一 PyInstaller onedir sidecar
  （exe 哈希与 v1.3.0-beta.1 / beta.2 打包版一致）；
  `scripts/build-installer.ps1 -SkipSidecar -OutputDir release-v1.3.0`
  （electron-builder 26.18.0、Electron 45.6.1、NSIS x64）。
- schema 迁移 head：`d6a2f7c18e4b`（与 v1.2.0 / 两个测试版相同，无新迁移）。
- `apps/desktop/release-v1.3.0/` 同时包含 `TESTING.txt`、`unpacked-report.json`、
  `SHA256SUMS.txt`、`release-report.json` 与 `builder-debug.yml`。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E、`git push` 与
  GitHub Release。冒烟时机器上已有一个来自 `D:\PitchLens` 的既有 sidecar 进程时也不受影响，
  本轮确认打包冒烟前后没有新增残留进程。

## 字段证据状态

v1.3.0 未改动解析器、字段质量或验证台账；字段证据状态与 v1.2.0 相同，详见
[RELEASE_NOTES_v1.2.0.md](RELEASE_NOTES_v1.2.0.md) 的“字段证据状态”一节。本轮仅新增
球员详情身价的万/亿数量级简写显示，不改变 `contract.value` 的四态、来源标签或导出值。

## 升级说明

- 无数据库迁移、无 RPC/协议变化；v1.2.0、v1.3.0-beta.1、v1.3.0-beta.2 的本地数据库可
  直接使用。
- 安装包 appId 与旧版相同（`com.pitchlens.desktop`）；从旧版覆盖安装/升级的流程本轮未冒烟。
- “我的俱乐部”状态仍保存在 Renderer 的 `localStorage`（按导入 ID 区分），不写入 SQLite。

## 已知限制

- 身价 `万` / `亿` 简写是表现层格式化，不是货币换算或官方身价读数；最多 1 位小数，
  四舍五入；缺失值仍显示 `—` / `N/A`。
- 属性配色是表现层规则（用于快速扫读），不是额外评分或官方结论。
- “我的俱乐部”的职责说明、契合权重为 PitchLens 编辑内容，不是 Sports Interactive 官方数据。
- 其余限制见 [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)。
- 产物未签名；安装/卸载/升级流程与完整真实存档 packaged E2E 未执行。

## 发布前检查清单

- [ ] 人工审阅本发布说明与已知限制，确认不把表现层格式化/编辑内容写作官方数据。
- [x] 已执行 `scripts/build-installer.ps1 -SkipSidecar -OutputDir release-v1.3.0`，并记录
  实际产物名称、字节数与 SHA-256（见“构建产物”）；2026-12-23 本地重新构建。
- [x] `pnpm typecheck`、`pnpm build`、Playwright mock 46 条通过；后端非性能 185 条通过
  （2026-12-22 复跑，后端未改动）。
- [x] 打包 sidecar `--check-bundle`、`verify-sidecar.py`、unpacked 启动与身价显示冒烟、ZIP
  完整性校验通过。
- [ ] 确认 Windows 11 x64 安装/卸载/升级冒烟（本轮未执行）。
- [x] 2026-12-23 已由维护者确认并执行：推送 `main` 与 tag `v1.3.0` 到 GitHub，创建
  GitHub Release <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.0>，
  并上传 `PitchLens-Setup-1.3.0-x64.exe`、`PitchLens-1.3.0-win-x64-unpacked.zip` 与
  `PitchLens-1.3.0-SHA256SUMS.txt`（内容同本地 `SHA256SUMS.txt`）。
