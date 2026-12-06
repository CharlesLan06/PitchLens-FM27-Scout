# PitchLens
![Version](https://img.shields.io/badge/version-v1.0.0-blue)
![Platform](https://img.shields.io/badge/platform-Windows%2011-0078D6)
![License](https://img.shields.io/badge/license-MIT-green)

**把 Football Manager 存档变成可查询、可比较的球员数据库。** 本地运行、只读存档、不联网上传。

> **非官方项目声明**
> PitchLens 是非官方、爱好者项目，与 Sports Interactive 及 SEGA **无任何关联**，未获授权、
> 未获赞助或背书。本项目不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或官方字体。
> “Football Manager”“Sports Interactive”“SEGA” 是其各自权利人的商标或注册商标，本项目仅在
> 说明兼容性时以文字提及。详见 [NOTICE](NOTICE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

![球员库](docs/screenshots/task-3c/after/database-default-1440x900.png)

## 功能（v1.0）

- **存档导入**：选择一个 `.fm` 存档，应用复制一份并解析为本地 SQLite；原存档不被修改。
- **球员库**：服务端分页、关键词/俱乐部/国籍/年龄/CA/PA/位置筛选、排序，42,347 名球员约 300 ms 内出结果。
- **比较页**：2–6 名球员并排比较，雷达图 + 11 档发散色阶热力图，可调权重、按角色评分。
- **比较方案**：保存球员组合与权重，重启应用后可一键重载。
- **导出**：当前筛选结果导出 CSV / XLSX。
- **数据质量**：每个字段标注 `verified / unconfirmed / missing / not_applicable`，不把猜测当事实。
- **隐私**：全部数据留在本机，不上传、不联网、不需要账号。

## 系统要求

| 项 | 要求 |
| --- | --- |
| 操作系统 | **Windows 11 x64**（Windows 10 未验证） |
| 磁盘 | 安装约 420 MB；每份导入的存档副本约 120 MB + 缓存 |
| 内存 | 建议 8 GB 以上（导入 117 MB 存档峰值约 1 GB） |
| 运行时 | 安装包自带 Electron 与 Python sidecar，**无需**另装 Python、Node.js 或 .NET |

## 安装

1. 下载 `PitchLens-Setup-1.0.0-rc2-x64.exe`（约 135 MB）。
2. 双击运行。安装程序为向导式，可选择安装目录；默认安装到当前用户目录，
   不需要管理员权限。
3. 因为未做代码签名，Windows SmartScreen 可能提示“未知发布者”。
   选择“更多信息 → 仍要运行”即可；校验 SHA256 见 [RELEASE_NOTES.md](RELEASE_NOTES.md)。
4. 安装完成后从开始菜单或桌面快捷方式启动 **PitchLens**。

卸载：设置 → 应用 → PitchLens → 卸载，或运行安装目录下的 `Uninstall PitchLens.exe`。
卸载不会删除 `%APPDATA%\PitchLens` 中的数据库与日志；需要彻底清理时手动删除该目录。

## 首次启动

- 首次启动会自动创建数据库 `%APPDATA%\PitchLens\pitchlens.db` 并执行迁移，通常 1–3 秒。
- 日志位于 `%APPDATA%\PitchLens\logs\`（sidecar 的 stderr 在 `sidecar.stderr.log`）。
- 应用是单实例的；重复启动只会聚焦已有窗口。

## 导入存档

1. 打开应用，进入 **Save Import**。
2. 点击 **选择存档并导入**，选中 Football Manager 27 的 `.fm` 存档。
3. 等待进度完成（117 MB 存档约 35 秒；期间可取消）。应用会把存档复制到用户数据目录，
   解析球员、俱乐部、国家与 52 项属性。
4. 导入页显示数据质量口径：
   - 字段注册口径：86 行，真实存档为 **62 verified / 23 unconfirmed / 0 missing / 1 not_applicable**；
   - 全量证据口径：337 行，**291 / 23 / 0 / 23**；
   - 国家名：229/251 有英文名，22 个历史条目为 `not_applicable`。
5. 实验性 build（如 `27.1.1+2511875`）会显示提示横幅，属预期行为。

重复导入同一文件是幂等的，不会产生重复数据。

**导入失败时**：先打开 `%APPDATA%\PitchLens\logs\`（重点是 `sidecar.stderr.log` 与
`main.log`）确认错误类型，**不要直接移动、改名或修改原始存档**。应用只读取并复制存档；
如果提示存档路径无法识别，请把存档复制到英文路径后重试。中文文件名、中文目录与空格路径
自 v1.0.0-rc2 起受支持，原路径可直接导入。

## 球员库

- 默认按姓名排序列出全部球员；支持关键词（姓名/俱乐部/UID）、国籍、俱乐部、
  年龄区间、CA/PA 区间、位置与位置组筛选。
- 点击球员行打开档案，查看 52 项属性、CA/PA、位置与合同；每个字段都带质量状态。
- 国籍显示英文原名；映射缺失时显示 `#<nation_id>`，不会显示空白。

![比较页](docs/screenshots/task-3c/after/comparison-two-1440x900.png)

## 比较页

1. 进入 **Compare**，搜索并添加 2–6 名球员。
2. 查看雷达图（能力轮廓）与热力图（逐属性差异，11 档发散色阶）。
3. 可切换权重组（等权/自定义）或选择角色 profile，评分会随权重实时更新。
4. 输入方案名并保存；重启后在比较页的方案列表中点击加载即可恢复球员与权重。

## 导出

在球员库设置好筛选后点击 **导出 CSV** 或 **导出 XLSX**，选择保存位置。
导出只包含当前筛选结果；完成提示会显示行数。

## 数据与兼容性

- 只在 **FM27 build 27.1.1+2511875** 上做过完整人工验收；其他 build 默认按实验性处理。
- CA/PA 仅在该 build 上经人工对拍标记 `verified`；其他 build 为 `unconfirmed`。
- 不做自动检测存档变化（v1.1 计划），不包含 Shortlist UI 与 Dashboard（v1.1 计划）。
- 完整限制见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 开发环境、启动、测试、打包 |
| [docs/API.md](docs/API.md) | 19 个 RPC 方法与调用约定 |
| [docs/DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md) | 表结构、字段语义、质量四态、国家聚合 |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | 已知限制 |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | 依赖与许可证清单（生成） |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构与模块边界 |
| [docs/rpc_contract.md](docs/rpc_contract.md) | RPC 实现契约 |
| [docs/benchmark.md](docs/benchmark.md) | 性能与打包验收记录 |
| [CHANGELOG.md](CHANGELOG.md) / [RELEASE_NOTES.md](RELEASE_NOTES.md) | 变更与发布说明 |

## 开发

```powershell
.\scripts\dev-start.ps1      # 环境检查 + Vite/Electron/sidecar
.\scripts\dev-doctor.ps1     # 仅检查环境
```

测试与打包命令见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 许可证

PitchLens 代码与文档采用 [MIT License](LICENSE)。第三方组件许可见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md)。
存档解析依赖 [fmsave](https://github.com/rhiever/fmsave)（MIT）。
