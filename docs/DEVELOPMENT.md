# PitchLens 开发指南

面向从源码运行、调试和打包 PitchLens 的开发者。最终用户请看根目录
[`README.md`](../README.md)；数据字段语义见 [`DATA_DICTIONARY.md`](DATA_DICTIONARY.md)；
RPC 方法见 [`API.md`](API.md)。

## 1. 环境要求

| 工具 | 版本 | 说明 |
| --- | --- | --- |
| Windows | 10/11 x64 | 仅支持 Windows；打包目标为 Windows 11 x64 |
| Node.js | 24.x（≥ 20） | Electron 与前端构建 |
| pnpm | 12.x（≥ 9） | 仓库使用 pnpm workspace |
| Python | **3.12.x**（64 位） | 固定版本：`fmsave` 与 PyInstaller 均要求 3.12 |
| Git | 任意近期版本 | |

不需要全局安装 Electron、Vite、Playwright 或 PyInstaller，全部通过项目依赖运行。

## 2. 首次搭建

```powershell
git clone <repo-url> pitchlens
cd pitchlens

# Python 虚拟环境（backend）
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -e "backend[dev]"

# Node 依赖（仓库根目录；pnpm workspace 会安装 apps/desktop）
pnpm install
```

可选：生成演示数据库与测试夹具（不接触真实存档）：

```powershell
cd apps\desktop
pnpm seed:demo
```

`seed:demo` 会重建 `backend/var/demo-desktop.db` 并写入
`apps/desktop/tests/fixtures/`；演示数据使用独立的
`apps/desktop/tests/fixtures/demo_nation_map.csv`，不影响真实导入。

## 3. 启动

一键启动（推荐）：

```powershell
.\scripts\dev-start.ps1
```

它会先运行 `dev-doctor.ps1` 做环境检查，再执行 `pnpm dev`（Vite + esbuild + Electron）。
Electron main 会自动拉起 `backend/.venv` 里的 Python sidecar，**不需要**单独启动后端。

常用参数：

```powershell
.\scripts\dev-start.ps1 -SeedDemo      # 先重建演示库/夹具
.\scripts\dev-start.ps1 -StrictDoctor  # 环境检查失败即中止
```

环境诊断：

```powershell
.\scripts\dev-doctor.ps1
```

检查 Node/pnpm/Python、venv 包导入、Electron 运行时、Playwright、sidecar 产物、
本地 `real.db` 与演示夹具；必需项失败返回退出码 1。

手动启动（等价于 `dev-start` 去掉检查）：

```powershell
cd apps\desktop
pnpm dev
```

启动 v1.3.1 正式版（我的俱乐部多战术槽位 + 球员详情队内地位/合同类型解码 + 身价状态语义化）：
开发模式按上面的 `dev-start.ps1` 或 `pnpm dev` 启动即可；也可以直接运行免安装版
`apps\desktop\release-v1.3.1\win-unpacked\PitchLens.exe`（或解压
`PitchLens-1.3.1-win-x64-unpacked.zip` 后运行）。在「导入存档」导入 `.fm`
存档后，点击侧边栏「我的俱乐部」输入俱乐部名称即可开始排阵。详见
[`RELEASE_NOTES_v1.3.1.md`](RELEASE_NOTES_v1.3.1.md)；v1.3.0 说明见
[`RELEASE_NOTES_v1.3.0.md`](RELEASE_NOTES_v1.3.0.md)。

开发模式数据库默认在 Electron `userData`（`%APPDATA%\PitchLens\pitchlens.db`）；
可用环境变量覆盖：

| 变量 | 作用 |
| --- | --- |
| `PITCHLENS_DB` | 指定 SQLite 数据库路径（开发/测试） |
| `PITCHLENS_USER_DATA` | 覆盖 Electron `userData` 目录（隔离测试） |
| `PITCHLENS_SIDECAR_EXE` | 强制使用指定的 sidecar 可执行文件 |

## 4. 测试

### 4.1 后端（pytest）

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

覆盖：schema/解析、导入事务与幂等、质量状态、RPC handler、搜索/比较/导出、
字段质量明细、导入记录安全删除、位置评分、属性差距统计、Alembic 迁移、资源加载，
v1.3.0 的战术目录与俱乐部查询（`tests/test_tactics.py` 11 条），以及 v1.3.1 的身价状态
适配与编码合同值/球员详情暴露（`test_adapter.py`、`test_player_detail.py` 各 1 条）。
v1.3.1 基线（2026-12-28 复跑）：非性能用例 **187 passed, 3 skipped**（18.27s；跳过项为
3 条需要仓库外真实存档样本的既有测试）；`tests/test_performance.py` 本轮未复跑，
v1.3.0-beta.2 记录为 4 条中 3 条通过，`test_filtered_search_under_300ms` 实测约
317–390 ms，略超 300 ms 阈值（环境性能波动）。该文件对机器负载敏感，与其他测试并发运行时
更容易超时。

### 4.2 前端类型检查与构建

```powershell
cd apps\desktop
pnpm typecheck
pnpm build
```

### 4.3 Playwright（Electron）

```powershell
cd apps\desktop
pnpm test:e2e        # mock 项目：51 passed（含 my-club.spec.ts 4 条、profile.spec.ts 9 条）
pnpm test:e2e:real   # real 项目：需要 backend/var/real.db 与真实存档（v1.2.0 未复跑）
```

真实存档测试需要本机一份 FM27 存档副本，用环境变量指定（存档不进仓库）：

```powershell
$env:PITCHLENS_REAL_SAVE = 'D:\<你的存档目录>\<存档名>.fm'
pnpm test:e2e:real
```

