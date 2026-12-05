# 已知限制（v1.0.0-rc2）

本文件列出 v1.0 发布时**明确接受**的限制。它们不是待修 bug，而是范围冻结的一部分；
v1.1 计划见根目录 [`README.md`](../README.md) 与 `CHANGELOG.md`。

## 1. 仅支持 Windows x64

- 安装包目标为 Windows 11 x64；不支持 macOS、Linux、ARM64 或 32 位 Windows。
- 应用依赖 Electron 45、Python 3.12 sidecar 与 WebView2/Chromium 自带运行时；
  首次启动不需要用户另装 Python 或 Node.js。

## 2. 存档兼容性：build `27.1.1+2511875` 为实验性

- v1.0 只在 Football Manager 27 build **27.1.1+2511875** 上做过完整人工验收。
  导入页会显示“实验性版本”横幅，提示该 build 未列入已知稳定版本。
- 其他 build（包括未来补丁）默认按**实验性**处理，不保证字段完整或 CA/PA 正确。
- 存档格式由游戏决定，更新可能破坏解析；PitchLens 不修改存档，只读取副本。

## 3. CA/PA 仅在已验证 build 上标记 verified

- 当前能力（CA）与潜力（PA）默认是 `unconfirmed`。
- 仅在 `game=FM27` 且 `build=27.1.1+2511875` 上，经 17/20 人工对拍并由用户批准，
  CA/PA 升级为 `verified`（见 `docs/DEVIATIONS.md` PL-DEC-025）。
- 其他 build 不继承该结论；界面会以“未验证”样式显示 CA/PA，且比较/评分会提示覆盖率。

## 4. 22 个历史国家为 `not_applicable`

- 真实存档的 251 个国家条目中，229 个有球员引用并已映射英文名；
  22 个为历史/停用条目，存档中没有球员引用，标记为 `not_applicable`，不参与
  “国家名完整率”的分子或分母。
- 国家名来自外部映射表（FM Base 的 nation UID 对照，见 `NOTICE`），不是游戏内置文本；
  未命中的国家回退显示 `#<nation_id>`。

## 5. 不自动检测存档变化（推迟到 v1.1）

- v1.0 的导入是**手动**的：用户选择存档文件，应用复制并解析。
- 不会监视存档目录、不会在游戏保存后自动重新导入，也不会提示“存档已更新”。
- 重复导入同一文件是幂等的；若要刷新数据，请重新选择该存档。

## 6. Shortlist UI 与 Dashboard 未实现

- 收藏夹（Shortlist）只有后端 RPC API（`shortlist.*`），没有界面入口。
- 没有 Dashboard/概览首页、没有球员成长趋势、没有跨存档对比。
- 比较页、球员库、导入、导出是 v1.0 的完整用户界面范围。

## 7. 数据与展示限制

- **已支持中文与空格路径**：中文文件名、中文目录、空格、括号以及混合路径都可以直接导入
  （v1.0.0-rc2 修复了打包态 stdio 按 cp936 解码导致的 `unable to parse raw data as a
  unicode string`，见 `docs/DEVIATIONS.md` §17）。若路径字节无法按 UTF-8 解码，应用会返回
  明确中文错误并建议复制到英文路径，不会崩溃或吞字符。
- 国籍显示英文原名（如 `England`、`Cuba`），不提供中文译名，避免译名不一致。
- 52 项属性按字段级证据展示；未验证字段在比较矩阵中会标记，不参与加权得分。
- 导出 CSV/XLSX 只导出当前筛选结果或显式选择的球员；不导出原始存档二进制。
- 国家队聚合质量行与字段注册行是**两个不可相加的口径**，UI 与文档分别展示。

## 8. 合规限制

- 不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或用户存档。
- PitchLens 是非官方项目，与 Sports Interactive / SEGA 无关联、未获授权或背书。
- 第三方依赖许可证见 [`DEPENDENCIES.md`](DEPENDENCIES.md) 与根目录
  [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)。
