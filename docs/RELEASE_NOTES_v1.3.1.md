# PitchLens v1.3.1 发布说明

> **状态**：`PUBLISHED`（2026-12-28）：源码已推送到 GitHub `main`（tag `v1.3.1`，提交
> `a5749c0`），并创建 GitHub Release：
> <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.1>
> （资产：安装包、免安装 ZIP、SHA-256 校验文件）。本文件记录构建时的真实产物数值与验证
> 结果；发布状态于发布后更新，构建均未签名。

- **版本**：`1.3.1`（`apps/desktop/package.json`，构建期注入 Renderer、侧栏与安装包）
- **发布类型**：正式版（v1.3.0 后的问题修复与功能增强）
- **平台**：Windows 11 x64
- **基线**：v1.3.0（2026-12-23 发布）；发布记录见
  [RELEASE_NOTES_v1.3.0.md](RELEASE_NOTES_v1.3.0.md)
- **性质**：非官方项目，无 SI / SEGA 授权或背书

## 亮点

### 球员详情：队内地位与合同类型正确解码

- fmsave 将 `contract.squad_status` 与 `contract.kind` 提供为 `{label, raw}` 编码对象；
  v1.3.0 页面把它们直接字符串化，显示 `[object Object]`。v1.3.1 前端按中文标签表解码：
  - 队内地位 `squad_status`：`star_player → 明星球员`、`important_player → 重要球员`、
    `regular_starter → 常规首发`、`squad_player → 一线队球员`、`impact_sub → 替补奇兵`、
    `fringe_player → 边缘球员`、`emergency_backup → 紧急替补`、
    `breakthrough_prospect → 突破性新秀`、`future_prospect → 未来新星`、
    `youngster → 年轻球员`、`b_team_regular → B 队常规球员`、
    `first_choice_goalkeeper → 一号门将`、`cup_goalkeeper → 杯赛门将`、
    `domestic_cup_goalkeeper → 国内杯赛门将`、`continental_cup_goalkeeper → 洲际杯赛门将`、
    `backup → 替补门将`、`goalkeeper_emergency_backup → 门将紧急替补`、
    `surplus_to_requirements → 冗余球员`；
  - 合同类型 `kind`：`full_time → 全职合同`、`youth → 青年合同`；
  - 未知代码显示 `未知（代码 N）`（保留 raw 数字），旧版字符串值直通，空值显示 `—`。
- 中文标签是 PitchLens 编辑映射，不是存档内的官方中文本地化；原始 `label` / `raw` 仍保留。
- 旧版本已导入的数据库无需迁移即可正确显示这两项。

### 球员详情：身价状态语义化，不再误报缺失

- 导入时读取 fmsave `Player.transfer_value_state` 并随合同 JSON 持久化为 `value_state`；
  `player.get` 的 `contract.value` 一并返回该状态。显示规则：

  | `value_state` | 存档含义 | 界面显示 | 字段状态 |
  | --- | --- | --- | --- |
  | `ok` | 真实身价数值 | 万/亿简写（如 `9025万`、`1.2亿`） | 保持导入质量状态 |
  | `placeholder` | 300,000,000 占位值，代表非卖品 | `非卖品`（不显示 3 亿） | 不再归入 `missing`；原状态为 `missing` 时用 `unconfirmed` |
  | `unset` | 存档尚未评估 | `未评估` | 同上，附说明文字 |
  | `zero` | 存档存储 0 | `0` | 同上，附说明文字 |

- 哨兵状态（非卖品 / 未评估 / 0）是已发布数据而不是缺失值，因此不再出现在“缺失字段”列表。
- 真实存档（2028-02-24，42,491 名球员）验证分布：`ok` 33,007、`placeholder` 1,113、
  `zero` 7,561、`unset` 280、无合同 530；Lamine Yamal 的契约为
  `value: null, value_state: "placeholder", squad_status: "star_player", kind: "full_time"`，
  页面显示「明星球员 / 全职合同 / 非卖品」。
- `value_state` 是导入时写入的新字段，没有数据库表结构迁移；旧导入记录不会自动回填，
  需要旧记录显示「非卖品 / 未评估」时须删除该导入记录后重新导入同一存档（删除只影响
  PitchLens 数据集，不删原存档；对同一文件重复导入按既有幂等规则返回原记录）。

### “我的俱乐部”：多战术槽位

- 每个导入最多保存 **5 个**独立战术槽位（至少保留 1 个，名称最长 24 字符）：
  - 切换槽位：每个槽位独立保存阵型、首发、职责与有球/无球阶段，互不影响；
  - 重命名：空白名称在失焦时恢复为默认名（`阵型 N`）；
  - 新增槽位：默认阵型（4-2-3-1 DM Wide）并自动排阵；
  - 复制当前：复制阵型、首发、职责与阶段，命名如 `阵型 2 副本`（重名时追加序号），
    复制后独立编辑；
  - 删除当前槽位：回退到相邻槽位；达到 5 个时新增与复制按钮禁用。
