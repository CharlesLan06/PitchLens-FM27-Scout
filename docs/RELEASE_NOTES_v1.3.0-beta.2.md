# PitchLens v1.3.0-beta.2 测试版发布说明

> **状态**：`BETA`（本地测试版，2026-12-22）：源码验证、Windows x64 打包与 unpacked 启动
> 冒烟已完成；**未代码签名，未推送 GitHub，未创建 GitHub Release**。本版本在
> v1.3.0-beta.1 基础上新增球员详情属性配色；其余功能、后端与 RPC 契约不变。本文件记录测试版
> 的真实功能范围、验证结果与产物数值。

- **版本**：`1.3.0-beta.2`（`apps/desktop/package.json`，构建期注入 Renderer 与安装包）
- **平台**：Windows 11 x64
- **基线**：v1.3.0-beta.1（“我的俱乐部”战术室等，详见
  [RELEASE_NOTES_v1.3.0-beta.1.md](RELEASE_NOTES_v1.3.0-beta.1.md)）
- **性质**：测试版 / 实验性功能；无官方授权或背书

## 如何启动实验版本

### 方式一：免安装测试包（推荐）

无需安装 Python、Node.js 或 pnpm，整个文件夹保持在一起即可：

```powershell
# 在仓库根目录直接启动免安装测试版
Start-Process -FilePath "apps\desktop\release-v1.3.0-beta.2\win-unpacked\PitchLens.exe"
```

也可以把 `apps\desktop\release-v1.3.0-beta.2\PitchLens-1.3.0-beta.2-win-x64-unpacked.zip`
完整解压到任意目录，再运行其中的 `win-unpacked\PitchLens.exe`。

### 方式二：NSIS 安装包

```powershell
Start-Process -FilePath "apps\desktop\release-v1.3.0-beta.2\PitchLens-Setup-1.3.0-beta.2-x64.exe"
```

本测试版未做代码签名，Windows SmartScreen 可能提示；安装/卸载/升级流程未在本轮冒烟。

### 方式三：源码开发模式（Vite 热更新）

需要 Node.js、pnpm 与 Python 3.12+（搭建见 [DEVELOPMENT.md](DEVELOPMENT.md)）：

```powershell
.\scripts\dev-start.ps1 -SeedDemo
```

`-SeedDemo` 会重建合成演示数据库；也可以在应用内「导入存档」选择自己的 FM27 `.fm` 存档。

### 启动后怎么看属性配色

1. 进入「球员库」，点击任意球员打开「球员详情」。
2. 滚动到「属性」区域：标题下会显示“数值配色（同游戏）”图例，52 项属性按档位着色。
3. 切换到「设置 → 外观」的亮色主题，可看到同一套档位的亮色版本。

## 本次新增：球员详情属性配色（游戏同款）

- **四档配色**（按游戏内 1–20 属性显示惯例）：

  | 档位 | 数值区间 | 含义 | Design Token | 暗色主题 | 亮色主题 |
  | --- | --- | --- | --- | --- | --- |
  | `elite` | 15–20 | 优秀 | `--color-attr-elite` | `#5ee08a` 绿色 | `#0a7a4a` 深绿 |
  | `good` | 10–14 | 良好 | `--color-attr-good` | `#f2cf63` 黄色 | `#996100` 深黄 |
  | `average` | 5–9 | 一般 | `--color-attr-average` | `#eaf1ec` 白色 | `#1a2620` 深墨 |
  | `low` | 1–4 | 较低 | `--color-attr-low` | `#81958a` 灰色 | `#74827a` 灰绿 |

- **只改表现层**：球员详情页 `AttributeGroupCard` 的数值按档位着色；属性区标题下新增一行
  图例（四档区间、颜色、中文含义，并注明“未确认 / 缺失仍按状态着色”）。
- **四态语义不变**：`unconfirmed` 仍使用状态黄（`text-warning`），`missing` /
  `not_applicable` 仍显示占位符（`—` / `N/A`）并使用占位灰；二者不写入 `data-tone`。
  已验证数值同时带 `data-testid="attr-value-<属性>"` 与
  `data-tone="elite|good|average|low"`。
