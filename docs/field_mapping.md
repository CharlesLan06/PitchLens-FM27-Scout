# 字段映射表：fmsave → PitchLens 标准字段（Task 1.5 / 文件 2）

> 测试类型：**代码级测试 + 模拟数据测试 + 真实 FM27 存档测试**。字段清单来自已安装的 `fmsave 0.17.0` 运行时
> （`field_status` / dataclass）；真实存档为 FM27 `27.1.1+2511875`（42,347 名球员、25,898 家俱乐部），
> 覆盖率与三态统计见 `docs/data_quality_report.json` 与 `docs/benchmark.md`。
> 本表同时定义 PitchLens 第一版的标准字段名，供 Task 2A 的 Adapter/DB schema 使用。
>
> **状态列是 fmsave 原始注册状态**。PitchLens 可在目标 build 上按单独证据覆盖部分字段：
> 规则入口为 `backend/pitchlens_backend/services/field_validation.py`；2026-12-17 的 17 人
> 对拍结果与 build 边界见 `docs/v1.2.0_manual_validation.md`（五项均已按人工对拍升级；
> 年龄的 2 例存档时点差异经用户确认接受）。

## 0. 约定

### 0.1 状态图例

| 状态 | 含义 |
| --- | --- |
| `verified` | fmsave 注册表标记为"已在游戏内验证语义"，且本次运行读到了值 |
| `unconfirmed` | fmsave 能读出，但未在游戏内验证语义（或没有注册状态） |
| `missing` | 本次运行中所有记录上该字段都为空/不可读；**不等于**该字段永远不可用 |
| `derived` | PitchLens 由其他字段计算，不直接存 fmsave 值 |
| `absent` | 存档结构里不存在，无法由 fmsave 提供 |

`verified` 只代表 fmsave 的验证结论；真实存档已确认"能读到"，但 CA/PA、姓名、俱乐部归属、合同工资等 `unconfirmed` 字段仍需按 Gate 1 要求在游戏内对拍语义（其中 CA/PA 已于 2026-12-05 在 build `27.1.1+2511875` 上完成 17/20 人工对拍并升级，见 `ca_pa_validation.md`、PL-DEC-025）。

### 0.2 单位与空值

- 属性显示值：1–20 整数；`raw_attributes`：1–100 整数（游戏内编辑可超界，fmsave 原样返回）。
- 位置评分：整数，`natural_positions` 取 ≥18，`accomplished_positions` 取 15–17，按评分降序。
- 身高：厘米。年龄：存档内游戏日期的整岁。日期：`datetime.date`（导出时 ISO 8601）。
- 金额：存档原始整数，币种/周期需产品确认（合同 `wage` 为 `unconfirmed`）。
- 空值统一为 `null`；PitchLens 不允许把 `null` 静默写成 0（PL-DEC-013）。

## 1. 球员（`save.players()` → `fmsave.Player`）

### 1.1 身份与基本信息

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| `player.uid` | `Player.uid` | int | unconfirmed | fmsave 的连接键；**不是**游戏 Unique ID；同一数据库的新生涯会变 |
| `player.unique_id` | `Player.unique_id` | int \| None | unconfirmed | 游戏数据库 Unique ID；跨生涯匹配用这个，但可能被复用 |
| `player.name` | `Player.name` | str \| None | unconfirmed | 展示名：common name → first+last → legal name |
| `player.first_name` | `Player.first_name` | str \| None | unconfirmed | |
| `player.last_name` | `Player.last_name` | str \| None | unconfirmed | |
| `player.common_name` | `Player.common_name` | str \| None | unconfirmed | 昵称/常用名，可能为空 |
| `player.full_name` | `Player.full_name` | str \| None | unconfirmed | 任一缺失则为 None |
| `player.legal_name` | `Player.legal_name` | str \| None | unconfirmed | |
| `player.birth_date` | `Player.birth_date` | date \| None | unconfirmed | |
| `player.age` | `Player.age` | int \| None | unconfirmed（fmsave）；目标 build 按 PitchLens 人工对拍 verified | 存档时点年龄；2 例时点差异经用户确认接受 |
| `player.nation_id` | `Player.nation_id` | int \| None | unconfirmed | 存档内国家 ID，无名称 |
| `player.second_nation_ids` | `Player.second_nation_ids` | tuple[int] | verified | 第二国籍 ID 列表 |
| `player.home_grown_nation_ids` | `Player.home_grown_nation_ids` | tuple[int] | verified | 青训国籍 |
| `player.home_grown_club_uids` | `Player.home_grown_club_uids` | tuple[int\|None] | unconfirmed | 青训俱乐部 uid，按关系列表顺序 |
| `player.home_grown_club_names` | `Player.home_grown_club_names` | tuple[str\|None] | unconfirmed | 与上一行同序 |
| `player.height_cm` | `Player.height_cm` | int \| None | unconfirmed | |

