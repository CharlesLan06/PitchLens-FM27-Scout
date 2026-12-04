# Parser 选型建议：是否采用 fmsave 作为 PitchLens 第一版正式 Parser（Task 1.5 / 文件 7）

> 依据：`docs/fmsave_analysis.md`、`docs/field_mapping.md`、`docs/benchmark.md`、`docs/data_quality_report.json`、
> `docs/error_handling.json`，以及 `backend/tests/poc_parser/` 的源码与运行结果。
> 真实存档：`D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm`（FM27 `27.1.1+2511875`）。
> 原件测试前后 SHA-256 一致（`65134A1E…C1EBE3`），解析只发生在副本上。

## 1. 结论

**建议采用 `fmsave 0.17.0` 作为 PitchLens 第一版 Parser；Gate 1 判定为"通过（限定条件）"，可以进入 Task 2A，
但必须先落实 §5 的三项前置条件。**

- 工程可行性：fmsave 是当前唯一符合 PL-DEC-002（只用 fmsave）且覆盖第一版所需字段的库。MIT、Python ≥3.12、
  52 项属性/位置/性格全部 `verified`、俱乐部/合同/CA/PA 可读、版本检测与错误分类清晰、只读打开 + 显式复制
  与 PL-DEC-010 一致。
- 证据强度：真实存档上 **42,347 名球员、25,898 家俱乐部、40,962 份合同全部读出**；52/52 属性 100%、
  CA/PA 100% 有值；字段三态 **verified 87 / unconfirmed 45 / missing 1**。Gate 1 的"能读"门槛已满足。
- 剩余风险已从"能不能读"转为"读出来的语义是否等于游戏内数值"和"build 覆盖面"：本存档是未注册的
  `27.1.1+2511875`（`known_build=false`），CA/PA、姓名、俱乐部归属、合同工资等仍是 `unconfirmed`。

## 2. 六个必答问题

### 2.1 该真实存档是否成功打开？

**是。** `fmsave.open()` 成功，`result=ok`，读取过程 0 条 error；80 个 section；从打开到读完
球员/俱乐部/合同仅 2 条 `UnknownBuildWarning`（见 2.2）。复制→哈希→解析副本→再哈希，原件未被修改
（`unchanged=true`）。

### 2.2 build 号是多少？是否为 known_build？

- build：**`27.1.1+2511875`**；build number 2,511,875；数据库版本 `27.0.0+0`；游戏内日期 2027-09-23。
- `known_build`：**false**。fmsave 0.17.0 只为 `27.0.0+2486695` 注册了 layout。`27.1.1` 有独立 layout 模块
  （`fm27_27_1_1.py`）但 `KNOWN_BUILDS=()`，因此按 unverified 路径解码，并发出：

  > copy.fm was saved by FM27 build 27.1.1+2511875, an unverified build: fmsave 0.17.0 has no full set of
  > layouts for it. It borrows matching layouts from 27.0.0+2486695 where it has no build-specific layout …
  > FM27 coverage: structural checks are not semantic or in-game verification.

  含义：结构能解、字段能读，但没有任何游戏内语义验证；这是本存档最大的风险点。

### 2.3 全库球员是否可读取？球员总数是多少？

**是。** 球员 **42,347** 人，全部可读；俱乐部 **25,898** 家，合同 **40,962** 份，停赛 **213** 条，国家 251 个。
各位置自然位置（评分 ≥18）人数：

| GK | SW | DL | DC | DR | DM | ML | MC | MR | AML | AMC | AMR | STC | WBL | WBR |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4,494 | 0 | 3,246 | 7,880 | 3,432 | 4,692 | 769 | 7,575 | 880 | 4,188 | 4,153 | 4,249 | 6,279 | 1,504 | 1,375 |

主位置分组：门将 4,494 / 后卫 13,904 / 中场 9,477 / 前锋 14,472 / unknown 0。

### 2.4 CA / PA 是否稳定读取？

- **可读性稳定：CA 42,347/42,347 = 100%，PA 42,347/42,347 = 100%**，0 缺失；52 项属性也全部 100%。
- **语义未验证**：fmsave 注册表把 `Ability.current/potential` 标为 `unconfirmed`；`potential_range_code` 为
  0/42,347（该 build 不提供）。因此当前只能承诺"能读到值"，不能承诺"等于游戏内 CA/PA"。
- 进入 Task 2A 前必须抽查 ≥20 名球员（覆盖门将/后卫/中场/前锋、不同年龄/联赛）与游戏内数值对拍；
  在对拍完成前，CA/PA 在 UI/导出中必须标注"未验证"（PL-DEC-013）。

### 2.5 哪些字段是 verified / unconfirmed / missing？

133 个 PitchLens 字段：**verified 87 / unconfirmed 45 / missing 1**。

