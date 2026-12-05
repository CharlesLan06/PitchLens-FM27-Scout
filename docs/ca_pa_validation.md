# CA/PA 人工对拍验收（20 人抽样）

> 本文件由 `backend/tests/manual/sample_ca_pa.py`（seed=20241205）生成；抽样只读数据库，
> 不修改任何球员数据、schema、parser 或 RPC。`CA_游戏内 / PA_游戏内 / 是否一致 / 备注` 由人工在游戏内核对后填写。

## 1. 测试目的

核对 PitchLens 通过 fmsave 读取的 **CA（当前能力）/ PA（潜力）** 与同一存档在游戏内保存时刻显示的值是否一致，
为 `ability.current` / `ability.potential` 从 `unconfirmed` 提升到 `verified`（PA 仅限固定 PA 样本）提供人工证据。

## 2. 数据集信息

| 项 | 值 |
| --- | --- |
| 存档文件 | `Lan Charles-阿斯顿维拉 (v03).fm` |
| 数据库 | `E:\DSH PitchLens Project\pitchlens\backend\var\real.db` |
| 导入 id | `b4146b03-2019-4eb3-bd6d-737b21f7bf82` |
| build | `27.1.1+2511875` |
| known_build | `false` |
| is_experimental | `true` |
| 导入完成时间（UTC） | `2026-12-05 05:22:31.752401`（国籍名映射后重导入；CA/PA 与旧导入逐行一致） |
| 存档内游戏日期 | `2027-09-23` |
| 球员总数 | 42347 |
| 当前游戏内赛季 | 用户确认已进行到**第 2 赛季**（存档保存时刻） |

## 3. TASK 1：PA 类型可识别性检查

### 3.1 `save_player_snapshots.pa` 实际分布

| 项 | 值 |
| --- | ---: |
| 记录数 | 42347 |
| 最小值 | 1 |
| 最大值 | 200 |
| 负数人数 | 0 |
| 等于 0 人数 | 0 |
| NULL 人数 | 0 |
| 正数人数 | 42347 |

（对照：CA 最小值 1，最大值 195。）

### 3.2 `field_quality` 中 `ability.potential_range_code` 的全部记录

| entity_type | entity_uid | field_name | status | note |
| --- | --- | --- | --- | --- |
| player | `*` | ability.potential_range_code | not_applicable | FM27 does not publish a meaningful potential range code; the field is not applicable rather than missing. |

说明：该字段在 `parser/mapping.py` 的 `NOT_APPLICABLE_FIELDS` 中；导入层把“present=0”的该字段标为
`not_applicable`（而不是 `missing`），并按偏差 #2 只写一条聚合行（`entity_uid='*'`）。因此这里**没有
42,347 条逐球员记录**是既有设计，不是聚合错误；逐球员层面的 present 计数结果就是 **0 / 42,347**。

### 3.3 fmsave 与 adapter 的映射

- `fmsave` 的 `Ability` 定义（`fmsave/models/players.py`）：`potential` 为 None 时表示存档存的是
  “potential range code”，此时 `potential_range_code` 保存负数代码；否则 `potential` 是具体正数。
- `fmsave/readers/players.py`：`potential_ability_raw < 0` → `Ability(current, None, raw)`；
  否则 → `Ability(current, raw, None)`。
- 本仓库 adapter：`potential = _bounded(getattr(ability, "potential", None), 0, 200)`；
  `potential_range_code = _bounded(..., 0, 255)`；越界/哨兵值归一为 `None`。adapter 没有把负数保留下来，
  因此若存档存在随机 PA 负值，落库后应表现为 `pa IS NULL`（而不是负数）。
- 直接读取源存档的原始值（本脚本自动执行）：共 42347 人：potential=None 0 人，负数 0 人，等于 0 人数 0 人，正数 42347 人，potential_range_code 出现次数 0 （无）。

### 3.4 结论

