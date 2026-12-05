# PitchLens 决策记录

> 状态：M0 初始版本
> 创建日期：2026-12-03
> 维护方式：任何改变冻结决策的提案，必须先新增一条决策记录并说明触发条件、迁移成本和回滚方案，不能直接在实现中悄悄替换。

本文使用两类状态：

- **FROZEN**：已由项目负责人在 M0 冻结，v1 不重新讨论替代方案。
- **ACCEPTED**：本次初始化新增的工程决策，用于补齐架构空白；可以在有证据时由新记录替代。

---

## 1. 冻结决策（FROZEN）

| ID | 决策 | 主要理由 | 直接后果 |
| --- | --- | --- | --- |
| PL-DEC-001 | 桌面框架使用 **Electron**，不采用 Tauri 2 作为第一版方案 | Electron 对 Python sidecar 的进程生命周期、系统对话框、Windows 打包和调试支持成熟；团队不需要同时维护 Rust 桥接层 | 接受较大的安装体积与内存占用；打包统一走 electron-builder；不并行维护 Tauri 分支 |
| PL-DEC-002 | 第一版**只使用 fmsave**，不同时集成 FMSuperScout | 保持单一解析真相来源，降低字段映射、版本适配和许可证追踪的复杂度 | 解析覆盖率受 fmsave 能力限制；所有版本差异收敛到 Version Adapter；不引入第二套解析路径作为“兜底” |
| PL-DEC-003 | **不做游戏内存读取** | 只处理用户主动选择的存档文件，避免进程注入、内存扫描和反作弊/稳定性风险，也降低合规不确定性 | 不 attach FM 进程、不读取进程内存、不注入 DLL；只读文件是唯一输入方式 |
| PL-DEC-004 | **不做云账户** | 本地优先；不收集账号、不提供跨设备同步，减少隐私面和后端运维 | 无登录、无云同步、无远程配置；所有用户数据留在本机 |
| PL-DEC-005 | **不做 AI 球探** | v1 只提供可解释、可复现的确定性指标与筛选，不引入模型推理或联网推荐 | 不调用 LLM/云端推理；评分与比较规则必须可回溯到字段和公式 |
| PL-DEC-006 | **不做自动更新** | 减少常驻网络请求、签名/回滚链路和更新服务器依赖 | 新版本由用户手动下载安装；安全修复通过发布说明告知；不实现后台更新器 |
| PL-DEC-007 | PyInstaller 使用 **onedir**，不使用 onefile | onedir 启动路径稳定、无需每次解压到临时目录，便于排查缺失 DLL/数据文件，也减少杀毒软件误报和启动延迟 | 分发物是目录 + 启动器，由 electron-builder 一并封装；接受更大的安装体积 |
| PL-DEC-008 | 数据库使用 **SQLite + SQLAlchemy + Alembic** | 单机嵌入式、零服务依赖；SQLAlchemy 提供模型与仓储抽象；Alembic 保证 schema 可升级 | 不引入 PostgreSQL/MySQL；从第一版持久化 schema 起就必须有迁移；数据库文件不入库 |

### 1.1 关于 PL-DEC-001 的边界说明

“使用 Electron”不意味着渲染层可以访问 Node.js。相反，Electron 的安全模型必须按最严格方式使用：

- `nodeIntegration: false`
- `contextIsolation: true`
- renderer sandbox 开启
- 仅通过 preload 暴露白名单 API
- 禁止 `remote` 模块和任意 IPC 通道

### 1.2 关于 PL-DEC-002 的边界说明

“只使用 fmsave”不意味着把 fmsave 的类型直接泄漏到全系统。Parser 必须用 Adapter 把 fmsave 输出转换为 PitchLens 自己的统一结构；这样即使未来升级 fmsave 或新增受支持构建，数据库与 UI 也不需要跟着改。

### 1.3 关于 PL-DEC-003 的边界说明

不读内存也意味着：

- 不要求游戏正在运行；
- 不读取游戏的临时文件、缓存或安装目录中的非存档数据；
- 不尝试绕过游戏加密或访问控制；
- 只处理用户通过系统文件对话框明确选择的存档文件。

### 1.4 关于 PL-DEC-006 的边界说明

“不做自动更新”不等于“不做版本检查”。如果未来增加手动“检查新版本”入口，必须单独决策，并明确它是用户主动触发、可关闭、默认不联网的。