| 范围 | verified | unconfirmed | missing | 说明 |
| --- | ---: | ---: | ---: | --- |
| players（52） | 25 | 26 | 1 | 属性/位置/性格/脚/状态/特质/租借/停赛 verified；身份、俱乐部归属、CA/PA、morale unconfirmed；`potential_range_code` missing |
| clubs（13） | 2 | 11 | 0 | 声望、上赛季排名 verified；名称/国家/城市/parent/teams unconfirmed |
| contracts（16） | 8 | 8 | 0 | 到期日、定位、类型、条款、租借 verified；工资、起始日、club/team、chain unconfirmed |
| attributes（52） | 52 | 0 | 0 | 全部 verified，真实存档 100% 读到 |

- **缺失（1 个）**：`players.ability.potential_range_code`（0/42,347）。
- **部分记录为空但非读取失败**：`loan_*`（仅 1,140 人租借）、`traits`（12,973 人有特性）、`second_nation_ids`
  （13,862 人有第二国籍）、`club_uid`（2,675 名自由球员）、`contract.end`（4,943 条无合同）；
  另有 10 条"空壳"球员记录连姓名/生日都为空。这些应按"不适用"处理，不能算解析失败。
- **未验证（45 个）** 完整清单见 `docs/data_quality_report.json` 的 `status=unconfirmed` 与
  `docs/benchmark.md` §7.3：全部姓名/身份、俱乐部归属、CA/PA、工资/合同起始、租借父俱乐部、morale 等。

### 2.6 是否建议进入 Task 2A？

**建议进入，但按"限定条件 GO"执行**；不是无条件 GO，也不是"等所有字段 verified 再开始"。

理由：Parser 的核心职责（打开存档、识别版本、稳定读全库、字段级质量元数据、只读安全）已在真实存档上成立；
继续等待只会把"语义对拍"和"build 策略"这两项本可在 Task 2A 并行完成的工作拖成串行。但 Task 2A 的验收
必须包含 §5 的条件，否则会把 `unconfirmed` 字段当成事实写进产品。

## 3. 支持采用的理由（含真实数据）

| 维度 | 证据 |
| --- | --- |
| 许可 | MIT，与 PitchLens MIT 兼容；`THIRD_PARTY_NOTICES.md` 保留文本（PL-DEC-016） |
| 版本检测 | 真实存档正确识别 FM27 / 27.1.1+2511875 / db 27.0.0+0 / 游戏日期 / 80 sections；FM25 → `UnsupportedGameError`，非存档 → `NotAFmSaveError`，损坏 → `CorruptSaveError`（错误套件 12/12） |
| 字段覆盖 | 52/52 属性、15 位置、8 性格、声望、脚、状态、特质、租借、停赛全部可读且真实存档 100%；CA/PA 100% 有值 |
| 关系结构 | `players()/clubs()/contracts()/suspensions()` 按 uid 关联；合同含到期日、定位、类型、条款、奖金链 |
| 只读安全 | 库不写存档；POC 哈希→复制→解析副本→再哈希，原件 SHA-256/大小/mtime/属性全部不变；符合 PL-DEC-010 |
| 错误语义 | 区分"不是存档/损坏/不支持版本/reader check 失败/文件已变化/已关闭"；warning 可 `--strict` 升级为 `ReaderCheckError` |
| 性能（真实） | fmsave 解码 86.3 s（俱乐部 14.7 s + 球员 71.5 s）；tracemalloc 峰值 424 MB、RSS ~536 MB；桌面一次性导入可接受，需进度/取消 |
| 可维护性 | 纯 Python；源码可读；`validate_save(Save)` 可做整档字段审计；锁 `fmsave==0.17.0` 即可回归 |

## 4. 关键限制与风险（按真实存档更新）

| # | 风险 | 可能性 | 影响 | 缓解 |
| --- | --- | --- | --- | --- |
| R1 | **未注册 build `27.1.1` 的字段语义未被游戏验证**（原"FM27 game_db 与 FM26 不同"风险已部分落地：能读，但语义未知） | 高 | 中高 | 把 27.1.1 列为"实验性 profile"：显式同意 + 记录 warning/coverage；或要求用户提供 27.0.0+2486695 存档做基准 |
| R2 | **CA/PA 语义 unconfirmed** | 高 | 高（球探结论错误） | 游戏内 ≥20 人抽查；未对拍前 UI 标注"未验证"，不把 CA/PA 作为唯一排序依据 |
| R3 | **PL-DEC-013 fail-closed 与真实用户存档冲突**：用户当前存档恰是未注册 build，默认拒绝会直接挡住导入 | 确定 | 高（产品不可用） | Gate 1 评审需明确：白名单是否加入 27.1.1；建议"已知 build 放行、其他 fail-closed、27.1.1 实验性放行"三档 |
| R4 | **身份/俱乐部/工资等 unconfirmed 字段**：姓名、俱乐部归属、工资、合同起始可能语义偏差 | 高 | 中 | 展示层标注；与游戏内对拍；工资第一版不展示或明确"未验证" |
| R5 | **存档正在被游戏写入**：复制阶段可能拿到半写文件 | 中 | 中 | 复制前 mtime 稳定采样；哈希不一致/复制失败时提示"请先在游戏内保存并退出"；重试 |
| R6 | **内存偏重**：fmsave 一次性解码并缓存全部 Player/Contract，无流式 API；真实 42k 球员峰值 424 MB（POC 全量 JSON 导出会到 2 GB） | 确定 | 中 | 解析放独立 worker 进程；流式写 SQLite，禁止全量 JSON；必要时按俱乐部/`--limit-players` 分批 |
| R7 | **耗时 86 s**：首次导入较慢 | 确定 | 中 | 进度条 + 取消；缓存导入结果；二次导入走 SQLite |
| R8 | **上游维护风险**：单人维护、0.x、FM27 layout 仍在补充（27.1.0/27.1.1 有 layout 但未注册） | 中 | 中 | 锁 `fmsave==0.17.0` + 锁文件；保留 fork 能力；升级前跑 POC 回归 |
| R9 | **文档与实现不一致**（`coverage` 是属性；`validate_save(path)` 崩溃） | 已发生 | 低 | 以 POC 实测为准，写成 contract tests |
| R10 | **国家/赛事名称缺失**：存档只有 ID | 确定 | 中 | 外部 ID→名称映射（确认来源与许可），否则显示"未知" |
| R11 | **uid/unique_id 不稳定**：`uid` 是连接键、跨生涯会变；`unique_id` 可能复用 | 中 | 中 | PitchLens 自生成稳定主键（源哈希 + build + unique_id + 名称） |

