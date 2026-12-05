# 第三方许可证与署名（Third-Party Notices）

PitchLens 自身采用 MIT License，全文见仓库根目录的 [LICENSE](LICENSE)。

本文件记录 PitchLens 使用、依赖或分发的第三方软件及其许可证。发布任何安装包、便携目录或源码归档前，必须确认本文件与打包内容一致。完整的直接与间接依赖清单（含版本与许可证）由
`scripts/generate-dependency-inventory.py` 生成到 [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)；
本文件只保留需要全文转载或特别说明的部分。

---

## 1. fmsave

- 项目：**fmsave**
- 上游：<https://github.com/rhiever/fmsave>
- PyPI：<https://pypi.org/project/fmsave/>
- 用途：只读解析 Football Manager 26/27 存档
- 许可：**MIT License**
- 版权：Copyright (c) 2026 Randal S. Olson
- 初始化时核对版本：PyPI `0.17.0`（2026-12-01 发布）；上游 `main` 分支（2026-12-03 检索）

### 1.1 上游 NOTICE 说明

截至 2026-12-03，fmsave 上游仓库通过 `LICENSE` 文件提供 MIT 许可证，根目录未包含单独的 `NOTICE` 文件。其许可证中的版权与许可声明即为需要保留的 notice；本文件完整转载如下，并在所有包含 fmsave 代码或二进制组件的分发物中随附。

> 如果上游未来新增 `NOTICE`、版权变更或其他署名要求，必须在发布前同步更新本文件；本段说明不替代上游当时的实际许可证文本。

### 1.2 MIT License 全文（fmsave）

```text
MIT License

Copyright (c) 2026 Randal S. Olson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. 国家 UID → 名称映射表

- 文件：`backend/pitchlens_backend/resources/nation_name_map.csv`（随 backend 包与安装包分发）
- 主要来源：FM Base 论坛帖 “Unique ID's of Nations and Clubs”（2010-08-03），
  <https://fm-base.co.uk/threads/unique-ids-of-nations-and-clubs.40543/>，检索日期 2026-12-05
- 性质：社区整理的**事实性** UID 与名称对照；208 行来自该列表，19 行由存档中的俱乐部/球员证据旁证，
  2 行（Monaco、Zanzibar）由用户确认，22 行历史条目有意留空
- 署名：PitchLens 不主张对国家名称或 FM Base 汇编内容的所有权；CSV 的 `note` 列逐行记录来源。
  详细 provenance 与交叉验证见 [`docs/DEVIATIONS.md`](docs/DEVIATIONS.md) §10 与
  [`docs/nation_name_map.md`](docs/nation_name_map.md)
- 分发说明：该表仅包含事实性 ID→英文名对照，不含游戏数据库、Logo 或 UI 素材

---

## 3. 其他依赖

完整清单（Python 运行时 14 个包、Node 运行时 11 个包，以及构建/测试工具链）见
[`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)。摘要：

| 依赖 | 版本 | 许可证 | 用途 |
| --- | --- | --- | --- |
| fmsave | 0.17.0 | MIT | 存档只读解析（见 §1） |
| SQLAlchemy | 2.1.9 | MIT | ORM 与 SQLite 访问 |
| Alembic | 1.20.1 | MIT | 数据库迁移（随包分发 `alembic.ini` + `alembic/`） |
| pydantic / pydantic_core | 2.14.4 / 2.50.5 | MIT | RPC 参数与数据校验 |
| openpyxl | 3.1.5 | MIT | XLSX 导出 |
| psutil | 7.2.2 | BSD-3-Clause | 导入峰值内存统计 |
| backports.zstd / typing_extensions | 1.8.1 / 4.16.0 | PSF-2.0 | zstd 解压与类型支持 |
| React / React DOM | 19.3.1 | MIT | 前端 UI |
| @tanstack/react-table / react-virtual | 8.21.3 / 3.14.32 | MIT | 表格与虚拟滚动 |
| Apache ECharts / zrender | 6.1.0 / 6.1.0 | Apache-2.0 / BSD-3-Clause | 雷达图与热力图 |
| zod | 3.25.76 | MIT | 前端数据校验 |
| Electron | 45.6.1 | MIT | 桌面运行时（含 Chromium，BSD-3-Clause 等） |

构建/测试工具（Vite、TypeScript、Tailwind、Playwright、pytest 等）不进入安装包，
其许可证同样记录在 `docs/DEPENDENCIES.md`。所有**运行时**依赖均为宽松许可证
（MIT/BSD/Apache-2.0/PSF-2.0），无 GPL/AGPL/LGPL 或 source-available 许可。
唯一的 GPL 组件是构建工具 **PyInstaller 6.16.0（GPLv2 + bootloader exception）**：
其引导代码随 sidecar exe 分发，但 PyInstaller 的 Bootloader Exception 明确允许
以任何许可证分发打包后的程序；应用自身代码仍为 MIT。

Electron 与 Chromium 的许可证全文随安装包分发：`LICENSE.electron.txt` 与
`LICENSES.chromium.html`。

发布检查要求：

1. 记录包名、版本、许可证和用途（由生成脚本保证）；
2. 保留所有要求随分发物提供的许可证与 NOTICE 全文；
3. 对 copyleft、源码可用（source-available）或非商业许可证进行单独评审；
4. 在发布检查中确认本文件、`docs/DEPENDENCIES.md` 与实际依赖一致；
5. 不把官方 Football Manager 素材当作“第三方依赖”引入。

---

## 4. 商标与素材声明

PitchLens 是非官方项目，与 Sports Interactive 及 SEGA 无关联、未获授权、未获赞助或背书。

- 不使用 Football Manager 官方 Logo、官方 UI 素材、官方数据库、官方字体或官方图标。
- Football Manager、Sports Interactive、SEGA 及相关名称与标识是其各自权利人的商标或注册商标。
- 本项目仅在说明兼容性时以文字方式提及这些名称。
- 本项目 MIT 许可证仅适用于 PitchLens 自身代码与文档，不授予任何 Football Manager 相关素材、商标或数据库的权利。
- 安装包不包含用户存档、用户数据库、开发截图或开发依赖。
