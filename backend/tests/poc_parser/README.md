# FM27 Parser POC（fmsave 技术预研）

**性质：研究用独立子项目。** 本目录不是正式 backend 代码，不经受 backend 的架构/依赖约束（不属于 PL-DEC-009 的五个正式层），
也不得被 `backend/` 的生产模块 import。验证通过后，正式 Parser 在 `backend/pitchlens_backend/parser/` 另起实现。

- 目的：验证 `fmsave` 能否作为 PitchLens 第一版 FM27 存档 Parser（Task 1.2–1.5）。
- 结论与证据：`../../../docs/fmsave_analysis.md`、`../../../docs/benchmark.md`、
  `../../../docs/parser_recommendation.md`、`../../../docs/data_quality_report.json`。
- 已用真实存档验证：`D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm`（FM27 `27.1.1+2511875`，
  42,347 名球员；原件 SHA-256 测试前后一致）。

## 安全约束（与 PL-DEC-010 一致）

- **只读原始存档**：脚本先对原文件做 SHA-256，复制到临时目录，只解析副本；结束前再次哈希原文件并输出
  `source_integrity.unchanged`。解析失败/取消也会清理临时副本（`--keep-copy` 除外，仅用于调试）。
- 真实存档测试使用的项目内副本在 `tmp_saves/`（不提交、不解析原件）；**不要**把 `tmp_saves/` 里的副本写回游戏目录。
- 不读取游戏内存、不联网、不依赖官方数据文件。
- 任何输出都带 `test_class`：`real`（真实 FM27 存档）或 `simulated`（合成/模拟数据），防止把模拟结果误报成真实验证。

## 安装

```powershell
cd backend/tests/poc_parser
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## 用法

```powershell
# 1) 只读复制真实存档到项目临时目录（先建 tmp_saves/，不要直接解析原件）
Copy-Item -LiteralPath 'D:\Football Manager\Lan Charles-阿斯顿维拉 (v03).fm' `
    -Destination '.\tmp_saves\Lan Charles-阿斯顿维拉 (v03).fm'

# 2) 解析副本（POC 会再复制一次到 %TEMP%，原件/项目副本都不会被写）
.\.venv\Scripts\python.exe fm27_poc.py ".\tmp_saves\Lan Charles-阿斯顿维拉 (v03).fm" `
    --test-class real --out results\real

# 3) 仅测 fmsave 解码耗时/内存（不含 POC 的 JSON 导出与质量分析）
.\.venv\Scripts\python.exe measure_decode.py ".\tmp_saves\Lan Charles-阿斯顿维拉 (v03).fm" `
    --out results\real\decode_only.json

# 4) 生成字段质量报告
.\.venv\Scripts\python.exe build_quality_report.py --run results\real\run_report.json `
    --out results\real\data_quality_report.json --test-class real

# 5) 从证据 JSON 重新渲染 docs/benchmark.md（真实 + 模拟两套结果）
.\.venv\Scripts\python.exe make_benchmark_doc.py

# 6) 12 个错误场景（全部为模拟/代码级测试，会自建 fixture）
.\.venv\Scripts\python.exe run_error_tests.py --out results\error_handling
```

模拟数据路径（无真实存档时）：

```powershell
.\.venv\Scripts\python.exe fm27_poc.py results\fm26-simulated\career.fm --test-class simulated --out results\fm26-simulated
```

常用参数：`--strict`（fmsave blocking reader check 直接抛错）、`--limit-players N`（大存档抽样）、
`--sample-size N`（sample_output 的记录数）、`--keep-copy`、`--quiet`。

## 输出

| 文件 | 内容 |
| --- | --- |
| `run_report.json` | 版本检测、耗时、内存、读取率、缺失/未验证字段、warning/error、源文件完整性 |
| `players.json` / `.csv` | 全部球员（52 个标准字段 + 15 个位置列 + 52 属性列） |
| `clubs.json` / `.csv` | 俱乐部 |
| `contracts.json` / `.csv` | 合同（含条款/奖金链计数） |
| `sample_output.json` / `.csv` | 前 N 条球员样本（JSON 含版本/来源信息与样本球员；CSV 为同一批样本的宽表） |
| `data_quality_report.json` | 每字段 verified / unconfirmed / missing + 观测计数 + fmsave 注册表快照 |
| `decode_only.json` | 仅 fmsave 解码的耗时/内存（`measure_decode.py`） |

CSV 为 `utf-8-sig`（Excel 兼容）；空值为空字符串，JSON 为 `null`。日期 ISO 8601。未知枚举保留 `raw` 与 `label`。

真实存档产物规模（42,347 球员）：`players.json` 约 217 MB、`players.csv` 约 18 MB、`run_report.json` 约 44 KB。
因此 POC 的 `export_bulk` 耗时 112 s、峰值 2 GB；正式 Adapter 必须流式写 SQLite，不要复制这一实现。

## 文件

| 文件 | 作用 |
| --- | --- |
| `fm27_poc.py` | 主 POC：复制→打开→检测→读取→扁平化→导出→分析→报告 |
| `measure_decode.py` | 隔离测量 fmsave 的 open/clubs/players/contracts 耗时与内存 |
| `synthetic.py` | 合成存档构造器（FM27 元数据、超版本、未验证 build、FM26 生涯、大 section、损坏变体） |
| `make_fixtures.py` | 生成 `fixtures_demo/` 下的两个演示存档（FM26 生涯、FM27 元数据） |
| `build_quality_report.py` | 由 run_report 生成字段级质量 JSON（含 fmsave 注册表与已知缺口） |
| `make_benchmark_doc.py` | 由真实/模拟 run_report + 质量 JSON 渲染 `docs/benchmark.md` |
| `run_error_tests.py` | 12 个错误/边界场景，输出 `error_handling.json` |
| `upstream_fixtures/` | 来自 fmsave 仓库测试套件的合成存档构造器（MIT，见 `upstream_fixtures/README.md`） |
| `tmp_saves/` | 真实存档的项目内副本（本地测试用，不入库；`results/real/` 是产物） |
| `requirements.txt` | fmsave 与可选 psutil 版本 |

## 已知限制

- 合成 fixture 只覆盖 fmsave **支持**的 FM26 结构；FM27 只能构造"元数据可打开、表不可读"的存档。
  真实 FM27 的可读性已由 1 个 27.1.1 存档证明，但其他 build 未测。
- `fmsave.validate_save()` 必须传 `Save` 对象；本 POC 已验证该行为并以 `--strict`/质量报告替代。
- 大存档内存：fmsave 单 section 解压上限 64×（整档 32×），超过即 `CorruptSaveError`；真实 42k 球员解码峰值
  约 424 MB（RSS ~536 MB）、耗时 86 s。POC 默认全量加载 + 全量 JSON 导出，正式实现应流式入库。
- 真实存档是未注册 build（`known_build=false`）；CA/PA、姓名、俱乐部归属、合同工资仍为 `unconfirmed`，
  Gate 1 评审需决定该 build 的放行策略。