缺失时自动 skip；测试只读副本，不修改原存档。

```powershell
pnpm test:e2e:all    # 全部项目（不含 packaged）
```

### 4.4 打包产物验收测试

安装包构建完成后，用独立 profile 对**安装后的 exe**跑完整流程（导入真实存档 →
球员库 → 比较 → 保存/重载方案 → 导出 CSV → sidecar 清理）：

```powershell
cd apps\desktop
$env:PITCHLENS_PACKAGED_EXE = "$env:LOCALAPPDATA\Programs\PitchLens\PitchLens.exe"
pnpm test:e2e:packaged
```

测试只复制存档副本到 `%TEMP%`，不修改原存档；使用隔离的 `PITCHLENS_USER_DATA`，
并在 PATH 中移除 Python/Node，模拟干净机器。结果写入
[`docs/benchmark.md`](benchmark.md) 的 Task 4 章节。

## 5. 打包

### 5.1 Python sidecar（PyInstaller onedir）

```powershell
.\scripts\build-sidecar.ps1
```

产物：`backend/packaging/dist/pitchlens-backend/`（约 40 MB，onedir），
入口 `pitchlens-backend.exe`。脚本会运行 `--check-bundle` 自检
`alembic.ini`、迁移脚本、`nation_name_map.csv` 与 fmsave 版本，并写
`backend/packaging/dist/build-report.json`。

独立验证 RPC：

```powershell
backend\.venv\Scripts\python.exe scripts\verify-sidecar.py
```

### 5.2 Windows 安装包（electron-builder / NSIS）

```powershell
.\scripts\build-installer.ps1
```

等价于 `pnpm build:sidecar && pnpm build && electron-builder --win nsis --x64`。
默认产物：`apps/desktop/release/PitchLens-Setup-1.3.1-x64.exe`，并写
`release-report.json`（大小、SHA256、解包体积）。v1.3.1 正式版输出到独立目录：

```powershell
.\scripts\build-installer.ps1 -OutputDir release-v1.3.1
```

v1.3.1 后端源码有改动（合同 `value_state` 与详情字段），因此不要传 `-SkipSidecar`，脚本会
先运行 `build-sidecar.ps1` 重建 PyInstaller sidecar，再构建前端与安装包。v1.3.0 以及
v1.3.0-beta.1 / v1.3.0-beta.2 的产物保留在
`apps/desktop/release-v1.3.0/`、`apps/desktop/release-v1.3.0-beta.1/`、
`apps/desktop/release-v1.3.0-beta.2/`。

若默认目录被占用（例如旧 `app.asar` 仍被系统索引锁定），也可输出到新目录：

```powershell
.\scripts\build-installer.ps1 -SkipSidecar -OutputDir release-rc2
```

网络受限时可使用镜像（不改变仓库配置）：

```powershell
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
```

### 5.3 免安装 unpacked 包（v1.3.1）

`apps/desktop/release-v1.3.1/` 存放当前正式版产物（gitignored）：
`win-unpacked/`、`PitchLens-1.3.1-win-x64-unpacked.zip`、`unpacked-report.json`、
`SHA256SUMS.txt` 与 `TESTING.txt`（v1.3.0、v1.3.0-beta.2、v1.3.0-beta.1 与 v1.2.0 的旧包
分别保留在 `apps/desktop/release-v1.3.0/`、`apps/desktop/release-v1.3.0-beta.2/`、
`apps/desktop/release-v1.3.0-beta.1/`、`apps/desktop/release-v1.2.0-unpacked/`）。
刷新方式：先执行 `scripts/build-installer.ps1 -OutputDir release-v1.3.1`（后端有改动，
同时重建 sidecar 并生成安装包与该目录下的 `win-unpacked`；unpacked 不需要 NSIS 阶段生成的
`resources/elevate.exe`，压缩前将其移除），再用 `Compress-Archive` 重新压缩 ZIP，并更新
`unpacked-report.json`、`TESTING.txt` 中的文件数、字节数与 SHA-256。

安装包白名单见 `apps/desktop/electron-builder.yml`：只包含 `dist/`、`package.json`
与 sidecar；`docs/`、`backend/var/`、`backend/tests/`、开发依赖不会进入安装包。

## 6. 目录结构

```
apps/desktop/          Electron + React + Vite 桌面端
  electron/            main / preload / sidecar / IPC
  src/                 React 页面与组件
  tests/e2e/           Playwright（mock / real / packaged）
backend/               Python sidecar
  pitchlens_backend/   解析、导入、查询、RPC、导出
  alembic/             数据库迁移
  packaging/           PyInstaller spec 与产物（gitignored）
  tests/               pytest 与真实存档夹具
docs/                  契约、数据字典、基准、限制与截图
scripts/               构建/开发/诊断脚本
shared/                前后端共享的 JSON schema/常量
```

## 7. 常见问题

- **`electron.exe` 缺失**：`pnpm exec electron install`，或重新 `pnpm install`。
- **sidecar 启动失败**：看 `%APPDATA%\PitchLens\logs\sidecar.stderr.log`；确认
  `backend\.venv` 的 Python 3.12 能 `import fmsave`。
- **端口/单实例**：应用是单实例的；已运行时再次启动只会聚焦已有窗口。
- **真实测试被 skip**：缺 `backend/var/real.db` 或真实存档；先按 `.env.example`
  的说明生成（见 `backend/tests` 文档），或忽略 real 项目。
- **打包下载卡住**：设置上面的镜像环境变量后重试。