---

## 2. 本次初始化新增的工程决策（ACCEPTED）

这些决策用于让 M0 骨架具备可执行的边界，不等同于用户已冻结的技术选型。若后续验证发现不合理，可用新记录替代。

### PL-DEC-009：单一 monorepo 与五层边界

**决策**

- 桌面端、Python sidecar、共享契约、资源、脚本和文档放在同一个仓库。
- 领域层固定为 Parser、Database、Analysis Engine、RPC、Renderer；Electron main 和 `services/` 作为宿主/编排组件。
- 跨层依赖只允许从外向内：Renderer → preload/IPC → main → RPC → services → 领域层。

**理由**

- 契约、实现和测试在同一变更中 review，减少版本漂移。
- 五层边界能用目录和 import 规则静态检查，避免解析逻辑渗入 UI 或数据库。

**后果**

- 仓库体量会变大，但比多仓库协调更适合单人/小团队 v1。
- 后续可增加 import-linter / ESLint 边界规则；M0 只记录约束，不引入工具。

### PL-DEC-010：源存档只读，解析受控副本

**决策**

- 原始存档永远不写、不重命名、不原地修改。
- 导入开始时复制到应用管理的临时目录，计算内容哈希，再让 Parser 打开副本。
- 临时副本在成功、失败、取消和异常退出后都有清理路径；日志只记录文件名/哈希前缀。

**理由**

- 用户存档是不可再生资产；解析器 bug 不应有机会破坏它。
- 内容哈希可用于幂等导入、重复检测和问题复现。

**后果**

- 需要额外的磁盘空间和复制时间；大存档导入会多一次 I/O。
- 必须处理磁盘满、复制中断和权限不足。

### PL-DEC-011：JSON-RPC 2.0 + NDJSON，契约放在 `shared/contracts/`

**决策**

- 进程间只使用 JSON-RPC 2.0；NDJSON 分帧。
- 方法名、参数、结果、错误码和协议版本以 `shared/contracts/` 为唯一事实来源。
- Renderer 不直接拼协议；由 preload/main 转发并做边界校验。

**理由**

- JSON-RPC 足够简单，跨 Python/TypeScript 易实现，便于抓包和日志诊断。
- 单一契约目录避免“前端以为字段叫 A，后端返回 B”。

**后果**

- 需要维护跨语言类型/校验；M3 需确定代码生成或手写校验方案。
- 大结果集不能无限塞进单帧，需要分页/流式设计。

**修订（Task 2B，PL-DEC-019）**：NDJSON 分帧与“契约单一来源”不变；传输信封改按 Task 2B 指令的
`id / success / data / error`，不发送 `jsonrpc` 成员。见下文 PL-DEC-019。

### PL-DEC-012：stdout 只走协议，stderr 走日志

**决策**

- Python sidecar 的 stdout 仅输出完整 JSON-RPC 帧，不输出任何其他内容。
- 所有日志、警告、第三方库输出重定向到 stderr；需要持久化时写轮转文件。
- Electron main 持续排空 stderr，防止管道阻塞。

**理由**

- stdout 被日志污染是 sidecar 架构最常见的故障，且症状隐蔽。
- 明确分离后，协议解析器可以严格失败，快速定位问题。

**后果**

- 任何使用 `print()` 的第三方库都必须被拦截或配置。
- 日志排查需要同时看 main 和 sidecar 两侧的关联 ID。

### PL-DEC-013：Version Adapter 失败关闭，导入记录保留来源

**决策**

- 未知或未验证的存档版本默认拒绝导入，不猜测字段偏移。
- 每次导入记录：fmsave 版本、Adapter ID/版本、识别出的游戏版本/构建、源文件哈希、字段覆盖率、导入时间。
- 部分字段缺失是允许的，但必须显式标记，不能伪造默认值。

**理由**

- FM 存档格式会随版本/构建变化；错误猜测比明确失败更危险。
- 来源信息是复现问题、评估兼容性和诚实展示能力的基础。

**后果**

- 新版本支持需要显式的 Adapter 和测试样本，不能“自动兼容”。
- UI 需要能呈现“不支持/部分支持/完整支持”的差异。

### PL-DEC-014：SQLite 分为可重建缓存与用户数据

**决策**

