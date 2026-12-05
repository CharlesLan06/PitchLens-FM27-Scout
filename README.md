# PitchLens / 球场透镜

**本地优先的 Windows 11 足球经理球探分析桌面工具。**
读取 Football Manager 27 本地存档中的可解析球员，在一个离线工作台里完成检索、横向比较、收藏与导出。

> **项目状态：M1 Gate 1 已通过；M2 数据底座（Task 2A）已完成**
> 已用真实 FM27 存档验证 42,347 名球员可解析，并完成 Pydantic 契约、SQLite 表、Alembic 迁移、事务化流式导入和 CLI。27.1.1 是未注册 build，按实验性导入处理；CA/PA 语义仍待游戏内抽样对拍。桌面应用、RPC 与前端尚未创建。

---

## ⚠️ 非官方声明

PitchLens 是**非官方、独立开发**的社区工具。

- PitchLens 与 **Sports Interactive (SI)** 及 **SEGA** 没有任何关联、合作、授权、赞助或背书关系。
- PitchLens **不使用** Football Manager 官方 Logo、官方 UI 素材、官方数据库或其他官方美术资源。
- Football Manager、Sports Interactive、SEGA 及相关名称、标识是其各自权利人的商标或注册商标。本项目仅在说明兼容性时以文字方式提及。
- 球员、俱乐部、联赛、图像等数据与名称的权利归各自权利人所有。
- 使用本项目需要你自行拥有合法授权的 Football Manager 27 副本。使用本工具产生的任何后果由使用者自行承担。

如果你代表上述权利人并认为本项目存在侵权内容，请通过仓库 Issue 联系维护者。

---

## 1. 项目定位

PitchLens 面向只玩单机、重视数据主权、希望快速筛选球员的 FM 玩家。它不替代游戏，也不修改游戏；它只读取用户主动选择的本地存档，在本地建立可检索的球员视图。

第一版（v1）的目标能力：

- 读取 Football Manager 27 本地存档中的**全部可解析球员**；
- 按姓名、俱乐部、年龄、位置、身价、合同等字段检索与筛选；
- 对多名球员做横向比较；
- 收藏球员并维护本地短名单；
- 将当前视图或比较结果导出为表格文件。

“全部可解析球员”指解析器实际能够识别并映射到统一结构的球员，不代表游戏内的全部隐藏数据。解析覆盖率与字段完整性必须在 M1 用真实存档验证后才能对外承诺。

---

## 2. 当前状态（Task 3A 已完成；Task 3B 待开始）

| 项目 | 状态 |
| --- | --- |
| 仓库骨架 | ✅ 已建立 |
| 架构边界与决策记录 | ✅ 已建立 |
| 非官方与许可证声明 | ✅ 已建立 |
| Electron / React 应用 | ✅ Task 3A：壳、导入、球员库、球员详情 |
| Python sidecar 与 RPC | ✅ Task 3A：19 个 RPC 方法、stdio 生命周期 |
| fmsave 接入与 FM27 解析 | ✅ Gate 1 通过（真实存档 42,347 球员；27.1.1 实验性 build） |
| SQLite 数据库与迁移 | ✅ 12 张表 + Alembic 初始迁移 |
| 事务化导入与 CLI | ✅ 流式写入、单事务、重复导入幂等 |
| 可执行安装包 | ❌ 尚未创建（Task 4） |

当前只验证了**单个真实 FM27 存档**的解析与导入。27.1.1 未在 fmsave 注册，结构检查通过不代表语义正确；
52 项属性已 verified，CA/PA 仅在 `27.1.1+2511875` 上经人工对拍升级为 verified；姓名、合同等仍为
unconfirmed 的字段不得视为 verified。导入性能与内存基线见
[`docs/benchmark.md`](docs/benchmark.md) §14。

---

## 3. 技术栈（已冻结）