- 槽位卡片展示迷你球场、名称、阵型、综合契合、已排人数与阶段；全部槽位与当前活动槽位
  持久化在 `localStorage`（`pitchlens.myclub.v1:{importId}`），刷新/重启后恢复。
- v1.3.0 的单槽位旧状态自动迁移为第一个槽位（`阵型 1`），旧字段继续保留兼容。

### 其他

- `.gitignore` 增加本地实验通道忽略规则（`/scripts/experimental-*.ps1`、`/*实验版*.bat`、
  `/var/experimental/`），确保本地实验版启动脚本与隔离数据不会被提交或上传到 GitHub。
- Electron 主进程支持 `PITCHLENS_EXPERIMENTAL=1` 时窗口标题显示「PitchLens 实验版」并记录
  启动日志；默认构建行为不变。

## 如何运行

### 方式一：免安装包（推荐）

无需安装 Python、Node.js 或 pnpm，整个文件夹保持在一起即可：

```powershell
# 在仓库根目录直接启动免安装版
Start-Process -FilePath "apps\desktop\release-v1.3.1\win-unpacked\PitchLens.exe"
```

也可以把 `apps/desktop/release-v1.3.1\PitchLens-1.3.1-win-x64-unpacked.zip`
完整解压到任意目录，再运行其中的 `win-unpacked\PitchLens.exe`（或双击
`启动 PitchLens v1.3.1.bat`）。

### 方式二：NSIS 安装包

```powershell
Start-Process -FilePath "apps\desktop\release-v1.3.1\PitchLens-Setup-1.3.1-x64.exe"
```

本版本未做代码签名，Windows SmartScreen 可能提示；安装/卸载/升级流程未在本轮冒烟。

### 方式三：源码开发模式（Vite 热更新）

需要 Node.js、pnpm 与 Python 3.12+（搭建见 [DEVELOPMENT.md](DEVELOPMENT.md)）：

```powershell
.\scripts\dev-start.ps1 -SeedDemo
```

`-SeedDemo` 会重建合成演示数据库；也可以在应用内「导入存档」选择自己的 FM27 `.fm` 存档。

### 启动后怎么看这些修复

1. **队内地位 / 合同类型 / 非卖品**：打开「球员库」→ 演示库球员 900002「Demo Striker」，
   「合同」卡片显示 `明星球员`、`全职合同` 与 `非卖品`，不再出现 `[object Object]`，
   「缺失字段」不再包含身价。真实存档中导入后查看任意有合同球员即可。
2. **我的俱乐部多槽位**：进入「我的俱乐部」→ 输入俱乐部名称进入战术室 → 顶部「战术槽位」
   区可新增、复制、重命名、切换与删除槽位，最多 5 个。

## 验证结果（2026-12-28）

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过（仅既有 renderer chunk 体积提示） |
| `pnpm exec playwright test --project=mock` | **51 passed**（2.6m；46 条既有 + `my-club.spec.ts` 新增 2 条多槽位/旧状态迁移 + `profile.spec.ts` 新增 3 条编码值解码/哨兵身价/合同行展示） |
| 后端 `pytest tests -q --ignore=tests/test_performance.py` | **187 passed, 3 skipped**（18.27s；跳过项为 3 条需要本机真实存档的可选夹具；`tests/test_performance.py` 未复跑） |
| 真实存档验证（2026-12-28，本地临时库） | 42,491 名球员的 `contract.value_state` 全部为有效值（ok 33,007 / placeholder 1,113 / zero 7,561 / unset 280 / 无合同 530）；Electron 真实页面确认 Lamine Yamal 显示「明星球员 / 全职合同 / 非卖品」，`zero` 与 `unset` 示例分别显示 `0`、`未评估` |
| 打包 sidecar `--check-bundle` | 通过：`frozen=true`、5 个 Alembic 迁移、229 条国家映射、fmsave 0.17.0 |
| `scripts/verify-sidecar.py`（打包 sidecar） | 退出码 0；`save.list` / `role.list` 成功，stdout 仅协议消息，fresh DB 迁移可读；schema head `d6a2f7c18e4b` |
| 打包版启动冒烟（unpacked） | 通过：侧栏版本号 `v1.3.1`、5 个导航；演示库球员 900001 身价仍显示 `9025万`（状态 `unconfirmed`、不含原始数字或星号）、周薪 `8001`、属性配色图例可见；Demo Striker（900002）显示 `明星球员` / `全职合同` / `非卖品`（状态 `unconfirmed`、不含 `3亿` 与 `[object Object]`），身价不在缺失字段中；零控制台/页面错误、退出后无新增残留 sidecar 进程 |
| ZIP 完整性 | 通过：169 个条目（含 7 个目录）；解压得 162 文件 / 418,947,512 B（无 `resources/elevate.exe`）；`PitchLens.exe`、`app.asar`、sidecar exe 哈希与 `win-unpacked/` 一致 |
| `app.asar` 内容 | 仅 `dist/**` 与 `package.json`（6 个文件，无 `.map`、`node_modules`、`docs`）；内嵌 `package.json` 版本 `1.3.1`、`main: dist/main/main.cjs`；`dist/renderer/index.html` 无内联脚本；renderer bundle 含 `非卖品`、`未评估`、`明星球员`、`全职合同`、`战术槽位`、`tactics.catalog`、`value_state`、`squad_status`、`contract-row-` |

