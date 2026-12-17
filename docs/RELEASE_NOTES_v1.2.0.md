# PitchLens v1.2.0 发布说明（草稿）

> **状态**：`READY_TO_PUBLISH: SOURCE_READY`（源码、文档与回归测试就绪；尚未打 tag、构建安装包或发布）。
> **PUBLISHED: NO**。本文件是发布草稿，不构成已发布声明，也不包含虚构的安装包大小、校验和、日期或下载链接。

- **版本**：`1.2.0`（`apps/desktop/package.json`；仍由构建期注入）
- **计划发布日期**：2026-12-16
- **平台**：Windows 11 x64
- **基线**：v1.1.0；无官方授权或背书

## 亮点

### 界面：Design System V2

- 集中语义令牌：surface-0/1/2、border subtle/strong、text primary/secondary/muted/inverse、
  accent/hover/subtle、focus-ring、warning/danger/info，以及 verified/unconfirmed/missing/
  not_applicable 四态语义色与 6 色数据系列。
- 亮暗主题均为完整设计：校准对比度，统一 150–180ms 过渡、间距、圆角、控件高度、表格行高与
  焦点态；采用平铺表面 + 1px 边框，不使用渐变按钮、霓虹发光、重阴影或大 Hero。
- 紧凑桌面壳：220px 侧栏、顶栏、4 个主导航；版本号动态注入；保留筛选状态恢复、CA/PA 200、
  年龄无固定限制与既有测试选择器。
- 四态继续以实心/空心、虚线、斜纹与文字共同表达，不依赖颜色；键盘 `focus-visible` 与
  Dialog 焦点陷阱可用。
- ECharts 不再保存硬编码亮暗色表，改为 `readChartTokens(theme)` 读取计算后的语义令牌；
  雷达图与角色图在主题切换后重绘。

### 导入页 V2 与安全删除

- 四段结构：导入头部、当前导入概览、数据质量概览、导入记录。
- 概览第一行展示球员数、俱乐部数、国家数与导入耗时；第二行展示游戏 build、存档摘要与年龄
  分布。主统计与元数据使用不同密度，不编造数据。
- 数据质量展示真实字段总数、四态计数、百分比与带纹理的分段条；点击状态卡调用后端
  `save.quality_fields`（注册表 `entity_uid='*'` 口径）分页查看字段行、状态与证据说明。
- 导入记录展示存档名、build、球员数、俱乐部数、耗时、时间戳、状态与实验性标签；选中高亮、
  hover 与普通/实验性分区清晰。
- **删除导入记录**（`save.delete`）只删除 PitchLens 中该 `import_id` 的球员、俱乐部、国家
  快照与字段质量行；**不会删除原始 FM 存档**。当前导入删除前由后端与 UI 切换到可用替代项；
  最后一个导入与运行中的导入禁止删除；失败回滚且不删半截数据。
- Shortlist 与比较预设属于独立用户数据，不随导入删除级联；Shortlist 成员仍保留对旧
  `player_uid` 的 ID 引用，不保证跨导入可解析（与删除策略一致）。

### 字段与数据质量

- 新增可空列 `save_player_snapshots.contract_end_date`（Alembic `c4e8a1f2d6b0`）；
  `player.get` 的合同到期日使用 `contract.expiry` 与真实证据状态，缺失为 `null`，不填 0 或假日期。
- 新增/更新导出列 `contract_end_date`、`contract_wage_raw`、`contract_transfer_value_raw`；
  带 `raw` 的金额列保持存档原始存储单位，UI 也明确标注“未转换”，不静默充当游戏货币。
- `uid` / `player_uid` 是 PitchLens 本地行键；`unique_id` 是独立的游戏内球员编号，详情展示
  “Unique ID（球员唯一编号）”，两者不混用。

### 位置评分与属性差距矩阵

- 后端补齐 15 个位置评分的属性权重（GK、SW、DL、DC、DR、DM、ML、MC、MR、AML、AMC、AMR、
  STC、WBL、WBR）；与官方评分无关，也不等同于位置熟练度。权重来源为公开标注的 PitchLens
  编辑权重，详见 [v1.2.0_task3_position_matrix.md](v1.2.0_task3_position_matrix.md)。
- 缺少必需属性时返回无法计算（不补 0）；含 unconfirmed 输入时保留评分并带未确认标记。
- 旧 `HeatmapPanel` 色块网格与 `heat.ts` 已删除；默认改为“属性差距哑铃/区间条矩阵”：
  按技术/精神/身体/门将折叠分组，1–20 属性轴，2–6 名球员以形状 + 颜色 + 文字区分；
  每行显示各球员值、min/max/mean、差距与排名，全部由 Python 后端计算。
- missing/N/A 不画在 0 轴、不参与统计；missing 显示“—”与“缺失”，unconfirmed 使用空心
  虚线标记、斜纹图例与“未确认”文字；支持悬停与键盘聚焦查看完整读数。

