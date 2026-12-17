# 已知限制（v1.2.0）

本文件列出 v1.2.0 源码与文档阶段**明确保留**的限制。v1.2.0 尚未提交 git tag、
发布 GitHub Release 或重新生成安装包；完整状态见 [`RELEASE_NOTES_v1.2.0.md`](RELEASE_NOTES_v1.2.0.md)。

## 1. 平台与发布状态

- 目标平台仍是 Windows 11 x64；不支持 macOS、Linux、ARM64 或 32 位 Windows。
- 本轮验证的是源码类型检查、前端构建、mock E2E 与后端 pytest；没有重新打包 sidecar，
  也没有生成安装包、哈希或发布产物。打包仍以维护者执行并验收的结果为准。
- 真实存档只读：导入前复制副本并校验 SHA256，原件不被修改；删除导入记录只删副本对应的
  导入数据集，不删原 FM 存档。

## 2. 存档兼容性与字段证据范围

- build `27.1.1+2511875` 是当前唯一做过字段级人工验收的 build；证据不继承到其他 build，
  其他 build 保持实验性，字段仍按实际 `field_quality` 显示。
- 目标 build 上：`contract.end`（`contract.expiry`）与 `Player.transfer_value` 的 fmsave
  状态为 verified，按来源注明；CA/PA 仍按既有人工对拍决策仅在目标 build 生效。
- 2026-12-17 用户提供的 17 人游戏内对拍显示：`contract.start`、`contract.wage`、玩家
  `club_name`、玩家 `unique_id` 各 **17/17 一致**，因此仅在该目标 build 上按 PitchLens
  人工对拍升级为 verified，并在说明中保留“fmsave 原始状态 unconfirmed”；证据见
  [`v1.2.0_manual_validation.md`](v1.2.0_manual_validation.md)。
- `age` 对拍为 **15/17 逐值一致**（S01 存档 21 / 游戏 22；S09 存档 22 / 游戏 23），
  用户确认两例差 1 源于测试存档与游戏存档的时间差并接受，因此同样仅在目标 build 上按
  PitchLens 人工对拍升级为 verified；证据 CSV 保留 2 条“不一致”原始记录，结论不宣称
  不同存档时点的年龄全等。俱乐部自身的 `unique_id` 等其他字段不随球员字段升级。空白模板见
  [`audits/v1.2.0_manual_validation_template.csv`](audits/v1.2.0_manual_validation_template.csv)。
- `uid` / `player_uid` 是本地行主键，用于快照、收藏夹和比较引用；`unique_id` 是独立的
  游戏世界编号，界面单列为“Unique ID（球员唯一编号）”，两者不互相替代。
- `transfer_value` 与 `contract.wage` 保留原始存储整数，不换算成游戏货币；界面和导出字段名
  以 `_raw` 标明，并注明“存档存储单位 / 未转换”。合同日期缺失保持 NULL，不填 0 或假日期。

## 3. 数据质量口径

- `missing` 永不显示为 0；`not_applicable` 单独呈现（N/A），不参与可用性分母；
  `unconfirmed` 始终带虚线、空心、斜纹或文字角标，不能只靠颜色区分。
- 字段注册表口径（`entity_uid='*'`，回答“字段定义的状态”）与实体×字段口径
  （回答“每个具体实体的字段状态”）分母不同，不能相加；导入页分别展示并写明说明。
- 历史导入若没有逐字段质量行，页面按后端实际返回值显示，不为它推断历史状态。
- 位置评分是 PitchLens 后端基于属性权重的**编辑性位置评分**（15 个主位置，0–20 / 0–100），
  不是 FM 官方评分，也不是位置熟练度或角色评分；角色评分继续独立保留。必需属性缺失时
  显示“无法计算/缺失”，不补 0；含 unconfirmed 属性时保留计算并标未确认。
- 属性差距矩阵只统计当前所选球员中 verified / unconfirmed 的数值，排除 missing 与 N/A；
  不提供队内或位置基准比较，不把编辑性权重称为官方 verified。
- 国籍显示英文原名；未命中映射表时回退 `#<nation_id>`，不伪造中文译名。

## 4. 导入记录删除与 Shortlist / 预设

- 最后一个导入、`running` 中的导入不可删除；删除当前导入时前端先切换到其他可用导入，
  后端也独立拒绝非法请求。数据库删除在单事务中执行，并启用 `PRAGMA foreign_keys=ON`。
- Shortlist 与比较预设采用“保留用户编排、松散引用”策略：不随导入级联删除，不设指向
  导入的外键；读取时只展示仍存在的球员。若后续产品希望自动清理或隐藏失效条目，应另立
  任务确认，不在 v1.2.0 擅自改动用户数据。
- 当前是单窗口桌面应用，不提供跨窗口实时同步；并发切换时以删除后的刷新结果为准。
- Shortlist 仍只有后端 RPC API，没有独立 UI 入口；比较方案 UI 不受影响。

## 5. 尚未实现的路线图功能

- 不监视存档目录，不会在游戏保存后自动重导或提示“存档已更新”；仍需手动选择存档。
- 没有 Dashboard / 概览首页、球员成长趋势、跨存档对比。
- 不新增联网请求，不把球员数据发送到外部服务；继续本地优先。
- 旧色块热力图（`HeatmapPanel`）已从比较页移除，由属性差距哑铃/区间条矩阵替代；
  旧实现仅保留在 git 历史中。

## 6. 合规限制

- 不包含 Football Manager 官方 Logo、官方 UI 素材、官方数据库或用户存档。
- PitchLens 是非官方项目，与 Sports Interactive / SEGA 无关联、未获授权或背书。
- 第三方依赖许可证见 [`DEPENDENCIES.md`](DEPENDENCIES.md) 与根目录
  [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)。