| 领域 | 选型 |
| --- | --- |
| 桌面容器 | Electron |
| 渲染层 | React + TypeScript + Vite + Tailwind CSS |
| 数据表格 | TanStack Table |
| 图表 | Apache ECharts |
| 本地后端 | Python 3.12+ sidecar |
| 进程通信 | JSON-RPC over stdio，NDJSON 分帧 |
| 存档解析 | [fmsave](https://github.com/rhiever/fmsave) + Version Adapter |
| 持久化 | SQLite + SQLAlchemy + Alembic |
| 分发打包 | electron-builder + PyInstaller `onedir` |

技术选型不再在本阶段重新讨论。变更任何冻结项都必须新增决策记录，说明触发条件和迁移成本。

---

## 4. 仓库结构

```text
pitchlens/
├── apps/
│   └── desktop/
│       ├── electron/              # 主进程、preload、sidecar 生命周期
│       └── src/                   # React 渲染层
├── backend/
│   ├── pitchlens_backend/
│   │   ├── rpc/                   # JSON-RPC / NDJSON 传输与分发
│   │   ├── parser/                # fmsave 封装、Version Adapter、规范化
│   │   ├── schemas/               # 统一领域模型与 DTO
│   │   ├── database/              # SQLAlchemy 模型、仓储、Alembic
│   │   ├── engines/               # 比较、评分、角色画像等分析能力
│   │   ├── services/              # 用例编排（导入、检索、导出）
│   │   └── utils/                 # 日志、错误、文件哈希等通用工具
│   └── tests/
├── shared/
│   ├── contracts/                 # RPC 方法的跨语言契约与示例
│   └── constants/                 # 跨进程共享常量
├── resources/
│   ├── icons/                     # 自有或已获授权的图标
│   └── role_profiles/             # 角色画像配置（数据来源需记录）
├── scripts/                       # 开发、构建、校验脚本
├── docs/
│   ├── ARCHITECTURE.md
│   └── DECISIONS.md
├── README.md
├── LICENSE                        # PitchLens 自身的 MIT License
├── THIRD_PARTY_NOTICES.md         # 第三方许可证与署名
└── .gitignore
```

当前阶段已包含 `backend` 的解析适配、schema、数据库、导入服务与测试；`apps/desktop` 仍未创建，构建清单和启动脚本在后续 Task 补齐。

---

## 5. 架构原则（摘要）

完整边界见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

- **Parser 只负责把存档转换为统一结构，不负责存储和显示。**
- **前端不直接读取存档，不直接访问文件系统。** 文件选择由 Electron 主进程完成，渲染层只通过受限的 preload API 发起请求。
- **Python sidecar 的 stdout 只输出协议消息，stderr 写日志。** 任何调试输出都不得污染协议流。
- 存档以只读方式处理；解析前复制到临时工作目录，原文件绝不被修改。
- 渲染层不接触 Node.js、SQLite 或原始存档路径；所有能力经由 Electron IPC 和 JSON-RPC 暴露。
- 本地优先：默认不联网、不上传存档、不包含遥测。

---

## 6. 开发路线图（M0–M6）

| 里程碑 | 目标 | 退出条件（草案） |
| --- | --- | --- |
| **M0 初始化** | 仓库骨架、架构文档、冻结决策、许可证与合规声明 | 目录完整，文档可审阅，仓库可提交 |
| **M1 解析验证** | 用 fmsave 对真实 FM27 存档做技术验证，建立 Version Adapter 边界 | 至少两类真实存档可稳定读取；记录可解析球员数、字段清单、失败模式与版本矩阵 |
| **M2 数据底座** | 统一领域模型、SQLite 模式、Alembic 迁移、可重入导入流程 | 导入可重复执行且幂等；失败可回滚；原始存档不被修改 |
| **M3 桌面壳与 RPC** | Electron + React 壳、sidecar 生命周期、NDJSON JSON-RPC、类型化契约 | 冷启动可用；协议错误可诊断；stdout 无日志污染 |
| **M4 球探工作台** | TanStack Table 检索、筛选、排序、球员详情、收藏 | 大数据量下交互可用；收藏本地持久化 |
| **M5 比较与导出** | 多球员横向比较、ECharts 可视化、角色画像、CSV 导出（XLSX 待定） | 比较结果可解释；导出内容与界面一致 |
| **M6 打包与加固** | PyInstaller `onedir`、electron-builder、迁移升级、性能与可访问性 | 干净 Windows 11 机器可安装运行；升级不丢本地数据 |

里程碑不承诺具体日期。每个里程碑开始前，应先补充对应的验收标准和风险清单。

---

## 7. 本地优先与隐私

- 存档、数据库、收藏和导出文件默认只保存在本机。
- 第一版不包含云账户、远程同步、AI 球探或自动更新。
- 不在日志中记录完整存档路径、球员隐私数据或可识别个人的信息；诊断日志默认脱敏。
- 用户选择存档后，程序只读取该文件；临时副本在导入结束或异常退出后的清理策略由 M2 落实。
- 除非未来引入需要联网的功能并单独征得同意，PitchLens 不发起业务网络请求。

---

## 8. 许可证

PitchLens 自身采用 **MIT License**，全文见 [LICENSE](LICENSE)。

第三方依赖的许可证与署名统一记录在 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。其中：

- **fmsave** 采用 MIT License，Copyright (c) 2026 Randal S. Olson；
- fmsave 的 MIT 许可证全文、版权声明与上游项目署名均已保留；
- 若未来以源码、二进制或打包形式分发 fmsave，其许可证与任何上游 NOTICE 必须随分发物一同提供；
- 本项目不使用 Football Manager 官方 Logo、官方 UI 素材或官方数据库，相关权利不因本项目的 MIT 许可证而改变。

---

## 9. 文档索引

- [架构设计](docs/ARCHITECTURE.md)
- [决策记录](docs/DECISIONS.md)
- [字段映射](docs/field_mapping.md)
- [解析器评估与版本策略](docs/parser_recommendation.md)
- [性能基线](docs/benchmark.md)
- [数据质量报告](docs/data_quality_report.json)
- [Task 2A 偏差与验收记录](docs/DEVIATIONS.md)
- [第三方许可证与署名](THIRD_PARTY_NOTICES.md)

---

## 10. 参与与反馈

M0 阶段暂不接受功能型 Pull Request。解析样本、字段映射和兼容性反馈请在 Issue 中描述，**不要上传受版权保护或包含个人信息的存档文件**。提交代码前请阅读架构边界与决策记录；与冻结决策冲突的改动需要先讨论决策，而不是先写实现。