## 验证结果

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm build` | 通过（Vite 构建成功；仅有既存的 >500kB chunk 体积提示） |
| `pnpm exec playwright test --project=mock` | **36 passed** |
| 后端 `pytest -q` | **164 passed, 3 skipped**（含 2026-12-17 人工对拍升级后的字段验证测试；跳过项为需要本机真实存档 fixture 的既有用例） |
| 后端迁移/字段/删除专项 | 迁移升级与幂等、质量字段下钻、位置评分、导入事务删除均有自动化覆盖 |
| 桌面截图 | 52 张，亮/暗 × 1280×800、1440×900、1600×900、1920×1080，断言无水平溢出 |

关键前端回归包括：`security.spec.ts`（2）、`theme.spec.ts`（2）、`ca-pa.spec.ts`（2）、
`age-range.spec.ts`（1）、`library-state.spec.ts`（2）、`import-v2.spec.ts`（4）、
`import-delete.spec.ts`（3）、`visual-states.spec.ts`（4）、
`final-consistency.spec.ts`（1）。未删除既有测试。

## 字段证据状态（必须随发布保留）

| 字段 / 主题 | 当前状态 | 依据 / 边界 |
| --- | --- | --- |
| CA / PA | 目标 build 上 `verified` | 既有 17/20 人工对拍（`docs/ca_pa_validation.md`）；其他 build 不继承 |
| `contract.end` → 合同终止日期 | 目标 build 上 `verified` | fmsave 字段状态为 verified；数据库列可空 |
| `transfer_value` | 仅 FM27 `27.1.1+2511875` 上 `verified` | fmsave `field_status=verified`；原始存储单位，无货币换算 |
| `contract.start` | 目标 build 上 `verified`（PitchLens 人工对拍） | fmsave 原始状态 unconfirmed；2026-12-17 17/17 一致（游戏 `YYYY/M/D` 归一为同一日历日）；其他 build 不继承 |
| `contract.wage` | 目标 build 上 `verified`（PitchLens 人工对拍） | fmsave 原始状态 unconfirmed；2026-12-17 17/17 一致；展示原始存储单位、不换算 |
| 俱乐部名称（球员 `club_name`） | 目标 build 上 `verified`（PitchLens 人工对拍） | fmsave 原始状态 unconfirmed；2026-12-17 17/17 一致；不推广到俱乐部其他字段 |
| Unique ID（球员 `unique_id`） | 目标 build 上 `verified`（PitchLens 人工对拍） | fmsave 原始状态 unconfirmed；2026-12-17 17/17 一致；与本地 `uid`/`player_uid` 严格区分 |
| 年龄（球员 `age`） | 目标 build 上 `verified`（PitchLens 人工对拍） | fmsave 原始状态 unconfirmed；2026-12-17 对拍 15/17 逐值一致（S01、S09 各差 1），用户确认差异源于测试存档与游戏存档的时间差并接受；CSV 保留 2 条“不一致”原始记录 |
| 位置评分 | 计算值（非官方评分） | PitchLens 公开的编辑权重；不等于官方评分或位置熟练度 |
| 国籍名映射 | 229/251 已映射；22 个历史条目不适用 | 不参与国家完整率统计 |

> `unconfirmed` 字段若获得真实人工对拍，应先在证据文件中记录 build 范围与审核结论，再修改
> `field_quality` 元数据；本轮没有伪造任何 verified 升级。

## 已知限制与待人工确认项

1. **人工对拍后续项**：2026-12-17 的 17 人对拍已完成并记录在
   [v1.2.0_manual_validation.md](v1.2.0_manual_validation.md)，其中 `contract.wage`、
   `contract.start`、玩家 `club_name`、玩家 `unique_id` 与 `age` 仅目标 build 升级为
   人工 verified，说明保留 fmsave 原始 `unconfirmed`。`age` 为 15/17 逐值一致，另 2 例
   经用户确认源于存档时间差并接受；证据不宣称 17/17 数值全等。修正后的空白模板在
   [audits/v1.2.0_manual_validation_template.csv](audits/v1.2.0_manual_validation_template.csv)。
   样本随机性未记录，结论不宣称总体统计代表性。
2. **单位**：`transfer_value` 与 `contract.wage` 是存档存储单位，未换算；UI 与导出列已明确标示。
   在取得可靠换算规则前不做货币显示。
3. **位置评分**：仅为 PitchLens 15 个位置的透明属性权重评分，非 SI 官方评分；不覆盖位置
   熟练度原字段，也不把它称为官方 verified 评分。
4. **旧导入删除的引用语义**：删除不级联 Shortlist/比较预设（用户数据保留）；Shortlist UI
   尚未实现，成员可能引用已删除导入的 `player_uid`，这是已记录策略而非隐含保证。
5. **桌面优先**：仅验证 1280–1920 桌面宽度；未做移动端适配。
6. **未实现**：自动检测存档变化/增量重导、Shortlist UI、Dashboard、AI 球探助手。
7. **发布包**：本轮未构建或签名 v1.2.0 安装包，也未执行 `git push`、tag 或 GitHub Release；
   上线前需要人工确认是否构建安装包、签名与发布渠道。

## 升级说明

- 启动/测试时由 Alembic 自动升级：新增 `save_player_snapshots.contract_end_date` 可空列；
  既有导入行保持有效，旧数据的合同到期日可由规范化 JSON 的 `expiry` 回退读取。
- 数据库删除使用显式事务并按 `import_id` 清理从属快照；SQLite 连接启用
  `PRAGMA foreign_keys=ON`；不会触碰用户的原 FM 存档或其 SHA-256 来源副本。
- 已有 Shortlist、比较预设与筛选/主题偏好按既有逻辑保留。

## 发布前检查清单

- [ ] 人工审阅本发布说明与已知限制，确认不把 `unconfirmed` 字段写作 verified。
- [ ] 如需要 v1.2.0 安装包：执行 `scripts/build-installer.ps1`，记录实际产物名称、字节数与
  SHA-256（本文件当前不提供任何未经实测的安装包数值）。
- [ ] 确认 Windows 11 x64 安装/卸载/升级冒烟与既有发布流程一致。
- [ ] 由维护者决定是否创建 `v1.2.0` tag 与 GitHub Release；本仓库默认不自动发布。
