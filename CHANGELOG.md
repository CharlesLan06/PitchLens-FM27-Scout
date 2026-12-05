# Changelog

本项目遵循语义化版本；v1.0.0-rc2 为发布候选（rc1 因打包态编码缺陷未通过验收）。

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
无自动存档检测、无 Shortlist UI、无 Dashboard（均计划 v1.1）。

## [未发布] - v1.1 计划

- 存档变化自动检测与增量重导。
- Shortlist UI（后端 API 已存在）。
- Dashboard 概览与球员趋势。
- 更多 build/版本的字段验证与本地化展示名。