- `pa` 全部为正数（42347 / 42347），**无负数、无 0、无 NULL**；
- `ability.potential_range_code` 逐球员记录为 **0 / 42347**，只有一条 `not_applicable` 聚合行；
- 直接读取存档也未出现任何负数或 range code；
- 因此**无法从当前存档/数据库直接识别“固定 PA”与“随机 PA”**：存档在保存时刻已经把 PA 解析为具体正数，
  随机 PA 的负数标识没有保留在玩家记录里。

→ **采用方案 B**：全部样本 `PA可验证性 = unknown`，由用户在游戏内核对时判断。

## 4. 抽样方法与限制

- **总体**：42347 名球员（导入快照）。
- **排除**：姓名为空 10 人；自由球员（无俱乐部）2616 人
  （允许最多保留 1 人并标注，本批次未使用该配额）；同名球员保留 `unique_id` 最小者，剔除
  1643 人。重复 `player_uid` 去重后共 38078 人可分层。
- **种子**：`seed=20241205`；每个 CA 区间抽 5 人，按 `player_uid` 升序输入 `random.sample`；
  区间不足时从相邻区间补足（本批次各区间均 ≥ 5 人，未触发补足）。
- **分层**：

| 区间 | 可抽样人数 | 实际抽样 |
| --- | ---: | ---: |
| A：CA < 100 | 27723 | 5 |
| B：100 ≤ CA < 130 | 8179 | 5 |
| C：130 ≤ CA < 160 | 2066 | 5 |
| D：CA ≥ 160 | 110 | 5 |

- **PA 限制**：本批次全部为 `unknown`，可能包含随机 PA 球员。**若 PA 不匹配但 CA 匹配，不能直接判定
  fmsave 读取错误**；只有用户能在游戏内确认“固定 PA”的样本，才能用于 PA 一致率。
- 国籍名：本批次生成于国籍映射完成之前，因此输出 `#<nation_id>`；映射表（当时位于 `docs/nation_name_map.csv`，现已收敛为包内资源 `backend/pitchlens_backend/resources/nation_name_map.csv`）于 2026-12-05 补齐 227/251，后经用户确认 Monaco/Zanzibar 达到 229/229 适用国家，`#170 = Spain`、`#139 = England`、`#143 = France` 等，对拍本身不受影响。

## 5. 20 人对照表