### 1.2 俱乐部/队伍上下文

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| `player.club_uid` | `Player.club_uid` | int \| None | unconfirmed | 当前俱乐部，关联 `Club.uid` |
| `player.club_name` | `Player.club_name` | str \| None | unconfirmed | 反规范化冗余，以 uid 为准 |
| `player.club_short_name` | `Player.club_short_name` | str \| None | unconfirmed | |
| `player.club_nation_id` | `Player.club_nation_id` | int \| None | unconfirmed | |
| `player.club_fa_nation_id` | `Player.club_fa_nation_id` | int \| None | unconfirmed | 所属足协国家 |
| `player.club_reputation` | `Player.club_reputation` | int \| None | verified | |
| `player.club_last_league_position` | `Player.club_last_league_position` | int \| None | verified | |
| `player.team_id` | `Player.team_id` | int \| None | unconfirmed | 俱乐部内队伍 id（一线队/青年队） |
| `player.team_slot` | `Player.team_slot` | int \| None | unconfirmed | |
| `player.team_club_uid` | `Player.team_club_uid` | int \| None | unconfirmed | |
| `player.team_club_name` | `Player.team_club_name` | str \| None | unconfirmed | |
| `player.club_join_date` | `Player.club_join_date` | date \| None | unconfirmed | 加入当前俱乐部日期 |

### 1.3 能力、声望、位置、脚、状态

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| `player.ca` | `Player.ability.current` | int | unconfirmed | **Current Ability；语义未验证** |
| `player.pa` | `Player.ability.potential` | int \| None | unconfirmed | Potential Ability；可能为 None |
| `player.pa_range_code` | `Player.ability.potential_range_code` | int \| None | unconfirmed | PA 区间编码，产品可不用 |
| `player.reputation_bucket` | `Player.reputation.bucket` | int | unconfirmed | |
| `player.reputation_home` | `Player.reputation.home` | int | verified | |
| `player.reputation_current` | `Player.reputation.current` | int | verified | |
| `player.reputation_world` | `Player.reputation.world` | int | verified | |
| `player.positions` | `Player.positions.gk..wbr` | 15×int | verified | 列名见下 |
| `player.natural_positions` | `Player.natural_positions` | tuple[str] | verified | ≥18 的位置代码，最佳优先 |
| `player.accomplished_positions` | `Player.accomplished_positions` | tuple[str] | verified | 15–17 |
| `player.left_foot` | `Player.left_foot` | int | verified | 1–20 |
| `player.right_foot` | `Player.right_foot` | int | verified | 1–20 |
| `player.raw_left_foot` | `Player.raw_left_foot` | int | verified | 1–100 |
| `player.raw_right_foot` | `Player.raw_right_foot` | int | verified | 1–100 |
| `player.condition_pct` | `Player.raw_condition` | int | verified | 原值 0–10000；除以 100 得百分比（`derived`） |
| `player.match_sharpness_pct` | `Player.raw_match_sharpness` | int | verified | 同上 |
| `player.transfer_value` | `Player.transfer_value` | int \| None | verified | 原始金额 |
| `player.transfer_value_state` | `Player.transfer_value_state` | enum | unconfirmed | ok/unset/placeholder/zero |
| `player.traits` | `Player.traits` | tuple[str] | verified | 习惯列表 |
| `player.trait_bits` | `Player.trait_bits` | int | verified | 位掩码 |
| `player.on_loan` | `Player.on_loan` | bool | verified | |
| `player.loan_parent_club_uid` | `Player.loan_parent_club_uid` | int \| None | unconfirmed | |
| `player.loan_parent_club_name` | `Player.loan_parent_club_name` | str \| None | unconfirmed | |
| `player.loan_start` | `Player.loan_start` | date \| None | verified | |
| `player.loan_end` | `Player.loan_end` | date \| None | verified | |
| `player.morale` | `Player.morale` | str \| None | unconfirmed | 仅在支持的 FM27 layout 有；FM26 为 None |
| `player.raw_morale` | `Player.raw_morale` | int \| None | unconfirmed | |
| `player.suspensions_count` | `len(Player.suspensions)` | int | derived | 详情用 `save.suspensions()` |