## 5. Task 2A 的前置条件（Gate 1 限定条件）

1. **CA/PA 语义对拍**：用本存档抽查 ≥20 名球员，游戏内 CA/PA 与 `ability.current/potential` 逐项一致；
   同时抽 5 项属性/位置/合同到期日。结果写入 `docs/benchmark.md`；若不一致，CA/PA 降级为"仅展示、不排序"。
2. **build 策略拍板**：确认 PL-DEC-013 的 fail-closed 是否对 `27.1.1+2511875` 开例外。建议三档：
   `27.0.0+2486695` = 支持；`27.1.1+2511875` = 实验性（显式同意 + 记录 warning/coverage + UI 标记）；
   其他 = 拒绝。若评审坚持 fail-closed，则 Task 2A 需先要求用户提供 27.0.0 存档，否则无法验收。
3. **导入管线**：流式写 SQLite（不落全量 JSON）；worker 子进程 + 进度/取消；导入记录 fmsave 版本、Adapter
   版本、build、源哈希、字段 coverage、耗时、内存（PL-DEC-013）；失败/取消清理副本（PL-DEC-010）。

## 6. Gate 1 验收对照

| 验收标准 | 状态 | 说明 |
| --- | --- | --- |
| 稳定打开至少一个真实 FM27 存档 | **满足** | 真实存档 27.1.1+2511875，42,347 球员；原件哈希前后一致 |
| 球员总数、CA、PA 读取成功率可接受 | **满足（可读性）** | 42,347/42,347，CA/PA 100%；语义对拍待 §5.1 |
| 核心属性缺失率有明确量化 | **满足** | 52/52 属性 100%，0 越界，逐项见 benchmark §6 |
| 能区分 verified / unconfirmed / missing | **满足** | 87 / 45 / 1，JSON 逐字段三态 |
| 解析耗时/内存在桌面可接受范围 | **满足（有保留）** | 解码 86 s、峰值 424 MB/536 MB；POC 导出 2 GB 属实现问题，Task 2A 流式化 |
| 明确未验证 build 与不可靠字段 | **满足** | 27.1.1 未注册；45 个 unconfirmed 已列；27.0.0/27.1.0 未测 |

**Gate 1 结论：通过（限定条件）。** 真实存档证明了 Parser 的"可读性/安全性/可量化性"；未完成的是"语义验证"
与"build 覆盖面"，这两项作为 Task 2A 的并行验收条件，而不是 Gate 1 的阻塞项。

## 7. 什么会改变本结论

- 对拍发现 CA/PA 与游戏内系统性不一致 → 降级 CA/PA（Parser 仍可用），Task 2A 范围收缩。
- 姓名/俱乐部/属性读取率 <90% 或出现静默错位 → 暂停 FM27，只支持 FM26 或等上游。
- 27.1.1 之外的真实存档（尤其 27.0.0）全部失败 → build 策略改为"仅用户当前 build"并重新评估。
- 若要支持多赛季/超大数据库，内存/耗时需二次基准（当前 42k 球员不是上限）。

## 8. 签署建议

Gate 1 评审建议结论：**"GO with conditions — 采用 fmsave 0.17.0 作为第一版 Parser，允许进入 Task 2A；
CA/PA 语义对拍与 27.1.1 build 策略作为 Task 2A 的首批验收项。"**

不建议写成无条件 GO（会掩盖 45 个 unconfirmed 字段与未注册 build），也不建议写成"未通过"（真实存档已满足
Gate 1 的全部可读性/安全性/性能门槛，继续等待没有证据收益）。