- 球员、俱乐部、赛季等来自存档的数据视为可重建缓存。
- 收藏、短名单、界面偏好等用户生成数据单独建模，重建缓存不得删除。
- 从第一个持久化 schema 起使用 Alembic；应用启动检查 schema 版本。

**理由**

- 用户可以重新导入存档，但不能接受收藏丢失。
- 迁移历史从第一天建立，避免后期补迁移债。

**后果**

- schema 设计和清理逻辑更复杂，需要明确外键/级联策略。
- 需要备份或安全升级路径，防止迁移失败损坏用户数据。

### PL-DEC-015：本地优先，默认无遥测

**决策**

- v1 不包含遥测、崩溃上传、远程配置或业务网络请求。
- 存档、数据库、日志、导出文件默认只在本机。
- 若未来加入联网能力，必须单独决策、默认关闭、明确告知并取得用户同意。

**理由**

- 球员数据和存档路径具有隐私性；本地优先是产品定位的一部分。
- 减少合规、后端运维和安全攻击面。

**后果**

- 无法自动收集崩溃率和使用数据；问题反馈依赖用户主动提供脱敏日志。
- 更新和安全通告只能通过手动发布渠道。

### PL-DEC-016：不碰官方素材，第三方许可证集中记录

**决策**

- 不使用 FM 官方 Logo、官方 UI 素材、官方数据库或官方字体/图标。
- PitchLens 自身使用 MIT License。
- 所有第三方依赖的许可证、版权和 NOTICE 统一记录在 `THIRD_PARTY_NOTICES.md`；fmsave 的 MIT 全文与版权声明必须保留。
- `resources/` 中只允许放入自有、公共领域或已获明确授权的资源，并记录来源。

**理由**

- 降低商标/版权风险，避免被误认为官方产品。
- MIT 分发要求保留版权与许可声明；集中记录便于打包时自动附带。

**后果**

- UI 需要原创视觉资产，不能直接截图或复用游戏素材。
- 引入新依赖/资源时必须更新 notices，发布检查需要覆盖这一点。

### PL-DEC-017：M0 诚实性门槛

**决策**

- 在 M1 用真实、合法持有的 FM27 存档完成验证前，README、UI 和发布说明不得声称“支持 FM27”“完整解析”或给出球员覆盖率数字。
- M0 仓库只包含骨架、文档和占位文件，不包含可运行产品。
- 每个里程碑的能力声明必须以可复现的验证结果为依据。

**理由**

- 解析类工具最容易出现“看起来能跑，实际字段错位”的静默错误。
- 过早承诺会误导用户并破坏信任。

**后果**

- M1 必须先建立验证方法、样本矩阵和失败分类，再谈功能开发。
- 营销文案受工程证据约束。

### PL-DEC-018：导出落盘只经过 Electron main

**决策**

- 导出内容的业务序列化在后端完成；目标路径由 Electron main 通过系统保存对话框获取并执行最终写入。
- Renderer 只发送“导出当前视图/比较集合”的意图和筛选条件，不接触文件系统。

**理由**

- 与“前端不直接访问文件系统”的硬约束一致。
- 路径授权、覆盖确认和错误提示集中在 main，减少渲染层被利用的风险。

**后果**

- 需要设计后端到 main 的数据传输方式（小结果直接传，大结果用受控临时文件）。
- 导出失败的错误映射需要覆盖磁盘满、权限拒绝、文件被占用等情况。

### PL-DEC-019：RPC 传输信封（Task 2B 定稿）

**决策**

- NDJSON：每行一个 JSON 对象。请求 `{"id","method","params"}`；成功 `{"id","success":true,"data"}`；
  失败 `{"id","success":false,"error":{"code","message"}}`。
- 进度通知 `{"method":"progress","params":{"request_id","stage","percent"}}`；取消
  `{"method":"cancel","params":{"request_id"}}`，被取消请求返回 `success=false` / `code="cancelled"`。
- 不发送 `jsonrpc` 成员；stdout 只写协议帧，日志全部 stderr；错误码表见 `docs/rpc_contract.md`。

**理由**

- Task 2B 指令给出了比 JSON-RPC 2.0 更具体、更小的信封，且明确要求这些字段形状。
- 进度/取消是独立通知，不应塞进请求-响应模型；去掉 `jsonrpc` 字段可省去逐帧校验。

**后果**