- **颜色不是唯一线索**：数值本身与图例同时呈现；颜色仅用于快速扫读属性高低，不代表额外
  评分或官方结论（见 [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)）。
- **范围**：仅球员详情页；球员比较的属性矩阵、位置评分等页面保持原有状态/领先值着色。
- **代码位置**：`apps/desktop/src/styles/tokens.css`（四档令牌，深/亮两套）、
  `apps/desktop/src/pages/PlayerProfilePage.tsx`（档位函数、图例与 `data-tone`）、
  `apps/desktop/tests/e2e/profile.spec.ts`（新增 1 条档位用例）。

## 继承自 v1.3.0-beta.1

本测试版包含 v1.3.0-beta.1 的全部内容，本轮未改动后端、Electron main/preload、IPC 契约、
RPC 方法（仍为 24 个）或数据库迁移（schema head 仍为 `d6a2f7c18e4b`）：

- “我的俱乐部”战术室：俱乐部检索、30 套阵型、15 个位置、79 项有球/无球阶段职责、
  自动排阵、换人/互换、阵容筛选、参考手册与本机状态恢复；
- `tactics.catalog`、`club.search`、`club.squad` 三个只读 RPC 与对应 IPC 白名单；
- 完整说明见 [RELEASE_NOTES_v1.3.0-beta.1.md](RELEASE_NOTES_v1.3.0-beta.1.md)。

## 验证结果（2026-12-22）

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过（仅既有的 renderer chunk 体积提示） |
| `pnpm exec playwright test --project=mock` | ****44 passed**（3.3m）**（43 条既有 + `profile.spec.ts` 新增“attribute values use the game colour tiers” 1 条） |
| 后端 `pytest tests -q` | 非性能 **185 passed, 3 skipped**；`tests/test_performance.py` 3 passed, 1 failed（`test_filtered_search_under_300ms` 实测约 317–390 ms > 300 ms 阈值；后端自 v1.3.0-beta.1 未改动，属环境性能波动） |
| 属性配色视觉检查 | 演示库亮/暗主题截图确认：15+ 绿、10–14 黄、5–9 白、1–4 灰；`unconfirmed` 仍为状态黄且无 `data-tone`；图例与数值同屏 |
| 打包与 unpacked 启动冒烟 | 通过：sidecar `--check-bundle`、`verify-sidecar.py` 退出码 0、fresh-profile 启动（版本号 `v1.3.0-beta.2`、5 导航、无控制台/页面错误、无残留 sidecar）、打包版球员详情属性配色与图例检查、ZIP 完整性与关键文件哈希一致 |

新增自动化测试覆盖（`profile.spec.ts`）：

- Demo Anchor：`crossing=14` → `data-tone="good"`，`dribbling=15` 与 `off_the_ball=20` →
  `data-tone="elite"`，配色图例可见；
- Demo Prospect：`crossing=8` → `data-tone="average"`，`finishing` 缺失显示 `—` 且不带
  `data-tone`；
- 低档 `low`（1–4）与 `unconfirmed` 优先级由演示库实验性导入与亮/暗视觉检查覆盖。

## 构建产物（2026-12-22）

本地 Windows x64 构建，均**未代码签名**（无证书，SmartScreen 可能提示）；产物位于
gitignored 目录 `apps/desktop/release-v1.3.0-beta.2/`，不随源码提交，也尚未上传 GitHub
Release。v1.3.0-beta.1 的旧产物保留在 `apps/desktop/release-v1.3.0-beta.1/`。

| 产物 | 本地路径 | 大小 | SHA-256 |
| --- | --- | --- | --- |
| NSIS 安装包 | `apps/desktop/release-v1.3.0-beta.2/PitchLens-Setup-1.3.0-beta.2-x64.exe` | 141,931,542 B（135.36 MiB） | `0ddf4d8576f58b65f138458cda7a4ca32cad8c8e6c5a85c5fb8a27e2e9256ea3` |
| 免安装测试包 | `apps/desktop/release-v1.3.0-beta.2/PitchLens-1.3.0-beta.2-win-x64-unpacked.zip` | 181,730,770 B（173.31 MiB） | `d0e736a8034e804ee490fa4f888b062f61250a391e59ec2a0c59eceb12c1969b` |
| 一键启动脚本 | `apps/desktop/release-v1.3.0-beta.2/启动 PitchLens v1.3.0-beta.2 测试版.bat` | — | 启动 `win-unpacked\PitchLens.exe` |