| 序号 | player_uid | 姓名 | 年龄 | 国籍 | 俱乐部 | 最适位置 | CA_fmsave | PA_fmsave | PA可验证性 | CA_游戏内 | PA_游戏内 | 是否一致 | 备注 |
| ---: | ---: | --- | ---: | --- | --- | --- | ---: | ---: | --- | ---: | ---: | --- | --- |
| 1 | 2002092772 | José Vicente Alonso | 16 | #170 | 莱加内斯 | MC | 33 | 100 | unknown | 不可定位 | 不可定位 | — | 建议核对 U18 名单 |
| 2 | 2000514450 | Freddie Jolland | 18 | #139 | 剑桥联足球俱乐部 | MC | 62 | 117 | unknown | 不可定位 | 不可定位 | — | 建议核对 U18 名单 |
| 3 | 2000592675 | Antoine Tard | 18 | #143 | 克莱蒙足球俱乐部 | DM | 63 | 79 | unknown | 不可定位 | 不可定位 | — | 建议核对 U18 名单 |
| 4 | 43255235 | Davide Cipolletti | 26 | #150 | 泰拉莫 | DC | 82 | 88 | unknown | 82 | 88 | 一致 |  |
| 5 | 2000260917 | Jethro Medine | 20 | #139 | 伯明翰城足球俱乐部 | DR | 89 | 101 | unknown | 89 | 101 | 一致 |  |
| 6 | 28120042 | Lewis Fiorini | 25 | #167 | 基尔马诺克足球俱乐部 | MC | 103 | 137 | unknown | 103 | 137 | 一致 |  |
| 7 | 2000129448 | Lassana Diabaté | 24 | #26 | 德约利巴竞技俱乐部 | GK | 105 | 126 | unknown | 105 | 126 | 一致 |  |
| 8 | 2000198450 | Junior Zé | 21 | #172 | 布伦瑞克足球俱乐部 | AML | 108 | 121 | unknown | 108 | 121 | 一致 |  |
| 9 | 2000254423 | Samuel Nibombé | 20 | #131 | 摩纳哥足球俱乐部 | DM | 108 | 160 | unknown | 108 | 160 | 一致 |  |
| 10 | 2000191835 | Keyrol Figueroa | 21 | #107 | 曼斯菲尔德镇足球俱乐部 | STC | 113 | 133 | unknown | 113 | 133 | 一致 |  |
| 11 | 2000052704 | Matěj Jurásek | 24 | #137 | 诺维奇城足球俱乐部 | AMR | 132 | 145 | unknown | 132 | 145 | 一致 |  |
| 12 | 2000051522 | Agustín Ojeda | 23 | #187 | 纽约城足球俱乐部 | AML | 136 | 140 | unknown | 136 | 140 | 一致 |  |
| 13 | 29114968 | Corentin Tolisso | 33 | #143 | 奥林匹克里昂 | DM | 139 | 145 | unknown | 139 | 145 | 一致 |  |
| 14 | 2000175690 | Kodai Sano | 23 | #61 | 埃因霍温飞利浦体育俱乐部 | MC | 140 | 154 | unknown | 140 | 154 | 一致 |  |
| 15 | 93064994 | Gabriel Gudmundsson | 28 | #171 | 利兹联足球俱乐部 | DL | 142 | 142 | unknown | 142 | 142 | 一致 |  |
| 16 | 83320121 | Renato Veiga | 24 | #162 | 比利亚雷亚尔 | DC | 160 | 168 | unknown | 160 | 168 | 一致 |  |
| 17 | 91175856 | Yann Aurel Bisseck | 26 | #145 | 蓝黑米兰足球俱乐部 | DC | 161 | 161 | unknown | 161 | 161 | 一致 |  |
| 18 | 2000171013 | Aleksandar Pavlović | 23 | #145 | 拜仁慕尼黑足球俱乐部 | DM | 165 | 172 | unknown | 165 | 172 | 一致 |  |
| 19 | 55070298 | Rúben Dias | 30 | #162 | 曼彻斯特城足球俱乐部 | DC | 170 | 177 | unknown | 170 | 177 | 一致 |  |
| 20 | 92039022 | Joshua Kimmich | 32 | #145 | 拜仁慕尼黑足球俱乐部 | DM | 178 | 183 | unknown | 178 | 183 | 一致 |  |

## 6. 核对说明（游戏内）

1. **必须加载存档** `Lan Charles-阿斯顿维拉 (v03).fm`；
2. **在存档保存时刻查看**球员 CA/PA，不得推进游戏时间（存档内日期 2027-09-23，第 2 赛季）；
3. **不得使用初始数据库的 CA/PA 作为对照**（CA 已随赛季变化；初始库仅可参考固定 PA）；
4. 若球员在游戏内不可定位（青年队未注册、已离队等），备注写“不可定位”，**不计入一致率分母**。

## 7. 结论区（2026-12-05 审核填写；同日用户决策后更新）

- 可定位样本数：**17 / 20**（3 人不可定位：序号 1、2、3，均为 16–18 岁俱乐部球员）
- CA 一致人数：**17 / 17（100%）**
- PA 一致人数：**17 / 17（100%）**
  - 说明：本存档中 fmsave 读到的 PA 均为具体正值；`PA可验证性=unknown` 不影响对拍结果，因为游戏内保存时刻显示的 PA 与该正值逐人相等。固定/随机 PA 的区别只影响初始数据库生成，不影响存档内已解析的 PA。