位置列：`gk, sw, dl, dc, dr, dm, ml, mc, mr, aml, amc, amr, stc, wbl, wbr`（15 列，`positions.<code>`）。
PitchLens 位置分组（derived）：GK→goalkeeper；SW/DL/DC/DR/WBL/WBR→defender；DM/ML/MC/MR→midfielder；AML/AMC/AMR/STC→attacker；否则 unknown。

### 1.4 性格 / 隐藏属性

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 |
| --- | --- | --- | --- |
| `player.personality.adaptability` | `Player.personality.adaptability` | int 1–20 | verified |
| `player.personality.ambition` | `Player.personality.ambition` | int 1–20 | verified |
| `player.personality.loyalty` | `Player.personality.loyalty` | int 1–20 | verified |
| `player.personality.pressure` | `Player.personality.pressure` | int 1–20 | verified |
| `player.personality.professionalism` | `Player.personality.professionalism` | int 1–20 | verified |
| `player.personality.sportsmanship` | `Player.personality.sportsmanship` | int 1–20 | verified |
| `player.personality.temperament` | `Player.personality.temperament` | int 1–20 | verified |
| `player.personality.controversy` | `Player.personality.controversy` | int 1–20 | verified |

（`Player.personality` 本身可为 None；组字段无独立 status，按成员字段判定。）

### 1.5 技术 / 门将 / 精神 / 身体 / 隐藏属性（52 项，全部 `verified`）

显示量纲 1–20；`raw_attributes.<name>` 为 1–100 原始值（同表镜像，未单列）。

| 属性 | 分组 | | 属性 | 分组 |
| --- | --- | --- | --- | --- |
| `crossing` | technical | | `anticipation` | mental |
| `dribbling` | technical | | `decisions` | mental |
| `finishing` | technical | | `one_on_ones` | goalkeeping |
| `heading` | technical | | `positioning` | mental |
| `long_shots` | technical | | `reflexes` | goalkeeping |
| `marking` | technical | | `first_touch` | technical |
| `off_the_ball` | technical | | `technique` | technical |
| `passing` | technical | | `flair` | mental |
| `penalty_taking` | technical | | `corners` | technical |
| `tackling` | technical | | `teamwork` | mental |
| `vision` | mental | | `work_rate` | mental |
| `handling` | goalkeeping | | `long_throws` | technical |
| `aerial_reach` | goalkeeping | | `eccentricity` | goalkeeping |
| `command_of_area` | goalkeeping | | `rushing_out` | goalkeeping |
| `communication` | goalkeeping | | `punching` | goalkeeping |
| `kicking` | goalkeeping | | `acceleration` | physical |
| `throwing` | goalkeeping | | `free_kick_taking` | technical |
| `strength` | physical | | `stamina` | physical |
| `pace` | physical | | `jumping_reach` | physical |
| `leadership` | mental | | `dirtiness` | hidden |
| `balance` | physical | | `bravery` | mental |
| `consistency` | hidden | | `aggression` | mental |
| `agility` | physical | | `important_matches` | hidden |
| `injury_proneness` | hidden | | `versatility` | hidden |
| `natural_fitness` | physical | | `determination` | mental |
| `composure` | mental | | `concentration` | mental |

> 表尺寸提示：共 52 行；左列 26 行、右列 26 行。PitchLens 字段名为 `attributes.<name>`，如 `attributes.finishing`。

## 2. 俱乐部（`save.clubs()` → `fmsave.Club`）

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| `club.uid` | `Club.uid` | int | unconfirmed | 关联键 |
| `club.unique_id` | `Club.unique_id` | int \| None | unconfirmed | |
| `club.name` | `Club.name` | str \| None | unconfirmed | 不唯一，禁止按名称关联 |
| `club.short_name` | `Club.short_name` | str \| None | unconfirmed | |
| `club.nation_id` | `Club.nation_id` | int \| None | unconfirmed | |
| `club.fa_nation_id` | `Club.fa_nation_id` | int \| None | unconfirmed | |
| `club.city_id` | `Club.city_id` | int \| None | unconfirmed | 无城市名 |
| `club.reputation` | `Club.reputation` | int \| None | verified | |
| `club.last_league_position` | `Club.last_league_position` | int \| None | verified | |
| `club.parent_club_uid` | `Club.parent_club_uid` | int \| None | unconfirmed | 卫星/母队关系 |
| `club.parent_club_name` | `Club.parent_club_name` | str \| None | unconfirmed | |
| `club.gender` | `Club.gender` | CodedValue | unconfirmed | 枚举，需 `.label` |
| `club.teams` | `Club.teams` | tuple[Team] | unconfirmed | 每队 `team_id/slot/club_uid/is_affiliate` |

