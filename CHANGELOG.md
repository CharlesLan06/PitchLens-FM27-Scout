# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与
[语义化版本](https://semver.org/lang/zh-CN/)。版本历史与日期以仓库现有 git 记录和发布文档为准。

## [Unreleased]

以下功能尚未实现，列入后续计划：

- 自动检测存档变化与增量重导。
- Shortlist UI（后端 API 已存在）。
- Dashboard 概览与球员趋势。
- AI 球探助手。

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
