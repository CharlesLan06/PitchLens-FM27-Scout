# PitchLens v1.0.0-rc2 发布说明

> 历史发布说明：仓库标签 `v1.0.0` 指向本 rc2 提交。v1.1.0 发布说明见
> [docs/RELEASE_NOTES_v1.1.0.md](docs/RELEASE_NOTES_v1.1.0.md)。

**发布日期**：2026-12-05
**版本**：`1.0.0-rc2`（发布候选；替代未通过验收的 rc1）
**平台**：Windows x64（Windows 11 验证；Windows 10 未验证）
**tag 建议**：`v1.0.0-rc2`

完整变更见 [CHANGELOG.md](CHANGELOG.md)；限制见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)。

> rc1 的安装版在中文/空格路径导入时失败（`unable to parse raw data as a unicode
> string`）。rc2 修复了 sidecar stdio 编码并完成安装版回归，rc1 不应发布。

## 下载与校验

| 产物 | 大小 | SHA256 |
| --- | --- | --- |
| `PitchLens-Setup-1.0.0-rc2-x64.exe` | 141,833,591 B（135.26 MiB） | `eae53022f5e2794bd7870fc10d41a099c5efabd8da00f81bdc62443656ed8938` |

校验命令（PowerShell）：

```powershell
Get-FileHash .\PitchLens-Setup-1.0.0-rc2-x64.exe -Algorithm SHA256
```

## 安装

1. 双击 `PitchLens-Setup-1.0.0-rc2-x64.exe`。
2. 向导式安装，可修改安装目录；默认按当前用户安装，无需管理员权限。
3. 未做代码签名，SmartScreen 会提示“未知发布者”，选择“更多信息 → 仍要运行”。
4. 从开始菜单或桌面快捷方式启动 **PitchLens**。

安装包自带 Electron、Python sidecar、Alembic 迁移与 `nation_name_map.csv`；
**不需要**预装 Python、Node.js、.NET 或 VC++ 运行库（Electron 自带所需系统组件）。

## 首次启动

- 在 `%APPDATA%\PitchLens\pitchlens.db` 创建数据库并自动迁移（1–3 秒）。
- 日志：`%APPDATA%\PitchLens\logs\`，sidecar stderr 在 `sidecar.stderr.log`。
- 应用单实例运行；关闭窗口会终止 sidecar 子进程。

## 主要功能

- 手动导入 FM27 存档（复制副本，原存档只读）；42,347 球员约 34 秒。
- 支持中文文件名、中文目录、空格与括号路径；原路径可直接导入（rc2 修复）。
- 球员库筛选/排序/档案（52 项属性、CA/PA、位置、合同），字段级质量状态。
- 2–6 人比较：雷达图、11 档发散色阶热力图、权重与角色评分。
- 比较方案保存/加载/删除（重启后保留）。
- 当前筛选结果导出 CSV / XLSX。
- 数据质量：注册口径 86 行 62/23/0/1，全量口径 337 行 291/23/0/23；
  229/251 国家有英文名，22 个历史条目为 `not_applicable`。

## 编码修复（rc2）

- sidecar 的 NDJSON 读取改用 `sys.stdin.buffer.readline()` + `decode("utf-8")`，
  写入使用 `sys.stdout.buffer` + `encode("utf-8")`，启动时把 stdio 重配为 UTF-8；
  不再依赖 `sys.stdin.encoding` / 平台 locale（PyInstaller 运行时实测为 `gbk/surrogateescape`，
  且忽略 `PYTHONIOENCODING`/`PYTHONUTF8`）。
- Electron 写 stdin 显式 `Buffer.from(..., "utf8")`，stdout/stderr 显式 UTF-8 解码。
- 无法解码的路径返回明确中文提示
  `存档路径包含无法识别的字符，请将存档复制到英文路径后重试`，不崩溃、不回显 traceback。

## 发布验证

| 验证 | 结果 |
| --- | --- |
| 后端 `pytest -q` | **134 passed**（新增 `test_stdio_encoding.py` 4 项） |
| Playwright mock | **21 passed** |
| Playwright real（真实存档） | **3 passed** |
| 安装包静默安装 | 退出码 0，安装到独立临时测试目录，可启动 |
| 安装后 E2E 全流程（`packaged.spec.ts`） | **passed / 2.3 min 合计**：空状态 → 导入 → 球员库 → 比较 → 保存方案 → 重启 → 加载 → 导出 CSV → sidecar 清理 |
| 安装后 E2E 编码（`packaged-encoding.spec.ts`） | **passed**：原路径 122,947,478 B 只读导入 37.7 s / 42,585 球员；中文目录副本 34.2 s / 42,347 球员、229/251 国籍、62/23/0/1；原存档 SHA256 前后一致 |
| 安装启动耗时 | 首次 581 ms；重启 690 ms；编码用例 1,628 ms |
| 安装包排除项 | 不含 `docs/screenshots/`、`backend/var/`、`backend/tests/`、开发依赖、`.db`、用户存档 |
| 产物内容 | `win-unpacked` 无 `.fm`、`real.db`、`demo-desktop.db`、`tmp_saves`、`screenshots`、`node_modules` |

> 安装后 E2E 为**开发机模拟的干净环境**：仅保留 `System32` 的 PATH + 全新 userData，
> 未使用独立虚拟机。详见 [docs/benchmark.md](docs/benchmark.md) §17.3。

## 合规声明

- 本项目为非官方爱好者项目，与 Sports Interactive、SEGA **无关联**，未获授权或背书。
- 安装包不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或官方字体。
- 安装包不包含任何用户存档或用户数据；导入的存档只保留在用户本机。
- 依赖许可证清单：[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md)；第三方声明：
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)、[NOTICE](NOTICE)。
- 存档解析使用 [fmsave](https://github.com/rhiever/fmsave)（MIT）；
  国家 UID 名称映射来源 [FM Base](https://fm-base.co.uk/threads/unique-ids-of-nations-and-clubs.40543/)（仅名称数据，见 NOTICE）。

## 已知限制

- 仅在 FM27 build `27.1.1+2511875` 完整验收；其他 build 默认 `unconfirmed`。
- CA/PA 仅在该 build 经人工对拍标记 `verified`。
- 22 个历史国家条目标记 `not_applicable`，没有可显示的英文名。
- 不支持自动检测存档变化（v1.1）；无 Shortlist UI、无 Dashboard（v1.1）。
- 仅提供 Windows x64 安装包；未做代码签名。
- 卸载不删除 `%APPDATA%\PitchLens` 中的数据库与日志。

## 反馈

请在项目 issue 中附上 `%APPDATA%\PitchLens\logs\main.log` 与 `sidecar.stderr.log`
（不含存档内容），并说明 FM 版本与 build。**不要直接修改或删除原存档**；先确认日志中的错误类型，
测试时使用副本。