## 3. 合同（`save.contracts()` → `fmsave.Contract`）

| PitchLens 字段 | fmsave 路径 | 类型 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| `contract.player_uid` | `Contract.player_uid` | int | unconfirmed | 关联 Player.uid |
| `contract.player_name` | `Contract.player_name` | str | unconfirmed | 冗余 |
| `contract.club_uid` | `Contract.club_uid` | int | unconfirmed | |
| `contract.club_name` | `Contract.club_name` | str | unconfirmed | |
| `contract.team_id` | `Contract.team_id` | int | unconfirmed | |
| `contract.wage` | `Contract.wage` | int | **unconfirmed** | 原始金额；周期/币种未验证 |
| `contract.start` | `Contract.start` | date | **unconfirmed** | |
| `contract.end` | `Contract.end` | date | **verified** | 到期日 |
| `contract.end_source` | `Contract.end_source` | enum | verified | contract / player_record / none |
| `contract.squad_status` | `Contract.squad_status` | CodedValue[SquadStatus] | verified | 用 `.label`（如 fringe_player）/`.raw` |
| `contract.kind` | `Contract.kind` | CodedValue[ContractType] | verified | full_time / youth |
| `contract.clauses` | `Contract.clauses` | tuple[Clause] | verified | 每条含 kind(verified)/value(verified)/parameter(unconfirmed) |
| `contract.on_loan` | `Contract.on_loan` | bool | verified | |
| `contract.loan_parent_club_uid` | `Contract.loan_parent_club_uid` | int \| None | unconfirmed | |
| `contract.loan_parent_club_name` | `Contract.loan_parent_club_name` | str \| None | unconfirmed | |
| `contract.loan_start` | `Contract.loan_start` | date \| None | verified | |
| `contract.loan_end` | `Contract.loan_end` | date \| None | verified | |
| `contract.event_count` | `Contract.event_count` | int | unconfirmed | |
| `contract.chain` | `Contract.chain` | tuple[ContractChainEntry] | verified(仅 end) | 历史链；wage/start 等 unconfirmed |
| `contract.competition_bonuses` | `Contract.competition_bonuses` | tuple | verified | |
| `contract.award_bonuses` | `Contract.award_bonuses` | tuple | verified | |

> 一名球员可能没有合同记录（自由球员、青年球员），也可能有多条历史合同；PitchLens 第一版取"当前合同"（`end` 最大或 `end_source != none`），规则在 Task 2A 固化。

## 4. 派生字段（PitchLens 计算，不直接来自 fmsave）

| PitchLens 字段 | 规则 | 依赖 | 状态 |
| --- | --- | --- | --- |
| `player.display_name` | `common_name` → `full_name` → `name` → `legal_name` → `"Unknown"` | Player.* | derived |
| `player.nationality_name` | `nation_id` 查外部映射表 | 外部数据 | absent（存档无名称） |
| `player.position_group` | 按 `natural_positions` 首个位置的组；空则 unknown | positions | derived |
| `player.condition_pct` | `raw_condition / 100` | raw_condition | derived |
| `player.contract_end` | 当前合同的 `end` | Contract.end | derived |
| `player.wage_display` | 仅当产品接受"未验证"时展示 `Contract.wage` | Contract.wage | unconfirmed |
| `club.nation_name` | `nation_id` 查外部映射 | 外部数据 | absent |
| `competition.name` | fmsave 需外部 `competition_names` CSV | 外部数据 | absent（默认 None） |

## 5. 不可用 / 不在第一版范围的字段

| 字段 | 原因 |
| --- | --- |
| 国籍名称、城市名称 | 存档只存 ID；需外部映射或游戏数据文件 |
| 赛事名称 | 同上；fmsave 默认返回 None |
| 球员头像、俱乐部徽章 | 官方素材，PL-DEC-016 禁止打包 |
| 实时伤病/训练明细（第一版非核心） | fmsave 提供部分 reader，但 Gate 1 未验证 |
| 游戏内"当前能力"星标/角色 | 游戏 UI 计算值，存档无直接字段 |

## 6. 与 `docs/data_quality_report.json` 的关系

- 本表给出字段的**语义与状态**；JSON 给出每个字段的 `verified/unconfirmed/missing` 判定、观测计数和 fmsave 注册表快照。
- JSON 的 `pitchlens_field` 命名与本表一致（`players.*` / `clubs.*` / `contracts.*` / `attributes.*`）。
- 任何 Task 2A 的 schema 变更都必须同步更新本表与 JSON 的 `schema` 版本。