- 本条修订 PL-DEC-011 的“JSON-RPC 2.0”表述；NDJSON 与契约单一来源不变。
- 跨语言类型暂以 `docs/rpc_contract.md` 为准，Task 3/4 需镜像到 `shared/contracts/`。
- 客户端必须容忍未知通知与未知 `id`。

### PL-DEC-020：业务写操作只经 Repository

**决策**

- RPC handler 不直接开 session 写库；写操作只存在于 `repositories/`。
- 导入统一走 `SaveRepository` → `ImportService`；`engines/` 不访问数据库，只做纯计算。

**理由**

- 事务边界、进程内写锁和错误映射集中在一处，便于测试与审计。
- 引擎可脱离数据库单测，比较/评分逻辑不散落在 handler。

**后果**

- 新增写操作必须先加 Repository 方法。
- 当前写锁为进程内 `RLock`，适用于单 sidecar 进程；多进程写同一 DB 仍需另行设计。

### PL-DEC-021：检索/比较性能目标与索引（关闭 OPEN-009）

**决策**

- 真实 42,347 人数据集上：`player.search` 单页 ≤300 ms，`player.compare` 2–6 人 ≤1 s；以 warm cache、
  8 次运行的 p95 为准。
- 新增有序索引 `(save_import_id, name COLLATE NOCASE, player_uid)`（迁移 `9c1f2a7b4d10`）。

**理由**

- 实测 p95：search ≤194 ms、compare ≤9 ms（`benchmark.md` §15）。
- 姓名排序 JOIN `nations` 会让 42k 行逐行回表，深分页约 0.5 s，因此排序路径不 JOIN。

**后果**

- 后续 schema/索引变更须保留该索引；新增排序字段要重新评估计划。
- `save.summary`（约 0.64 s）和 XLSX 导出（约 8.8 s / 42k 行）不在本目标内，UI 需异步处理。

### PL-DEC-022：`nation.name` 来自外部映射 CSV

**决策**

- fmsave 不读游戏安装目录的国家名；导入时由 `NationNameResolver` 读取
  `nation_database_id,name` CSV（单一来源 `backend/pitchlens_backend/resources/nation_name_map.csv`，
  含本存档全部 251 个 id；`docs/nation_name_map.md` 为说明，不再保留 CSV 副本）。
- 命中：写 `name`，`field_quality=verified`，note `source: external_map`；未命中但该国家有球员：
  留空，`unconfirmed`，note `source: external_map, missing in map`；未命中且无球员：留空，
  `not_applicable`，note `historical/deprecated entry; no players in save; ignored`（不参与聚合）；
  未提供映射：保持 `missing`。
- 聚合行 `entity_uid='*'`：全部适用国家（有球员引用）都有名字时为 `verified`，
  否则 `unconfirmed`；历史条目数写进 note。

**理由**

- 诚实区分“解析失败”与“fmsave 能力边界”，不伪造名称。
- 外部映射可替换、可审计，且不依赖游戏安装目录结构。

**后果**

- 用户需补全 CSV 后重新导入或使用 `--nation-map`；补全前 UI 显示 `#<id>` 占位。
- `parser/fmsave_adapter.py` 不得为“尝试读取国家名”而修改。

### PL-DEC-023：导入进度与取消契约

**决策**

- `ImportService` 接受 `progress(stage, percent)` 与 `cancel_check()`；RPC 把进度转为 `progress` 通知。
- `cancel` 置位事件；导入在阶段/分块边界抛出 `ImportCancelledError`，事务回滚并记录一条 `failed`
  导入；percent 单调不减、范围 0–100。

**理由**

- 真实导入是长任务，需要可观测、可中止；取消不能留下半套业务行。

**后果**

- 取消不是瞬时（等待当前 chunk 落库/解码）；UI 需显示“正在取消”。
- 失败记录不包含球员/俱乐部快照，避免部分导入被误用。

### PL-DEC-024：Task 2B 导出边界（PL-DEC-018 的落地）

**决策**

- 后端负责序列化与写文件：写到调用方显式 `destination`，缺省为数据库同目录 `exports/`；
  已存在且 `overwrite=false` 返回 `conflict`。
- 最终产品的保存路径仍由 Electron main 决定；main 把系统保存对话框的结果作为 `destination` 传入。

**理由**

