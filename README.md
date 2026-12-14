# PitchLens

![Version](https://img.shields.io/badge/version-v1.1.0-blue)
![Platform](https://img.shields.io/badge/platform-Windows%2011-0078D6)
![License](https://img.shields.io/badge/license-MIT-green)

**本地优先、非官方的 FM27 存档球探分析工作台（Windows 11 桌面端）。**
PitchLens 读取你的 Football Manager 2027 存档，在本机生成可检索的球员数据库，提供球员档案、
2–6 人比较与导出能力。存档只读、数据不上传。

> **非官方项目声明**
> PitchLens 是非官方、爱好者项目，与 Sports Interactive 及 SEGA **无任何关联**，未获授权、
> 未获赞助或背书。本项目不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或官方字体。
> “Football Manager”“Sports Interactive”“SEGA” 是其各自权利人的商标或注册商标，本项目仅在
> 说明兼容性时以文字提及。详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 核心原则

- **只读存档**：PitchLens 从不修改原始存档。导入前先复制副本，并对副本做 SHA-256 校验；
  重复导入同一存档是幂等的。
- **数据诚实性**：每个字段都带有 `verified / unconfirmed / missing / not_applicable` 四态。
  `missing` 不显示为 0；`unconfirmed` 使用不依赖颜色的形状/文字标记；`N/A` 单独处理。
- **本地优先**：解析、SQLite 数据库、查询与导出全部在本机完成，不上传存档或球员数据，
  不需要账号。
- **Electron 安全隔离**：`contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；
  Renderer 只能通过 preload IPC 白名单访问后端。

## v1.1.0 亮点

- **UI 去 AI 味重构**：收敛视觉与文案，引入语义化设计 token，重做基础组件，导入存档页工作台化，
  图表适配亮/暗主题。
- **亮 / 暗 / 跟随系统**：设置页可切换主题并持久化；首屏在 React 挂载前应用主题，避免闪烁；
  “跟随系统”模式下会实时跟随 Windows 主题变化。
- **筛选状态恢复**：球员库的关键词、筛选、分页、排序与隐藏列状态，在进入球员详情再返回后保持。
- **动态版本号**：侧栏版本号以 `apps/desktop/package.json` 为单一来源，构建时注入。
- **CA/PA 上限 200**：界面与 IPC 校验接受至 200，拒绝更大的值。
- **年龄筛选无固定上下限**：支持任意非负整数，留空表示不限。
- **缺陷修复**：筛选条件丢失、左下角任务号/调试标签、CA/PA 上限、年龄固定限制。

## 功能清单

- **存档导入与数据质量概览**：手动选择 `.fm` 存档，复制副本后解析为本地 SQLite；
  展示导入进度、数据质量四态与字段/证据两套口径。
- **球员库**：42,347 名球员的服务端分页检索与筛选，支持关键词、俱乐部、国籍、年龄、
  CA/PA、位置/位置组以及多列排序。
- **球员详情**：52 项属性、CA/PA、位置与合同，逐字段显示四态徽章。
- **球员比较**：2–6 人并排比较，雷达图、热力图、角色评分与权重调整，可保存/加载比较方案。
- **导出**：当前筛选结果导出 CSV / XLSX。
- **Shortlist**：后端 Shortlist API 已准备好，但 UI 入口尚未实现（见 Roadmap）。

## 截图

以下截图来自 v1.1.0 的亮色、暗色与跟随系统主题，仅使用演示数据。

| 亮色 · 导入存档 | 暗色 · 导入存档 |
| --- | --- |
| ![亮色主题导入页](docs/assets/theme-light-import.png) | ![暗色主题导入页](docs/assets/theme-dark-import.png) |

| 亮色 · 设置 | 跟随系统 · 设置（当前系统为暗色） |
| --- | --- |
| ![亮色主题设置页](docs/assets/theme-light-settings.png) | ![跟随系统主题设置页](docs/assets/theme-system-settings.png) |

## 安装与运行

### 从 GitHub Releases 获取

- **安装版**：下载并运行 `PitchLens-Setup-1.1.0-x64.exe`，按向导安装。
- **免安装版**：如 Release 提供 `win-unpacked` 压缩包，解压后直接运行 `PitchLens.exe`。
- 当前安装包**未做代码签名**，Windows SmartScreen 可能提示“未知发布者”；请核对 Release
  页面提供的 SHA-256 后，再选择“更多信息 → 仍要运行”。
- 系统要求：Windows 11 x64（Windows 10 未验证）；安装包自带 Electron 与 Python sidecar，
  无需另装 Python、Node.js 或 .NET。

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

## 快速开始

1. **导入存档**：打开应用，进入“导入存档”，点击“选择存档并导入”，选择 FM27 的 `.fm` 文件。
   应用会复制存档副本并做 SHA-256 校验，只读解析；原始存档不会被修改。重复导入同一文件
   不会产生重复数据。
2. **查看数据质量**：导入页会展示字段注册口径与全量证据口径，以及 `verified / unconfirmed /
   missing / not_applicable` 四态分布；实验性 build 会显示提示横幅。
3. **切换主题**：进入“设置 → 外观”，选择“亮色 / 暗色 / 跟随系统”。选择会持久化，并在下次
   启动首屏生效。
4. **使用球员库**：按关键词、国籍、俱乐部、年龄、CA/PA、位置筛选并排序；进入球员详情再返回，
   当前筛选、分页、排序与隐藏列状态会保持。
5. **比较与导出**：在“球员比较”中添加 2–6 名球员，调整权重或选择角色评分；在球员库中可将
   当前筛选结果导出为 CSV / XLSX。

## 数据诚实性与已知边界

- 仅对 FM27 build `27.1.1+2511875` 做过真实存档深度验证；其他 build 可能显示实验性提示，
  默认按实验性处理。
- CA/PA 仅在该 build 上经人工对拍标记为 `verified`；其他 build 为 `unconfirmed`。
- 国籍映射 229/251 验证通过；其余 22 个历史消亡国家条目标记为 `not_applicable`，不参与
  国家名完整率统计。
- 缺失值不会显示为 0；`N/A` 与 `missing` 分开处理。
- 自动检测存档变化、Shortlist UI、Dashboard 与 AI 球探助手尚未实现。
- 当前仅支持 Windows x64；完整限制见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)。

## 技术架构

| 层 | 技术 |
| --- | --- |
| 桌面端 | Electron + React + TypeScript + Vite + Tailwind CSS + TanStack Table + ECharts |
| 后端 | Python 3.12+ sidecar |
| 通信 | JSON-RPC over stdio |
| 存储 | SQLite + SQLAlchemy + Alembic |
| 打包 | electron-builder（NSIS）+ PyInstaller |

版本号在 Vite 构建期从 `apps/desktop/package.json` 注入到 Renderer，不通过 preload 扩大权限。

## 测试与质量

- `pnpm typecheck`、`pnpm build` 通过。
- Playwright mock 项目 **29 passed**，覆盖主题切换与跟随、筛选状态恢复、版本号、CA/PA 上限、
  年龄筛选与渲染器安全隔离等回归测试。
- 后端 pytest 基线 **130+ passed**；本次 v1.1.0 未修改后端代码。

更多测试与打包说明见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 安全与隐私

- 存档与球员数据仅保存在本机，不上传、不联网、不需要账号。
- 原始存档只读；应用只解析导入前复制的副本，并校验 SHA-256。
- Electron 保持 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`。
- 版本号通过构建期注入，不通过 preload 暴露额外能力或扩大渲染器权限。
- 本地数据默认位于 `%APPDATA%\PitchLens`，日志位于 `%APPDATA%\PitchLens\logs`。

## Roadmap / 未做

以下功能尚未实现，不计入 v1.1.0：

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
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 开发环境、启动、测试、打包 |
| [docs/API.md](docs/API.md) | RPC 方法清单与调用约定 |
| [docs/DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md) | 表结构、字段语义、质量四态、国家聚合 |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | 已知限制 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构与模块边界 |
| [docs/benchmark.md](docs/benchmark.md) | 性能与打包验收记录 |
| [docs/RELEASE_NOTES_v1.1.0.md](docs/RELEASE_NOTES_v1.1.0.md) | v1.1.0 发布说明 |
| [CHANGELOG.md](CHANGELOG.md) | 版本变更记录 |