unpacked `win-unpacked/`（162 文件，418,935,776 B；按便携包惯例移除了
NSIS 阶段生成的 `resources/elevate.exe`）：

| 文件 | SHA-256 |
| --- | --- |
| `win-unpacked/PitchLens.exe`（ProductVersion 1.3.0.0 / FileVersion 1.3.0-beta.2） | `31d0800f3066764093e9761bb0279cb795278a99e8ae07fc9cbe70b5d2582a1b` |
| `win-unpacked/resources/app.asar`（仅 `dist/**` 与 `package.json`；`dist/renderer/index.html` 无内联脚本） | `2c19085a39e66194b990fec575eb9b117bea0137b42381a8deed50bc46f73380` |
| `win-unpacked/resources/sidecar/pitchlens-backend/pitchlens-backend.exe` | `efb29547f2d159707c7be4d0f80cb461658ffa7ce6c48728ab43b4d3dd6e6863` |

- 构建来源：后端源码自 v1.3.0-beta.1 打包后未改动，复用同一 PyInstaller onedir sidecar
  （40.6 MiB / 90 文件，exe 11.7 MiB，哈希与 v1.3.0-beta.1 打包版一致）；
  `scripts/build-installer.ps1 -SkipSidecar -OutputDir release-v1.3.0-beta.2`
  （electron-builder 26.18.0、Electron 45.6.1）。
- schema 迁移 head：`d6a2f7c18e4b`（与 v1.2.0 / v1.3.0-beta.1 相同，无新迁移）。
- `apps/desktop/release-v1.3.0-beta.2/` 同时包含 `TESTING.txt`、`unpacked-report.json`、
  `SHA256SUMS.txt`、`release-report.json` 与 `builder-debug.yml`。
- 打包验证：packaged sidecar `--check-bundle` 通过（frozen、5 个 Alembic 迁移、
  229 条国家映射、fmsave 0.17.0）；`scripts/verify-sidecar.py` 对打包 sidecar 退出码 0、
  `save.list`/`role.list` 成功且 stdout 仅协议消息；fresh-profile 启动冒烟通过（侧栏版本号
  `v1.3.0-beta.2`、5 个导航、导入空态，无控制台/页面错误，退出后无残留 sidecar）；打包版
  属性配色冒烟通过（演示库 900001：图例可见，`crossing=14` → `good`、`dribbling=15` →
  `elite`，暗色计算色值 `rgb(242, 207, 99)` / `rgb(94, 224, 138)`，亮色 `elite` 为
  `rgb(10, 122, 74)`，无控制台/页面错误、退出后无残留 sidecar）；ZIP `testzip` 通过
  （169 条目，无 `elevate.exe`），ZIP 内 `PitchLens.exe`、`app.asar`、sidecar exe 哈希与
  `win-unpacked/` 一致；`app.asar` 仅含 `dist/**` 与 `package.json`（无 `.map` 与
  `node_modules`，内嵌 `package.json` 版本 `1.3.0-beta.2`），`dist/renderer/index.html`
  无内联脚本，renderer 含“数值配色（同游戏）/attr-value-/data-tone/text-attr-elite/我的俱乐部/
  tactics.catalog”等字符串。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E、`git push` 与
  GitHub Release。

## 升级说明

- 无数据库迁移、无 RPC/协议变化；v1.2.0 或 v1.3.0-beta.1 的本地数据库可直接使用。
- 安装包 appId 与 v1.2.0 / v1.3.0-beta.1 相同；从旧版覆盖安装/升级的流程本轮未冒烟。
- 我的俱乐部状态仍保存在 Renderer 的 `localStorage`（按导入 ID 区分），不写入 SQLite。

## 已知限制

- 属性配色是表现层规则（用于快速扫读），不是额外评分或官方结论；仅应用于球员详情页的
  已验证数值，`unconfirmed` / `missing` / `not_applicable` 仍按状态着色。
- 其余限制与 v1.3.0-beta.1 相同，见 [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)。
- 产物未签名；安装/卸载/升级流程与完整真实存档 packaged E2E 未执行。