- 后端可独立测试；同时不改变“Renderer 不接触文件系统、main 负责路径授权”的约束。

**后果**

- Task 3A 需要把 main 的保存路径透传给 RPC；部分写失败时后端已删除半成品文件。
- 大导出（42k 行）耗时数秒，UI 需进度或禁用重复触发。

---

### PL-DEC-025：CA/PA 人工验证升级依据（17/20，用户批准）

**决策**

- 对 `game=FM27` 且 `build=27.1.1+2511875`，导入时把 `ability.current` / `ability.potential`
  从 `unconfirmed` 升为 `verified`。依据 `docs/ca_pa_validation.md`：20 人抽样中 17 人可定位，
  CA 17/17、PA 17/17 精确一致。
- 用户明确接受以 17 人（低于原定 ≥20 门槛）升级；该例外仅限上述 build，其他 build 不继承。
- 覆盖表 `services/field_validation.py` 是唯一入口；只升级 player 级聚合字段中仍为 unconfirmed 的行。
- snapshot 级 `quality_status` 不因此改为 verified；列表/详情/比较均读字段级状态。

**理由**

- fmsave 对 CA/PA 的语义没有官方确认；逐人游戏内对拍是当前唯一可行证据。
- 覆盖表可审计、可撤销、与 adapter 解耦，避免为一次性结论改动解析层。

**后果**

- Task 3A 在该 build 上可显示 verified；其他 build 仍显示 unconfirmed。
- 撤销路径：删除覆盖表条目并重导入（新导入不再升级）；既有库可扩展
  `backend/tests/manual/promote_manual_verifications.py` 做回退，并把新结论写回审核文档。
- 3 名不可定位球员（16–18 岁、无公开记录）留档，不影响 17/17 一致性结论。

---

## 3. 尚未决策（OPEN）

以下问题**不是已定决策**，不得在文档或实现中写成既成事实：

| 编号 | 待决问题 | 计划关闭点 |
| --- | --- | --- |
| OPEN-001 | JS 包管理器与 workspace 工具（pnpm/npm/yarn）的最终锁定 | M1 工程脚手架 |
| OPEN-002 | Electron、React、Vite、Tailwind、TanStack、ECharts、fmsave 的具体版本与升级策略 | M1/M3 |
| OPEN-003 | 受支持的 FM27 游戏构建清单与版本识别方式 | M1 解析验证 |
| OPEN-004 | XLSX 是否进入 v1，还是只做 CSV | M5（后端已同时提供 CSV/XLSX，产品取舍未定） |
| OPEN-005 | 角色画像的数据来源、字段定义与许可证 | M5 前（2B 已提供 8 组内置画像；第三方来源/许可证仍待定） |
| OPEN-006 | 安装包签名、SmartScreen 处理与发布渠道 | M6 |
| OPEN-007 | 临时存档副本的保留时限、崩溃恢复与手动清理入口 | M2 |
| OPEN-008 | 数据库备份/恢复策略与迁移失败的回退方式 | M2 |
| OPEN-009 | 大规模球员集的查询性能目标与索引方案 | 已关闭（PL-DEC-021） |
| OPEN-010 | 日志落盘位置、轮转大小与用户导出诊断包的格式 | M3 |

---

## 4. 决策变更流程

1. 在本文新增一条记录，注明要替代的旧 ID。
2. 写清触发条件（实测数据、兼容性失败、许可证变化等），不能只写“觉得更好”。
3. 评估对 Parser、数据库、RPC 契约、UI 和打包的影响。
4. 给出迁移/回滚方案和验收方式。
5. 旧记录保留，状态改为 `SUPERSEDED BY PL-DEC-XXX`；不删除历史。

---

## 5. 变更历史

| 日期 | 变更 |
| --- | --- |
| 2026-12-03 | 创建初始决策记录：冻结 8 项技术与产品边界，新增 10 项初始化工程决策 |
| 2026-12-04 | Task 2B 定稿：新增 PL-DEC-019～024（RPC 信封、Repository 写边界、性能目标与索引、国家名外部映射、导入进度/取消、导出边界）；修订 PL-DEC-011 的信封表述；关闭 OPEN-009，更新 OPEN-004/005 |
| 2026-12-05 | 新增 PL-DEC-025（CA/PA 经 17/20 人工对拍升级，用户批准例外）；国家名外部映射（227/251）已重导入验证 |
