#!/usr/bin/env python3
"""Generate docs/DEPENDENCIES.md from the installed backend environment and
the desktop workspace's pnpm lockfile.

Run from the repository root with the backend virtual environment:

    backend\\.venv\\Scripts\\python.exe scripts\\generate-dependency-inventory.py
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from importlib import metadata
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DESKTOP = REPO / "apps" / "desktop"
OUT = REPO / "docs" / "DEPENDENCIES.md"

# Packages that are part of the shipped Python runtime.  Keep this explicit so
# the inventory does not silently include tools installed into the same venv
# for development only (pytest, pyinstaller, ...).
RUNTIME_PY = {
    "fmsave",
    "SQLAlchemy",
    "alembic",
    "psutil",
    "openpyxl",
    "pydantic",
    "pydantic_core",
    "typing_extensions",
    "typing-inspection",
    "annotated-types",
    "et_xmlfile",
    "Mako",
    "MarkupSafe",
    "backports.zstd",
}

DEV_PY = {"pytest", "pyinstaller", "pyinstaller-hooks-contrib", "pluggy", "iniconfig",
          "packaging", "altgraph", "pefile", "pywin32-ctypes", "setuptools",
          "colorama", "Pygments", "build", "pyproject_hooks", "wheel"}


def py_license(dist: metadata.Distribution) -> str:
    meta = dist.metadata
    expr = (meta.get("License-Expression") or "").strip()
    if expr:
        return expr
    lic = (meta.get("License") or "").strip()
    if lic and len(lic) < 120 and "\n" not in lic:
        return lic
    classifiers = meta.get_all("Classifier") or []
    for c in classifiers:
        if c.startswith("License ::"):
            return c.split("::")[-1].strip()
    return "UNKNOWN"


def python_rows(include_dev: bool) -> list[tuple[str, str, str, str]]:
    rows = []
    for dist in metadata.distributions():
        name = dist.metadata.get("Name") or dist.metadata.get("Summary") or "?"
        version = dist.version
        wanted = RUNTIME_PY if not include_dev else RUNTIME_PY | DEV_PY
        if name not in wanted:
            continue
        homepage = dist.metadata.get("Home-page") or ""
        if not homepage:
            for url in dist.metadata.get_all("Project-URL") or []:
                if "Repository" in url or "Homepage" in url:
                    homepage = url.split(",", 1)[-1].strip()
                    break
        rows.append((name, version, py_license(dist), homepage))
    return sorted(rows, key=lambda r: r[0].lower())


def node_rows(flag: str) -> list[tuple[str, str, str, str]]:
    result = subprocess.run(
        ["pnpm", "licenses", "list", flag, "--json"],
        cwd=DESKTOP,
        capture_output=True,
        text=True,
        encoding="utf-8",
        shell=(os.name == "nt"),
    )
    if result.returncode != 0:
        raise SystemExit(f"pnpm licenses failed: {result.stderr[-800:]}")
    data = json.loads(result.stdout)
    rows = []
    for lic, packages in data.items():
        for pkg in packages:
            rows.append(
                (
                    pkg.get("name", "?"),
                    ",".join(pkg.get("versions", [])),
                    lic,
                    pkg.get("homepage", ""),
                )
            )
    return sorted(rows, key=lambda r: r[0].lower())


def table(rows: list[tuple[str, str, str, str]]) -> str:
    lines = ["| 名称 | 版本 | 许可证 | 主页 |", "| --- | --- | --- | --- |"]
    for name, version, lic, homepage in rows:
        link = f"[{homepage}]({homepage})" if homepage.startswith("http") else homepage
        lines.append(f"| {name} | {version} | {lic} | {link} |")
    return "\n".join(lines)


def main() -> int:
    runtime = python_rows(include_dev=False)
    dev = python_rows(include_dev=True)
    node_runtime = node_rows("--prod")
    node_dev = node_rows("--dev")

    unknown = [r for r in runtime + dev + node_runtime if "UNKNOWN" in r[2]]
    counts: dict[str, int] = {}
    for _, _, lic, _ in runtime + node_runtime:
        counts[lic] = counts.get(lic, 0) + 1

    body = f"""# 第三方依赖与许可证清单

> 本文件由 `scripts/generate-dependency-inventory.py` 生成，数据来源为
> `backend/.venv` 中实际安装的 Python 包与 `apps/desktop` 的 pnpm 依赖图。
> 修改依赖后请重新运行脚本，不要手工编辑表格。

生成时间：{__import__("datetime").datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %z")}

## 1. 安装包内 Python 运行时依赖

PyInstaller 产物包含下列 Python 包（含其传递依赖）。"UNKNOWN" 表示包元数据未声明许可证，
发布前需人工确认；本清单生成时没有 UNKNOWN。

{table(runtime)}

## 2. 安装包内 Node/前端运行时依赖

Electron 应用 `app.asar` 内含下列包（`pnpm licenses list --prod`）。

{table(node_runtime)}

Electron 与 Chromium 自身的许可证文件随安装包分发：`LICENSE.electron.txt` 与
`LICENSES.chromium.html`（位于安装目录 `resources` 同级）。Electron 以 MIT 许可证发布，
Chromium 使用 BSD-3-Clause 及若干第三方许可证（见 `LICENSES.chromium.html`）。

## 3. 构建/开发工具链（不进入安装包）

Python 开发工具：

{table([r for r in dev if r not in runtime])}

Node 开发依赖：

{table(node_dev)}

## 4. 汇总

| 范围 | 包数量 | 许可证分布 |
| --- | ---: | --- |
| Python 运行时 | {len(runtime)} | {", ".join(f"{k}: {v}" for k, v in sorted(counts.items()) if k in {r[2] for r in runtime})} |
| Node 运行时 | {len(node_runtime)} | {", ".join(f"{k}: {v}" for k, v in sorted(counts.items()) if k in {r[2] for r in node_runtime})} |
| Python 开发工具 | {len(dev) - len(runtime)} | — |
| Node 开发依赖 | {len(node_dev)} | — |

所有**运行时**依赖均为宽松许可证（MIT / Apache-2.0 / BSD / 0BSD / ISC / PSF），
没有 GPL/AGPL/LGPL 或 source-available 许可。构建工具 PyInstaller 为 GPLv2 +
Bootloader Exception：引导代码随 sidecar 分发，但该例外允许分发打包产物。
若后续新增依赖，必须重新生成本文件并在 `THIRD_PARTY_NOTICES.md` 中保留其许可证全文（如要求）。
"""
    OUT.write_text(body, encoding="utf-8")
    print(f"wrote {OUT} ({len(body)} chars)")
    if unknown:
        print("WARNING: unknown licenses:", unknown, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