- 不一致的具体字段和偏差方向：**无**
- 是否将 `ability.current / ability.potential` 提升为 `verified`：**是**。用户于 2026-12-05 明确接受以 17 个可定位样本（17/17 一致）升级，不再补足 20 人门槛；该例外记入 `docs/DEVIATIONS.md` §11。
  - 覆盖范围：仅限 game `FM27`、build `27.1.1+2511875`；通过 `services/field_validation.py` 的显式人工验证覆盖表在**导入时**应用，不针对任意版本泛化。
  - 快照级 `quality_status` 不受影响，仍为 `unconfirmed`；`player.get / player.search / player.compare` 通过字段级 `field_quality` 反映 `verified`。
- 若不一致，是否与 build 未注册有关：**无异常**；build `27.1.1+2511875`、known_build=false，未表现出读取偏差

## 8. 审核记录（2026-12-05）

- 审核对象：用户回填后的 `docs/ca_pa_sample_20.csv`（20 行，20 个唯一 `player_uid`）。
- 数据完整性：17 行填写了 `CA_游戏内 / PA_游戏内`；3 行填写“不可定位”；`是否一致` 列 17 行“一致”、3 行空。
- 一致性统计：CA 17/17 完全相等；PA 17/17 完全相等；无一条不一致。
- 交叉核对：将 CSV 中 20 名球员的 `CA_fmsave / PA_fmsave` 与当前 `backend/var/real.db`（导入 id `b4146b03…`）逐行比对，**0 处不一致**，说明 CSV 与库内数据同源。
- 分层覆盖（可定位样本）：A 档 CA<100 共 2 人、B 档 100–129 共 5 人、C 档 130–159 共 5 人、D 档 ≥160 共 5 人；各档均为 100% 一致。
- 3 名不可定位球员的库内情况：均只有一条快照记录、无同名重复；`José Vicente Alonso`（16 岁，Spain，莱加内斯）、`Freddie Jolland`（18 岁，England，剑桥联）、`Antoine Tard`（18 岁，France，克莱蒙）。建议在游戏内俱乐部 U18/预备队名单核对；若确认不存在，用同分层替补样本补足到 20 人。
- 审核结论（审核时）：数据可信、方向正确，但未达到“≥20 人通过”的既定门槛（17 人）；当时暂不提升。
- 用户决策（2026-12-05）：**接受 17 人直接升级**，不再补足 20 人门槛。据此 `ability.current / ability.potential` 已升级为 `verified`（限 build `27.1.1+2511875`），实现与验证见 §9。

## 9. 升级记录（2026-12-05）

- 实现：`services/field_validation.py` 的 `MANUAL_VERIFICATIONS` 登记两条覆盖（`ability.current`、`ability.potential`，game `FM27`，build `27.1.1+2511875`，note 指向本文件）；导入服务 `_insert_field_quality` 合并 adapter evidence 后调用 `apply_manual_verifications()`，仅把**原本为 `unconfirmed`** 的 PLAYER 聚合字段升级为 `verified`，并追加人工验证 note。
- 现有数据库：`backend/tests/manual/promote_manual_verifications.py` 一次性脚本把 `backend/var/real.db`（导入 id `b4146b03-2019-4eb3-bd6d-737b21f7bf82`）的两行 field_quality 置为 `verified`，并同步 `quality_json` 计数；不修改球员数据、不改 schema、不更换导入 id。
- API 表现：`player.get` 返回 `attributes` 52 项与 `ability.current / ability.potential` 均为 `verified`；`player.search` 列表 `ability.status=verified`；`player.compare` 的 CA/PA 状态为 `verified`，`missing_fields / unverified_fields` 只反映属性级缺失。
- 仍保留的限制：snapshot 级 `quality_status` 为 `unconfirmed`（未做整体 verified 覆盖）；新导入其他 build 或未登记的 build 不会继承该 verified 状态。
