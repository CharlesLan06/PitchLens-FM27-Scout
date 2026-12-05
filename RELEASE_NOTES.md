# PitchLens v1.0.0-rc1 发布说明

**发布日期**：2026-12-05
**版本**：`1.0.0-rc1`（发布候选）
**平台**：Windows x64（Windows 11 验证；Windows 10 未验证）
**tag 建议**：`v1.0.0-rc1`

完整变更见 [CHANGELOG.md](CHANGELOG.md)；限制见 [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)。

## 下载与校验

| 产物 | 大小 | SHA256 |
| --- | --- | --- |
| `PitchLens-Setup-1.0.0-rc1-x64.exe` | 141,831,948 B（135.26 MiB） | `fa46120c82b7724f957f1006ea610c3844a5a4d826cd286f199abf7156eaec38` |

校验命令（PowerShell）：

```powershell
Get-FileHash .\PitchLens-Setup-1.0.0-rc1-x64.exe -Algorithm SHA256
```

## 安装

1. 双击 `PitchLens-Setup-1.0.0-rc1-x64.exe`。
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

- 手动导入 FM27 存档（复制副本，原存档只读）；42,347 球员约 31 秒。
- 球员库筛选/排序/档案（52 项属性、CA/PA、位置、合同），字段级质量状态。
- 2–6 人比较：雷达图、11 档发散色阶热力图、权重与角色评分。
- 比较方案保存/加载/删除（重启后保留）。
- 当前筛选结果导出 CSV / XLSX。
- 数据质量：注册口径 86 行 62/23/0/1，全量口径 337 行 291/23/0/23；
  229/251 国家有英文名，22 个历史条目为 `not_applicable`。

## 发布验证

| 验证 | 结果 |
| --- | --- |
| 后端 `pytest -q` | **130 passed** |
| Playwright mock | **21 passed** |
| Playwright real（真实存档） | **3 passed** |
| 安装包静默安装 | 退出码 0，安装目录可启动 |
| 安装后 E2E（`packaged.spec.ts`） | **1 passed / 46.0 s**：空状态 → 导入 → 球员库 → 比较 → 保存方案 → 重启 → 加载方案 → 导出 CSV → sidecar 清理 |
| 安装启动耗时 | 首次 722 ms（冷启动含扫描约 4.0 s）；重启 747 ms |
| 安装包排除项 | 不含 `docs/screenshots/`、`backend/var/`、`backend/tests/`、开发依赖、`.db`、用户存档 |

> 安装后 E2E 为**开发机模拟的干净环境**：仅保留 `System32` 的 PATH + 全新 userData，
> 未使用独立虚拟机。详见 [docs/benchmark.md](docs/benchmark.md) §16.3。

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
（不含存档内容），并说明 FM 版本与 build。
