# PitchLens v1.1.0 发布说明

**版本**：`1.1.0`
**日期**：2026-12-14
**平台**：Windows 11 x64（Windows 10 未验证）
**对应标签**：`v1.1.0`

完整变更见 [CHANGELOG.md](../CHANGELOG.md)；已知限制见
[docs/KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)。

## 版本亮点

- **UI 去 AI 味重构**：全应用收敛视觉与文案，引入语义化设计 token，重做基础组件，
  导入存档页工作台化，图表适配亮/暗主题。
- **亮 / 暗 / 跟随系统主题**：设置页可切换并持久化；首屏在 React 挂载前应用主题，避免闪烁；
  “跟随系统”模式会实时跟随 Windows 主题变化。
- **筛选状态恢复**：球员库的关键词、筛选、分页、排序与隐藏列状态，在进入球员详情并返回后保持。
- **侧栏动态版本号**：版本号以 `apps/desktop/package.json` 为单一来源，构建时注入界面。
- **CA/PA 上限 200**：界面输入与 IPC 校验支持至 200。
- **年龄筛选无固定上下限**：支持任意非负整数，留空表示不限。

## 修复的 4 个问题

1. **筛选条件丢失**：进入球员详情再返回后，球员库筛选、分页、排序与隐藏列状态会恢复。
2. **左下角任务号/版本号**：移除任务号与调试标签，改为显示 `package.json` 版本号。
3. **CA/PA 上限**：修复 CA/PA 无法输入、筛选或显示 200 的问题。
4. **年龄固定限制**：移除年龄筛选的固定上下限。

## 测试情况

- `pnpm typecheck` 通过。
- `pnpm build` 通过。
- Playwright mock 项目 **29 passed**，覆盖主题切换与跟随、首屏防闪烁、筛选状态恢复、版本号、
  CA/PA 上限、年龄筛选与渲染器安全隔离等回归测试。
- 后端 pytest 基线 **130+ passed**；本次未修改后端代码。
- Electron 安全配置保持 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；
  本地优先、只读存档、不上传数据的语义未变。

## 安装包说明

| 产物 | 大小 | SHA-256 |
| --- | --- | --- |
| `PitchLens-Setup-1.1.0-x64.exe` | 141,837,556 B（135.27 MiB） | `f8685369cd13484a2c84b431b4a6ea8f00552687fcda950cda2a54198137767e` |

> 以上为本次本地构建产物信息；若重新打包，哈希会变化，请以 Release 页面附件为准。

- **安装版**：下载并运行 `PitchLens-Setup-1.1.0-x64.exe`，按向导安装；默认按当前用户安装，
  不需要管理员权限。
- **免安装版**：如 Release 附件提供 `win-unpacked` 压缩包，解压后直接运行 `PitchLens.exe`。
- **未签名提示**：当前安装包未做代码签名，Windows SmartScreen 可能提示“未知发布者”；
  请先核对 SHA-256，再选择“更多信息 → 仍要运行”。
- 安装包自带 Electron 与 Python sidecar，无需另装 Python、Node.js 或 .NET。

校验命令（PowerShell）：

```powershell
Get-FileHash .\PitchLens-Setup-1.1.0-x64.exe -Algorithm SHA256
```

## 已知边界

- 仅对 FM27 build `27.1.1+2511875` 做过真实存档深度验证；其他 build 可能显示实验性提示，
  默认按实验性处理。
- CA/PA 仅在该 build 上经人工对拍标记为 `verified`；其他 build 为 `unconfirmed`。
- 国籍映射 229/251 验证通过；其余 22 个历史消亡国家条目标记为 `not_applicable`。
- `missing` 不显示为 0；`missing`、`not_applicable` 与 `unconfirmed` 分别处理。
- 尚未实现：自动检测存档变化、Shortlist UI、Dashboard、AI 球探助手。
- 仅提供 Windows x64 版本；卸载不会删除 `%APPDATA%\PitchLens` 中的数据库与日志。

## 数据与隐私

- 全部解析、数据库与导出均在本机完成，不上传存档或球员数据，不需要账号。
- 原始存档只读；导入前复制副本并做 SHA-256 校验，重复导入幂等。
- Electron 保持 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`。
- 版本号通过 Vite 构建期注入 Renderer，不通过 preload 扩大权限。

## 反馈与合规声明

- 反馈问题时请说明 FM 版本与 build，并附上 `%APPDATA%\PitchLens\logs` 中的日志
  （不含存档内容）。**不要直接修改或删除原始存档**。
- PitchLens 是非官方爱好者项目，与 Sports Interactive / SEGA 无关联，未获授权或背书；
  Football Manager 及相关商标归其各自权利人所有。PitchLens 不修改原始存档。
- 许可证与第三方声明：[LICENSE](../LICENSE)、[NOTICE](../NOTICE)、
  [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。