新增自动化测试覆盖：

- `profile.spec.ts`：
  - “coded contract values decode to readable labels”：`star_player` / `youngster` /
    `full_time` / `youth` 中文映射、未知代码 `未知（代码 N）`、旧字符串直通与 `null → —`；
  - “sentinel transfer-value states have explicit display text”：`placeholder → 非卖品`、
    `unset → 未评估`、`zero → 0`、`ok → 2.9亿`、无状态返回 `null`；
  - “contract rows show squad status, contract type and not-for-sale value”：Demo Striker
    显示 `明星球员` / `全职合同` / `非卖品`（状态 `unconfirmed`）、无 `[object Object]`、
    不含 `3亿`，身价不在缺失字段中。
- `my-club.spec.ts`：
  - “multiple tactic slots keep independent formation, lineup, roles and phase”：初始 1/5
    与删除禁用、重命名、新增、复制、独立编辑、5 个上限时新增/复制禁用、删除回退相邻槽位、
    空白名称恢复默认、刷新后恢复全部槽位与当前选择；
  - “legacy single-slot state restores as the first tactic slot”：v1.3.0 单槽位状态迁移。
- 后端：
  - `test_adapter.py::test_adapter_preserves_transfer_value_state_and_coded_contract_values`：
    验证 `ok` / `unset` / `placeholder` / `zero` 四种状态与 coded `squad_status` / `kind`；
  - `test_player_detail.py::test_contract_coded_values_and_not_for_sale_state_are_exposed`：
    验证详情接口保留 coded 对象、`value_state=placeholder`、状态 `unconfirmed`、说明含
    “not for sale”、不在缺失字段中。
- 既有用例稳定性：修正 `verification-provenance.spec.ts` 质量明细分页用例的加载等待，先等待
  第 1 页数据渲染完成再翻页，避免因加载竞态跳过含 `user_override` 的第 1 页；仅测试调整，
  不改产品代码。

## 构建产物（2026-12-28）

本地 Windows x64 构建，均**未代码签名**（无证书，SmartScreen 可能提示）；产物位于
gitignored 目录 `apps/desktop/release-v1.3.1/`，不随源码提交，已作为 v1.3.1 GitHub Release
附件上传。v1.3.0 及更早版本的产物保留在各自旧目录中。

| 产物 | 本地路径 | 大小 | SHA-256 |
| --- | --- | --- | --- |
| NSIS 安装包 | `apps/desktop/release-v1.3.1/PitchLens-Setup-1.3.1-x64.exe` | 141,935,453 B（135.36 MiB） | `79ab54d69eb29d695ff807c9aaddfde494561c0ab621cb82e601b015122e8349` |
| 免安装包 | `apps/desktop/release-v1.3.1/PitchLens-1.3.1-win-x64-unpacked.zip` | 181,732,161 B（173.31 MiB） | `e00bd8c6be832e528e9c1b4cbb4f39e98cb94da966812325f7352664d067e3c7` |
| 一键启动脚本 | `apps/desktop/release-v1.3.1/启动 PitchLens v1.3.1.bat` | — | 启动 `win-unpacked\PitchLens.exe` |

unpacked `win-unpacked/`（162 文件，418,947,512 B；按便携包惯例移除了
NSIS 阶段生成的 `resources/elevate.exe`）：

| 文件 | SHA-256 |
| --- | --- |
| `win-unpacked/PitchLens.exe`（250,810,880 B；ProductVersion 1.3.1.0 / FileVersion 1.3.1） | `6038cbfdaa5acb1dfa1b9326156cb2243c2ec416a75d419940c17116967b9413` |
| `win-unpacked/resources/app.asar`（1,389,245 B；仅 `dist/**` 与 `package.json`） | `cb3f25dde3071355ef20cec3203f8895dd9ac79401a1b0530b0e6cf38229e318` |
| `win-unpacked/resources/sidecar/pitchlens-backend/pitchlens-backend.exe`（12,278,328 B） | `29092dcc3980dfdb3bc3a34dd75ded52679af91eea8890bf9b252e7e42d50771` |

- 构建来源：后端源码在 v1.3.1 有改动（`value_state` 与详情字段），因此本次使用
  `scripts/build-installer.ps1 -OutputDir release-v1.3.1` 重新构建了 PyInstaller onedir
  sidecar（未传 `-SkipSidecar`），再构建前端与 NSIS 安装包（electron-builder 26.18.0、
  Electron 45.6.1、NSIS x64）。
- schema 迁移 head：`d6a2f7c18e4b`（与 v1.2.0 / v1.3.0 相同，无新迁移）。
- `apps/desktop/release-v1.3.1/` 同时包含 `TESTING.txt`、`unpacked-report.json`、
  `SHA256SUMS.txt`、`release-report.json` 与 `builder-debug.yml`。
- 未执行：代码签名、安装/卸载/升级流程冒烟、完整真实存档 packaged E2E。冒烟时机器上已有
  来自 `D:\PitchLens` 的既有 sidecar 进程也不受影响，本轮确认打包冒烟前后没有新增残留进程。

## 字段证据状态

v1.3.1 未改动字段注册表、验证台账与字段质量口径；字段证据状态与 v1.2.0 / v1.3.0 相同，
详见 [RELEASE_NOTES_v1.2.0.md](RELEASE_NOTES_v1.2.0.md) 的“字段证据状态”一节。本轮仅：

- 在合同 JSON 中新增 `contract.value_state`（导入时写入），并让 `player.get` 的
  `contract.value` 返回该状态；
- 对哨兵状态不再按 `missing` 展示（保留导入质量状态；若原状态为 `missing` 则用
  `unconfirmed`），并附上原始存档语义说明；不改变字段注册表或 `field_quality` 中的原始记录；
- 前端对 `squad_status` / `kind` 的 coded 对象做显示层解码，不改变原始存档值。

## 升级说明

- 无数据库迁移、无 RPC 方法变化（仍为 24 个），v1.2.0 / v1.3.0 的本地数据库可直接使用；
  schema head 仍为 `d6a2f7c18e4b`。
- 队内地位与合同类型在旧导入记录上即可正确显示；`value_state` 旧导入记录不会自动回填，
  如需「非卖品 / 未评估」等状态，请删除旧导入记录后重新导入同一存档。
- 安装包 appId 与旧版相同（`com.pitchlens.desktop`）；从旧版覆盖安装/升级的流程本轮未冒烟。
- “我的俱乐部”槽位仍保存在 Renderer 的 `localStorage`（按导入 ID 区分），不写入 SQLite；
  v1.3.0 单槽位状态读取时自动迁移为第一个槽位。

## 已知限制

- 身价 `万` / `亿` 简写是表现层格式化，不是货币换算或官方身价读数；最多 1 位小数，
  四舍五入；缺失值仍显示 `—` / `N/A`。
- 非卖品（300,000,000 占位）/ 未评估 / 0 是存档哨兵状态，不代表可成交身价；中文标签
  （含队内地位、合同类型）为 PitchLens 编辑映射，未知代码保留为 `未知（代码 N）`。
- “我的俱乐部”的职责说明、契合权重为 PitchLens 编辑内容，不是 Sports Interactive 官方数据；
  每导入最多 5 个战术槽位，只存本机 `localStorage`，不支持导出/分享/跨存档携带/并排对比。
- 其余限制见 [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)。
- 产物未签名；安装/卸载/升级流程与完整真实存档 packaged E2E 未执行。

## 发布前检查清单

- [ ] 人工审阅本发布说明与已知限制，确认不把表现层格式化/编辑内容写作官方数据。
- [x] 已执行 `scripts/build-installer.ps1 -OutputDir release-v1.3.1`（重建 sidecar），并记录
  实际产物名称、字节数与 SHA-256（见“构建产物”）；2026-12-28 本地构建。
- [x] `pnpm typecheck`、`pnpm build`、Playwright mock 51 条通过；后端非性能 187 条通过
  （2026-12-28 复跑）。
- [x] 打包 sidecar `--check-bundle`、`verify-sidecar.py`、unpacked 启动与合同字段冒烟、ZIP
  完整性校验通过。
- [ ] 确认 Windows 11 x64 安装/卸载/升级冒烟（本轮未执行）。
- [x] 2026-12-28 已由维护者确认并执行：推送 `main` 与 tag `v1.3.1` 到 GitHub，创建
  GitHub Release <https://github.com/CharlesLan06/PitchLens-FM27-Scout/releases/tag/v1.3.1>，
  并上传 `PitchLens-Setup-1.3.1-x64.exe`、`PitchLens-1.3.1-win-x64-unpacked.zip` 与
  `PitchLens-1.3.1-SHA256SUMS.txt`（内容同本地 `SHA256SUMS.txt`）。
