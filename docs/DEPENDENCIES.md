# 第三方依赖与许可证清单

> 本文件由 `scripts/generate-dependency-inventory.py` 生成，数据来源为
> `backend/.venv` 中实际安装的 Python 包与 `apps/desktop` 的 pnpm 依赖图。
> 修改依赖后请重新运行脚本，不要手工编辑表格。

生成时间：2026-12-05 21:49 +0800

## 1. 安装包内 Python 运行时依赖

PyInstaller 产物包含下列 Python 包（含其传递依赖）。"UNKNOWN" 表示包元数据未声明许可证，
发布前需人工确认；本清单生成时没有 UNKNOWN。

| 名称 | 版本 | 许可证 | 主页 |
| --- | --- | --- | --- |
| alembic | 1.20.1 | MIT | [https://alembic.sqlalchemy.org](https://alembic.sqlalchemy.org) |
| annotated-types | 0.8.0 | MIT | [https://github.com/annotated-types/annotated-types](https://github.com/annotated-types/annotated-types) |
| backports.zstd | 1.8.1 | PSF-2.0 | [https://github.com/rogdham/backports.zstd](https://github.com/rogdham/backports.zstd) |
| et_xmlfile | 2.0.0 | MIT | [https://foss.heptapod.net/openpyxl/et_xmlfile](https://foss.heptapod.net/openpyxl/et_xmlfile) |
| fmsave | 0.17.0 | MIT | [https://github.com/rhiever/fmsave](https://github.com/rhiever/fmsave) |
| Mako | 1.4.3 | MIT | [https://www.makotemplates.org/](https://www.makotemplates.org/) |
| MarkupSafe | 3.0.4 | BSD-3-Clause |  |
| openpyxl | 3.1.5 | MIT | [https://openpyxl.readthedocs.io](https://openpyxl.readthedocs.io) |
| psutil | 7.2.2 | BSD-3-Clause | [https://github.com/giampaolo/psutil](https://github.com/giampaolo/psutil) |
| pydantic | 2.14.4 | MIT | [https://github.com/pydantic/pydantic](https://github.com/pydantic/pydantic) |
| pydantic_core | 2.50.5 | MIT | [https://github.com/pydantic/pydantic](https://github.com/pydantic/pydantic) |
| SQLAlchemy | 2.1.9 | MIT | [https://www.sqlalchemy.org](https://www.sqlalchemy.org) |
| typing-inspection | 0.4.5 | MIT | [https://github.com/pydantic/typing-inspection](https://github.com/pydantic/typing-inspection) |
| typing_extensions | 4.16.0 | PSF-2.0 | [https://github.com/python/typing_extensions](https://github.com/python/typing_extensions) |

## 2. 安装包内 Node/前端运行时依赖

Electron 应用 `app.asar` 内含下列包（`pnpm licenses list --prod`）。

| 名称 | 版本 | 许可证 | 主页 |
| --- | --- | --- | --- |
| @tanstack/react-table | 8.21.3 | MIT | [https://tanstack.com/table](https://tanstack.com/table) |
| @tanstack/react-virtual | 3.14.32 | MIT | [https://tanstack.com/virtual](https://tanstack.com/virtual) |
| @tanstack/table-core | 8.21.3 | MIT | [https://tanstack.com/table](https://tanstack.com/table) |
| @tanstack/virtual-core | 3.19.17 | MIT | [https://tanstack.com/virtual](https://tanstack.com/virtual) |
| echarts | 6.1.0 | Apache-2.0 | [https://echarts.apache.org](https://echarts.apache.org) |
| react | 19.3.1 | MIT | [https://react.dev/](https://react.dev/) |
| react-dom | 19.3.1 | MIT | [https://react.dev/](https://react.dev/) |
| scheduler | 0.28.0 | MIT | [https://react.dev/](https://react.dev/) |
| tslib | 2.3.0 | 0BSD | [https://www.typescriptlang.org/](https://www.typescriptlang.org/) |
| zod | 3.25.76 | MIT | [https://zod.dev](https://zod.dev) |
| zrender | 6.1.0 | BSD-3-Clause | [https://github.com/ecomfe/zrender#readme](https://github.com/ecomfe/zrender#readme) |

Electron 与 Chromium 自身的许可证文件随安装包分发：`LICENSE.electron.txt` 与
`LICENSES.chromium.html`（位于安装目录 `resources` 同级）。Electron 以 MIT 许可证发布，
Chromium 使用 BSD-3-Clause 及若干第三方许可证（见 `LICENSES.chromium.html`）。

## 3. 构建/开发工具链（不进入安装包）

Python 开发工具：

| 名称 | 版本 | 许可证 | 主页 |
| --- | --- | --- | --- |
| altgraph | 0.17.5 | MIT | [https://altgraph.readthedocs.io](https://altgraph.readthedocs.io) |
| build | 1.6.1 | MIT |  |
| colorama | 0.4.6 | BSD License | [https://github.com/tartley/colorama](https://github.com/tartley/colorama) |
| iniconfig | 2.3.1 | MIT | [https://github.com/pytest-dev/iniconfig](https://github.com/pytest-dev/iniconfig) |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause |  |
| pefile | 2023.2.7 | MIT | [https://github.com/erocarrera/pefile](https://github.com/erocarrera/pefile) |
| pluggy | 1.7.0 | MIT | [https://github.com/pytest-dev/pluggy](https://github.com/pytest-dev/pluggy) |
| Pygments | 2.21.0 | BSD-2-Clause | [https://pygments.org](https://pygments.org) |
| pyinstaller | 6.16.0 | GNU General Public License v2 (GPLv2) | [https://pyinstaller.org](https://pyinstaller.org) |
| pyinstaller-hooks-contrib | 2026.10 | Apache Software License | [https://github.com/pyinstaller/pyinstaller-hooks-contrib](https://github.com/pyinstaller/pyinstaller-hooks-contrib) |
| pyproject_hooks | 1.3.3 | MIT |  |
| pytest | 9.2.0 | MIT | [https://docs.pytest.org/en/latest/](https://docs.pytest.org/en/latest/) |
| pywin32-ctypes | 0.2.3 | BSD-3-Clause | [https://github.com/enthought/pywin32-ctypes](https://github.com/enthought/pywin32-ctypes) |
| setuptools | 84.2.1 | MIT |  |
| wheel | 0.48.0 | MIT |  |

Node 开发依赖：

| 名称 | 版本 | 许可证 | 主页 |
| --- | --- | --- | --- |
| @babel/code-frame | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-code-frame](https://babel.dev/docs/en/next/babel-code-frame) |
| @babel/compat-data | 7.29.17 | MIT | [https://github.com/babel/babel#readme](https://github.com/babel/babel#readme) |
| @babel/core | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-core](https://babel.dev/docs/en/next/babel-core) |
| @babel/generator | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-generator](https://babel.dev/docs/en/next/babel-generator) |
| @babel/helper-compilation-targets | 7.29.17 | MIT | [https://github.com/babel/babel#readme](https://github.com/babel/babel#readme) |
| @babel/helper-globals | 7.29.17 | MIT | [https://github.com/babel/babel#readme](https://github.com/babel/babel#readme) |
| @babel/helper-module-imports | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-helper-module-imports](https://babel.dev/docs/en/next/babel-helper-module-imports) |
| @babel/helper-module-transforms | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-helper-module-transforms](https://babel.dev/docs/en/next/babel-helper-module-transforms) |
| @babel/helper-plugin-utils | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-helper-plugin-utils](https://babel.dev/docs/en/next/babel-helper-plugin-utils) |
| @babel/helper-string-parser | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-helper-string-parser](https://babel.dev/docs/en/next/babel-helper-string-parser) |
| @babel/helper-validator-identifier | 7.29.17 | MIT | [https://github.com/babel/babel#readme](https://github.com/babel/babel#readme) |
| @babel/helper-validator-option | 7.29.17 | MIT | [https://github.com/babel/babel#readme](https://github.com/babel/babel#readme) |
| @babel/helpers | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-helpers](https://babel.dev/docs/en/next/babel-helpers) |
| @babel/parser | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-parser](https://babel.dev/docs/en/next/babel-parser) |
| @babel/plugin-transform-react-jsx-self | 7.29.7 | MIT | [https://babel.dev/docs/en/next/babel-plugin-transform-react-jsx-self](https://babel.dev/docs/en/next/babel-plugin-transform-react-jsx-self) |
| @babel/plugin-transform-react-jsx-source | 7.29.7 | MIT | [https://babel.dev/docs/en/next/babel-plugin-transform-react-jsx-source](https://babel.dev/docs/en/next/babel-plugin-transform-react-jsx-source) |
| @babel/template | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-template](https://babel.dev/docs/en/next/babel-template) |
| @babel/traverse | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-traverse](https://babel.dev/docs/en/next/babel-traverse) |
| @babel/types | 7.29.17 | MIT | [https://babel.dev/docs/en/next/babel-types](https://babel.dev/docs/en/next/babel-types) |
| @electron-internal/extract-zip | 1.0.11 | MIT | [https://github.com/electron/extract-zip#readme](https://github.com/electron/extract-zip#readme) |
| @electron/asar | 3.4.1 | MIT | [https://github.com/electron/asar](https://github.com/electron/asar) |
| @electron/fuses | 1.8.0 | MIT | [https://github.com/electron/fuses#readme](https://github.com/electron/fuses#readme) |
| @electron/get | 3.1.0,5.1.0 | MIT | [https://github.com/electron/get#readme](https://github.com/electron/get#readme) |
| @electron/notarize | 2.5.0 | MIT | [https://github.com/electron/notarize#readme](https://github.com/electron/notarize#readme) |
| @electron/osx-sign | 1.3.3 | BSD-2-Clause | [https://github.com/electron/osx-sign](https://github.com/electron/osx-sign) |
| @electron/rebuild | 4.2.1 | MIT | [https://github.com/electron/rebuild](https://github.com/electron/rebuild) |
| @electron/universal | 2.0.3 | MIT | [https://github.com/electron/universal#readme](https://github.com/electron/universal#readme) |
| @electron/windows-sign | 1.2.2 | BSD-2-Clause | [https://github.com/electron/windows-sign](https://github.com/electron/windows-sign) |
| @esbuild/win32-x64 | 0.28.2 | MIT | [https://github.com/evanw/esbuild#readme](https://github.com/evanw/esbuild#readme) |
| @isaacs/fs-minipass | 4.0.1 | ISC | [https://github.com/npm/fs-minipass#readme](https://github.com/npm/fs-minipass#readme) |
| @jridgewell/gen-mapping | 0.3.13 | MIT | [https://github.com/jridgewell/sourcemaps/tree/main/packages/gen-mapping](https://github.com/jridgewell/sourcemaps/tree/main/packages/gen-mapping) |
| @jridgewell/remapping | 2.3.5 | MIT | [https://github.com/jridgewell/sourcemaps/tree/main/packages/remapping](https://github.com/jridgewell/sourcemaps/tree/main/packages/remapping) |
| @jridgewell/resolve-uri | 3.1.3 | MIT | [https://github.com/jridgewell/resolve-uri#readme](https://github.com/jridgewell/resolve-uri#readme) |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | [https://github.com/jridgewell/sourcemaps/tree/main/packages/sourcemap-codec](https://github.com/jridgewell/sourcemaps/tree/main/packages/sourcemap-codec) |
| @jridgewell/trace-mapping | 0.3.31 | MIT | [https://github.com/jridgewell/sourcemaps/tree/main/packages/trace-mapping](https://github.com/jridgewell/sourcemaps/tree/main/packages/trace-mapping) |
| @malept/cross-spawn-promise | 2.0.0 | Apache-2.0 | [https://github.com/malept/cross-spawn-promise#readme](https://github.com/malept/cross-spawn-promise#readme) |
| @malept/flatpak-bundler | 0.4.0 | MIT | [https://github.com/malept/flatpak-bundler#readme](https://github.com/malept/flatpak-bundler#readme) |
| @noble/hashes | 1.8.0 | MIT | [https://paulmillr.com/noble/](https://paulmillr.com/noble/) |
| @peculiar/asn1-schema | 2.11.1 | MIT | [https://github.com/PeculiarVentures/asn1-schema/tree/master/packages/schema#readme](https://github.com/PeculiarVentures/asn1-schema/tree/master/packages/schema#readme) |
| @peculiar/json-schema | 1.1.12 | MIT | [https://github.com/PeculiarVentures/json-schema#readme](https://github.com/PeculiarVentures/json-schema#readme) |
| @peculiar/utils | 2.0.3 | MIT | [https://github.com/PeculiarVentures/pvtsutils#readme](https://github.com/PeculiarVentures/pvtsutils#readme) |
| @peculiar/webcrypto | 1.7.2 | MIT | [https://github.com/PeculiarVentures/webcrypto#readme](https://github.com/PeculiarVentures/webcrypto#readme) |
| @playwright/test | 1.65.2 | Apache-2.0 | [https://playwright.dev](https://playwright.dev) |
| @rolldown/pluginutils | 1.0.0-rc.3 | MIT | [https://rolldown.rs/](https://rolldown.rs/) |
| @rollup/rollup-win32-x64-gnu | 4.69.3 | MIT | [https://rollupjs.org/](https://rollupjs.org/) |
| @rollup/rollup-win32-x64-msvc | 4.69.3 | MIT | [https://rollupjs.org/](https://rollupjs.org/) |
| @sindresorhus/is | 4.6.0 | MIT | [https://github.com/sindresorhus/is#readme](https://github.com/sindresorhus/is#readme) |
| @szmarczak/http-timer | 4.0.6 | MIT | [https://github.com/szmarczak/http-timer#readme](https://github.com/szmarczak/http-timer#readme) |
| @tailwindcss/node | 4.3.5 | MIT | [https://tailwindcss.com](https://tailwindcss.com) |
| @tailwindcss/oxide | 4.3.5 | MIT | [https://github.com/tailwindlabs/tailwindcss#readme](https://github.com/tailwindlabs/tailwindcss#readme) |
| @tailwindcss/oxide-wasm32-wasi | 4.3.5 | MIT | [https://github.com/tailwindlabs/tailwindcss#readme](https://github.com/tailwindlabs/tailwindcss#readme) |
| @tailwindcss/oxide-win32-x64-msvc | 4.3.5 | MIT | [https://github.com/tailwindlabs/tailwindcss#readme](https://github.com/tailwindlabs/tailwindcss#readme) |
| @tailwindcss/vite | 4.3.5 | MIT | [https://tailwindcss.com](https://tailwindcss.com) |
| @types/babel__core | 7.20.5 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__core](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__core) |
| @types/babel__generator | 7.27.0 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__generator](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__generator) |
| @types/babel__template | 7.4.4 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__template](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__template) |
| @types/babel__traverse | 7.28.0 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__traverse](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/babel__traverse) |
| @types/cacheable-request | 6.0.3 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/cacheable-request](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/cacheable-request) |
| @types/debug | 4.1.13 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/debug](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/debug) |
| @types/estree | 1.0.11 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/estree](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/estree) |
| @types/fs-extra | 9.0.13 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/fs-extra](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/fs-extra) |
| @types/http-cache-semantics | 4.2.0 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/http-cache-semantics](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/http-cache-semantics) |
| @types/keyv | 3.1.4 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/keyv](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/keyv) |
| @types/ms | 2.1.0 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/ms](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/ms) |
| @types/node | 24.19.4 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node) |
| @types/react | 19.3.3 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react) |
| @types/react-dom | 19.3.0 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react-dom) |
| @types/responselike | 1.0.3 | MIT | [https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/responselike](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/responselike) |
| @vitejs/plugin-react | 5.2.0 | MIT | [https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-react#readme](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-react#readme) |
| @xmldom/xmldom | 0.8.15 | MIT | [https://github.com/xmldom/xmldom](https://github.com/xmldom/xmldom) |
| abbrev | 4.0.0 | ISC | [https://github.com/npm/abbrev-js#readme](https://github.com/npm/abbrev-js#readme) |
| agent-base | 7.1.4 | MIT | [https://github.com/TooTallNate/proxy-agents#readme](https://github.com/TooTallNate/proxy-agents#readme) |
| ajv | 8.20.0 | MIT | [https://ajv.js.org](https://ajv.js.org) |
| ansi-regex | 5.0.1 | MIT | [https://github.com/chalk/ansi-regex#readme](https://github.com/chalk/ansi-regex#readme) |
| ansi-styles | 4.3.0 | MIT | [https://github.com/chalk/ansi-styles#readme](https://github.com/chalk/ansi-styles#readme) |
| app-builder-lib | 26.18.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| argparse | 2.0.1 | Python-2.0 | [https://github.com/nodeca/argparse#readme](https://github.com/nodeca/argparse#readme) |
| asn1js | 3.1.0 | BSD-3-Clause | [https://github.com/PeculiarVentures/ASN1.js#readme](https://github.com/PeculiarVentures/ASN1.js#readme) |
| async | 3.2.6 | MIT | [https://caolan.github.io/async/](https://caolan.github.io/async/) |
| async-exit-hook | 2.0.1 | MIT | [https://github.com/tapppi/async-exit-hook#readme](https://github.com/tapppi/async-exit-hook#readme) |
| asynckit | 0.4.0 | MIT | [https://github.com/alexindigo/asynckit#readme](https://github.com/alexindigo/asynckit#readme) |
| at-least-node | 1.0.0 | ISC | [https://github.com/RyanZim/at-least-node#readme](https://github.com/RyanZim/at-least-node#readme) |
| aws4 | 1.13.2 | MIT | [https://github.com/mhart/aws4#readme](https://github.com/mhart/aws4#readme) |
| balanced-match | 1.0.2,4.0.4 | MIT | [https://github.com/juliangruber/balanced-match#readme](https://github.com/juliangruber/balanced-match#readme) |
| base64-js | 1.5.1 | MIT | [https://github.com/beatgammit/base64-js](https://github.com/beatgammit/base64-js) |
| baseline-browser-mapping | 2.11.42 | Apache-2.0 | [https://github.com/web-platform-dx/baseline-browser-mapping#readme](https://github.com/web-platform-dx/baseline-browser-mapping#readme) |
| bluebird | 3.7.2 | MIT | [https://github.com/petkaantonov/bluebird](https://github.com/petkaantonov/bluebird) |
| boolean | 3.2.0 | MIT | [https://github.com/thenativeweb/boolean#readme](https://github.com/thenativeweb/boolean#readme) |
| brace-expansion | 1.1.22,2.1.8,5.1.2 | MIT | [https://github.com/juliangruber/brace-expansion#readme](https://github.com/juliangruber/brace-expansion#readme) |
| browserslist | 4.29.6 | MIT | [https://github.com/browserslist/browserslist#readme](https://github.com/browserslist/browserslist#readme) |
| buffer-from | 1.1.2 | MIT | [https://github.com/LinusU/buffer-from#readme](https://github.com/LinusU/buffer-from#readme) |
| builder-util | 26.16.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| builder-util-runtime | 9.7.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| bytestreamjs | 2.0.1 | BSD-3-Clause | [https://github.com/PeculiarVentures/ByteStream.js#readme](https://github.com/PeculiarVentures/ByteStream.js#readme) |
| cacheable-lookup | 5.0.4 | MIT | [https://github.com/szmarczak/cacheable-lookup#readme](https://github.com/szmarczak/cacheable-lookup#readme) |
| cacheable-request | 7.0.4 | MIT | [https://github.com/lukechilds/cacheable-request#readme](https://github.com/lukechilds/cacheable-request#readme) |
| call-bind-apply-helpers | 1.0.2 | MIT | [https://github.com/ljharb/call-bind-apply-helpers#readme](https://github.com/ljharb/call-bind-apply-helpers#readme) |
| caniuse-lite | 1.0.30001829 | CC-BY-4.0 | [https://github.com/browserslist/caniuse-lite#readme](https://github.com/browserslist/caniuse-lite#readme) |
| chalk | 4.1.2 | MIT | [https://github.com/chalk/chalk#readme](https://github.com/chalk/chalk#readme) |
| chownr | 3.0.0 | BlueOak-1.0.0 | [https://github.com/isaacs/chownr#readme](https://github.com/isaacs/chownr#readme) |
| chromium-pickle-js | 0.2.0 | MIT | [https://github.com/electron/node-chromium-pickle-js#readme](https://github.com/electron/node-chromium-pickle-js#readme) |
| ci-info | 4.3.1,4.5.0 | MIT | [https://github.com/watson/ci-info](https://github.com/watson/ci-info) |
| cliui | 8.0.1 | ISC | [https://github.com/yargs/cliui#readme](https://github.com/yargs/cliui#readme) |
| clone-response | 1.0.3 | MIT | [https://github.com/sindresorhus/clone-response#readme](https://github.com/sindresorhus/clone-response#readme) |
| color-convert | 2.0.1 | MIT | [https://github.com/Qix-/color-convert#readme](https://github.com/Qix-/color-convert#readme) |
| color-name | 1.1.4 | MIT | [https://github.com/colorjs/color-name](https://github.com/colorjs/color-name) |
| combined-stream | 1.0.8 | MIT | [https://github.com/felixge/node-combined-stream](https://github.com/felixge/node-combined-stream) |
| commander | 5.1.0,9.5.0 | MIT | [https://github.com/tj/commander.js#readme](https://github.com/tj/commander.js#readme) |
| compare-version | 0.1.2 | MIT | [https://github.com/kevva/compare-version#readme](https://github.com/kevva/compare-version#readme) |
| concat-map | 0.0.1 | MIT | [https://github.com/substack/node-concat-map#readme](https://github.com/substack/node-concat-map#readme) |
| convert-source-map | 2.0.0 | MIT | [https://github.com/thlorenz/convert-source-map](https://github.com/thlorenz/convert-source-map) |
| core-util-is | 1.0.3 | MIT | [https://github.com/isaacs/core-util-is#readme](https://github.com/isaacs/core-util-is#readme) |
| cross-dirname | 0.1.0 | MIT | [https://github.com/JumpLink/cross-dirname#readme](https://github.com/JumpLink/cross-dirname#readme) |
| cross-spawn | 7.1.2 | MIT | [https://github.com/moxystudio/node-cross-spawn](https://github.com/moxystudio/node-cross-spawn) |
| csstype | 3.2.4 | MIT | [https://github.com/frenic/csstype#readme](https://github.com/frenic/csstype#readme) |
| debug | 4.4.3 | MIT | [https://github.com/debug-js/debug#readme](https://github.com/debug-js/debug#readme) |
| decompress-response | 6.0.0 | MIT | [https://github.com/sindresorhus/decompress-response#readme](https://github.com/sindresorhus/decompress-response#readme) |
| defer-to-connect | 2.0.1 | MIT | [https://github.com/szmarczak/defer-to-connect#readme](https://github.com/szmarczak/defer-to-connect#readme) |
| define-data-property | 1.1.4 | MIT | [https://github.com/ljharb/define-data-property#readme](https://github.com/ljharb/define-data-property#readme) |
| define-properties | 1.2.1 | MIT | [https://github.com/ljharb/define-properties#readme](https://github.com/ljharb/define-properties#readme) |
| delayed-stream | 1.0.0 | MIT | [https://github.com/felixge/node-delayed-stream](https://github.com/felixge/node-delayed-stream) |
| detect-libc | 2.1.2 | Apache-2.0 | [https://github.com/lovell/detect-libc#readme](https://github.com/lovell/detect-libc#readme) |
| detect-node | 2.1.0 | MIT | [https://github.com/iliakan/detect-node](https://github.com/iliakan/detect-node) |
| dir-compare | 4.2.0 | MIT | [https://github.com/gliviu/dir-compare#readme](https://github.com/gliviu/dir-compare#readme) |
| dmg-builder | 26.18.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| dotenv | 16.6.1 | BSD-2-Clause | [https://github.com/motdotla/dotenv#readme](https://github.com/motdotla/dotenv#readme) |
| dotenv-expand | 11.0.7 | BSD-2-Clause | [https://github.com/motdotla/dotenv-expand#readme](https://github.com/motdotla/dotenv-expand#readme) |
| dunder-proto | 1.0.1 | MIT | [https://github.com/es-shims/dunder-proto#readme](https://github.com/es-shims/dunder-proto#readme) |
| duplexer2 | 0.1.4 | BSD-3-Clause | [https://github.com/deoxxa/duplexer2#readme](https://github.com/deoxxa/duplexer2#readme) |
| ejs | 3.1.10 | Apache-2.0 | [https://github.com/mde/ejs](https://github.com/mde/ejs) |
| electron | 45.6.1 | MIT | [https://github.com/electron/electron#readme](https://github.com/electron/electron#readme) |
| electron-builder | 26.18.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| electron-builder-squirrel-windows | 26.18.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| electron-publish | 26.18.0 | MIT | [https://github.com/electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| electron-to-chromium | 1.5.501 | ISC | [https://github.com/Kilian/electron-to-chromium#readme](https://github.com/Kilian/electron-to-chromium#readme) |
| electron-winstaller | 5.4.0 | MIT | [https://github.com/electron/windows-installer#readme](https://github.com/electron/windows-installer#readme) |
| emoji-regex | 8.0.0 | MIT | [https://mths.be/emoji-regex](https://mths.be/emoji-regex) |
| end-of-stream | 1.4.5 | MIT | [https://github.com/mafintosh/end-of-stream](https://github.com/mafintosh/end-of-stream) |
| enhanced-resolve | 5.27.2 | MIT | [https://github.com/webpack/enhanced-resolve#readme](https://github.com/webpack/enhanced-resolve#readme) |
| env-paths | 2.2.1,3.0.0 | MIT | [https://github.com/sindresorhus/env-paths#readme](https://github.com/sindresorhus/env-paths#readme) |
| err-code | 2.0.3 | MIT | [https://github.com/IndigoUnited/js-err-code#readme](https://github.com/IndigoUnited/js-err-code#readme) |
| es-define-property | 1.0.1 | MIT | [https://github.com/ljharb/es-define-property#readme](https://github.com/ljharb/es-define-property#readme) |
| es-errors | 1.3.0 | MIT | [https://github.com/ljharb/es-errors#readme](https://github.com/ljharb/es-errors#readme) |
| es-object-atoms | 1.1.2 | MIT | [https://github.com/ljharb/es-object-atoms#readme](https://github.com/ljharb/es-object-atoms#readme) |
| es-set-tostringtag | 2.1.0 | MIT | [https://github.com/es-shims/es-set-tostringtag#readme](https://github.com/es-shims/es-set-tostringtag#readme) |
| es6-error | 4.1.1 | MIT | [https://github.com/bjyoungblood/es6-error](https://github.com/bjyoungblood/es6-error) |
| esbuild | 0.28.2 | MIT | [https://github.com/evanw/esbuild#readme](https://github.com/evanw/esbuild#readme) |
| escalade | 3.2.0 | MIT | [https://github.com/lukeed/escalade#readme](https://github.com/lukeed/escalade#readme) |
| escape-string-regexp | 4.0.0 | MIT | [https://github.com/sindresorhus/escape-string-regexp#readme](https://github.com/sindresorhus/escape-string-regexp#readme) |
| exponential-backoff | 3.1.3 | Apache-2.0 | [https://github.com/coveooss/exponential-backoff#readme](https://github.com/coveooss/exponential-backoff#readme) |
| fast-deep-equal | 3.1.3 | MIT | [https://github.com/epoberezkin/fast-deep-equal#readme](https://github.com/epoberezkin/fast-deep-equal#readme) |
| fast-uri | 3.1.9 | BSD-3-Clause | [https://github.com/fastify/fast-uri](https://github.com/fastify/fast-uri) |
| fdir | 6.5.0 | MIT | [https://github.com/thecodrr/fdir#readme](https://github.com/thecodrr/fdir#readme) |
| filelist | 1.0.6 | Apache-2.0 | [https://github.com/mde/filelist](https://github.com/mde/filelist) |
| form-data | 4.0.6 | MIT | [https://github.com/form-data/form-data#readme](https://github.com/form-data/form-data#readme) |
| fs-extra | 7.0.1,8.1.0,9.1.0,10.1.0,11.3.1,11.4.1 | MIT | [https://github.com/jprichardson/node-fs-extra](https://github.com/jprichardson/node-fs-extra) |
| fs.realpath | 1.0.0 | ISC | [https://github.com/isaacs/fs.realpath#readme](https://github.com/isaacs/fs.realpath#readme) |
| function-bind | 1.1.2 | MIT | [https://github.com/Raynos/function-bind](https://github.com/Raynos/function-bind) |
| gensync | 1.0.0-beta.2 | MIT | [https://github.com/loganfsmyth/gensync](https://github.com/loganfsmyth/gensync) |
| get-caller-file | 2.0.5 | ISC | [https://github.com/stefanpenner/get-caller-file#readme](https://github.com/stefanpenner/get-caller-file#readme) |
| get-intrinsic | 1.3.0 | MIT | [https://github.com/ljharb/get-intrinsic#readme](https://github.com/ljharb/get-intrinsic#readme) |
| get-proto | 1.0.1 | MIT | [https://github.com/ljharb/get-proto#readme](https://github.com/ljharb/get-proto#readme) |
| get-stream | 5.2.0 | MIT | [https://github.com/sindresorhus/get-stream#readme](https://github.com/sindresorhus/get-stream#readme) |
| glob | 7.2.3 | ISC | [https://github.com/isaacs/node-glob#readme](https://github.com/isaacs/node-glob#readme) |
| global-agent | 3.0.0 | BSD-3-Clause | [https://github.com/gajus/global-agent#readme](https://github.com/gajus/global-agent#readme) |
| globalthis | 1.0.4 | MIT | [https://github.com/ljharb/System.global#readme](https://github.com/ljharb/System.global#readme) |
| gopd | 1.2.0 | MIT | [https://github.com/ljharb/gopd#readme](https://github.com/ljharb/gopd#readme) |
| got | 11.8.6 | MIT | [https://github.com/sindresorhus/got#readme](https://github.com/sindresorhus/got#readme) |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | [https://github.com/isaacs/node-graceful-fs#readme](https://github.com/isaacs/node-graceful-fs#readme) |
| has-flag | 4.0.0 | MIT | [https://github.com/sindresorhus/has-flag#readme](https://github.com/sindresorhus/has-flag#readme) |
| has-property-descriptors | 1.0.2 | MIT | [https://github.com/inspect-js/has-property-descriptors#readme](https://github.com/inspect-js/has-property-descriptors#readme) |
| has-symbols | 1.1.0 | MIT | [https://github.com/ljharb/has-symbols#readme](https://github.com/ljharb/has-symbols#readme) |
| has-tostringtag | 1.0.2 | MIT | [https://github.com/inspect-js/has-tostringtag#readme](https://github.com/inspect-js/has-tostringtag#readme) |
| hasown | 2.0.4 | MIT | [https://github.com/inspect-js/hasOwn#readme](https://github.com/inspect-js/hasOwn#readme) |
| hosted-git-info | 4.1.0 | ISC | [https://github.com/npm/hosted-git-info](https://github.com/npm/hosted-git-info) |
| http-cache-semantics | 4.3.0 | BSD-2-Clause | [https://github.com/kornelski/http-cache-semantics#readme](https://github.com/kornelski/http-cache-semantics#readme) |
| http-proxy-agent | 7.0.2 | MIT | [https://github.com/TooTallNate/proxy-agents#readme](https://github.com/TooTallNate/proxy-agents#readme) |
| http2-wrapper | 1.0.3 | MIT | [https://github.com/szmarczak/http2-wrapper#readme](https://github.com/szmarczak/http2-wrapper#readme) |
| https-proxy-agent | 7.0.6 | MIT | [https://github.com/TooTallNate/proxy-agents#readme](https://github.com/TooTallNate/proxy-agents#readme) |
| inflight | 1.0.6 | ISC | [https://github.com/isaacs/inflight](https://github.com/isaacs/inflight) |
| inherits | 2.0.4 | ISC | [https://github.com/isaacs/inherits#readme](https://github.com/isaacs/inherits#readme) |
| is-fullwidth-code-point | 3.0.0 | MIT | [https://github.com/sindresorhus/is-fullwidth-code-point#readme](https://github.com/sindresorhus/is-fullwidth-code-point#readme) |
| isarray | 1.0.0 | MIT | [https://github.com/juliangruber/isarray](https://github.com/juliangruber/isarray) |
| isbinaryfile | 4.0.10,5.0.7 | MIT | [https://github.com/gjtorikian/isBinaryFile#readme](https://github.com/gjtorikian/isBinaryFile#readme) |
| isexe | 2.0.0 | ISC | [https://github.com/isaacs/isexe#readme](https://github.com/isaacs/isexe#readme) |
| isexe | 3.1.5,4.0.0 | BlueOak-1.0.0 | [https://github.com/isaacs/isexe#readme](https://github.com/isaacs/isexe#readme) |
| jake | 10.9.4 | Apache-2.0 | [https://github.com/jakejs/jake#readme](https://github.com/jakejs/jake#readme) |
| jiti | 2.7.0 | MIT | [https://github.com/unjs/jiti#readme](https://github.com/unjs/jiti#readme) |
| js-tokens | 4.0.0 | MIT | [https://github.com/lydell/js-tokens#readme](https://github.com/lydell/js-tokens#readme) |
| js-yaml | 4.3.2 | MIT | [https://github.com/nodeca/js-yaml#readme](https://github.com/nodeca/js-yaml#readme) |
| jsesc | 3.1.0 | MIT | [https://mths.be/jsesc](https://mths.be/jsesc) |
| json-buffer | 3.0.1 | MIT | [https://github.com/dominictarr/json-buffer](https://github.com/dominictarr/json-buffer) |
| json-schema-traverse | 1.0.0 | MIT | [https://github.com/epoberezkin/json-schema-traverse#readme](https://github.com/epoberezkin/json-schema-traverse#readme) |
| json-stringify-safe | 5.0.1 | ISC | [https://github.com/isaacs/json-stringify-safe](https://github.com/isaacs/json-stringify-safe) |
| json5 | 2.2.3 | MIT | [http://json5.org/](http://json5.org/) |
| jsonfile | 4.0.0,6.2.1 | MIT | [https://github.com/jprichardson/node-jsonfile#readme](https://github.com/jprichardson/node-jsonfile#readme) |
| keyv | 4.5.4 | MIT | [https://github.com/jaredwray/keyv](https://github.com/jaredwray/keyv) |
| lazy-val | 1.0.5 | MIT | [https://github.com/develar/lazy-val](https://github.com/develar/lazy-val) |
| lightningcss | 1.33.0 | MPL-2.0 | [https://github.com/parcel-bundler/lightningcss#readme](https://github.com/parcel-bundler/lightningcss#readme) |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | [https://github.com/parcel-bundler/lightningcss#readme](https://github.com/parcel-bundler/lightningcss#readme) |
| lodash | 4.18.1 | MIT | [https://lodash.com/](https://lodash.com/) |
| lowercase-keys | 2.0.0 | MIT | [https://github.com/sindresorhus/lowercase-keys#readme](https://github.com/sindresorhus/lowercase-keys#readme) |
| lru-cache | 5.1.1,6.0.0 | ISC | [https://github.com/isaacs/node-lru-cache#readme](https://github.com/isaacs/node-lru-cache#readme) |
| magic-string | 1.4.5 | MIT | [https://github.com/Rich-Harris/magic-string#readme](https://github.com/Rich-Harris/magic-string#readme) |
| matcher | 3.0.0 | MIT | [https://github.com/sindresorhus/matcher#readme](https://github.com/sindresorhus/matcher#readme) |
| math-intrinsics | 1.1.0 | MIT | [https://github.com/es-shims/math-intrinsics#readme](https://github.com/es-shims/math-intrinsics#readme) |
| mime | 2.6.0 | MIT | [https://github.com/broofa/mime#readme](https://github.com/broofa/mime#readme) |
| mime-db | 1.52.0 | MIT | [https://github.com/jshttp/mime-db#readme](https://github.com/jshttp/mime-db#readme) |
| mime-types | 2.1.35 | MIT | [https://github.com/jshttp/mime-types#readme](https://github.com/jshttp/mime-types#readme) |
| mimic-response | 1.0.1,3.1.0 | MIT | [https://github.com/sindresorhus/mimic-response#readme](https://github.com/sindresorhus/mimic-response#readme) |
| minimatch | 3.1.5,5.1.9,9.0.9 | ISC | [https://github.com/isaacs/minimatch#readme](https://github.com/isaacs/minimatch#readme) |
| minimatch | 10.2.6 | BlueOak-1.0.0 | [https://github.com/isaacs/minimatch#readme](https://github.com/isaacs/minimatch#readme) |
| minimist | 1.2.8 | MIT | [https://github.com/minimistjs/minimist](https://github.com/minimistjs/minimist) |
| minipass | 7.1.3 | BlueOak-1.0.0 | [https://github.com/isaacs/minipass#readme](https://github.com/isaacs/minipass#readme) |
| minizlib | 3.1.0 | MIT | [https://github.com/isaacs/minizlib#readme](https://github.com/isaacs/minizlib#readme) |
| mkdirp | 0.5.6 | MIT | [https://github.com/substack/node-mkdirp#readme](https://github.com/substack/node-mkdirp#readme) |
| ms | 2.1.3 | MIT | [https://github.com/vercel/ms#readme](https://github.com/vercel/ms#readme) |
| nanoid | 3.3.20 | MIT | [https://github.com/ai/nanoid#readme](https://github.com/ai/nanoid#readme) |
| node-abi | 4.43.0 | MIT | [https://github.com/electron/node-abi#readme](https://github.com/electron/node-abi#readme) |
| node-api-version | 0.2.1 | MIT | [https://github.com/timfish/node-api-version#readme](https://github.com/timfish/node-api-version#readme) |
| node-gyp | 12.4.0 | MIT | [https://github.com/nodejs/node-gyp#readme](https://github.com/nodejs/node-gyp#readme) |
| node-int64 | 0.4.0 | MIT | [https://github.com/broofa/node-int64#readme](https://github.com/broofa/node-int64#readme) |
| node-releases | 2.0.67 | MIT | [https://github.com/chicoxyzzy/node-releases#readme](https://github.com/chicoxyzzy/node-releases#readme) |
| nopt | 9.0.0 | ISC | [https://github.com/npm/nopt#readme](https://github.com/npm/nopt#readme) |
| normalize-url | 6.1.0 | MIT | [https://github.com/sindresorhus/normalize-url#readme](https://github.com/sindresorhus/normalize-url#readme) |
| object-keys | 1.1.1 | MIT | [https://github.com/ljharb/object-keys#readme](https://github.com/ljharb/object-keys#readme) |
| once | 1.4.0 | ISC | [https://github.com/isaacs/once#readme](https://github.com/isaacs/once#readme) |
| p-cancelable | 2.1.1 | MIT | [https://github.com/sindresorhus/p-cancelable#readme](https://github.com/sindresorhus/p-cancelable#readme) |
| p-limit | 3.1.0 | MIT | [https://github.com/sindresorhus/p-limit#readme](https://github.com/sindresorhus/p-limit#readme) |
| path-is-absolute | 1.0.1 | MIT | [https://github.com/sindresorhus/path-is-absolute#readme](https://github.com/sindresorhus/path-is-absolute#readme) |
| path-key | 3.1.1 | MIT | [https://github.com/sindresorhus/path-key#readme](https://github.com/sindresorhus/path-key#readme) |
| pe-library | 0.4.1 | MIT | [https://github.com/jet2jet/pe-library-js](https://github.com/jet2jet/pe-library-js) |
| picocolors | 1.1.1 | ISC | [https://github.com/alexeyraspopov/picocolors#readme](https://github.com/alexeyraspopov/picocolors#readme) |
| picomatch | 4.0.7 | MIT | [https://github.com/micromatch/picomatch](https://github.com/micromatch/picomatch) |
| pkijs | 3.4.3 | BSD-3-Clause | [https://github.com/PeculiarVentures/PKI.js#readme](https://github.com/PeculiarVentures/PKI.js#readme) |
| playwright | 1.65.2 | Apache-2.0 | [https://playwright.dev](https://playwright.dev) |
| playwright-core | 1.65.2 | Apache-2.0 | [https://playwright.dev](https://playwright.dev) |
| plist | 3.1.0 | MIT | [https://github.com/TooTallNate/node-plist#readme](https://github.com/TooTallNate/node-plist#readme) |
| postcss | 8.5.34 | MIT | [https://postcss.org/](https://postcss.org/) |
| postject | 1.0.0-alpha.6 | MIT | [https://github.com/nodejs/postject#readme](https://github.com/nodejs/postject#readme) |
| proc-log | 6.1.0 | ISC | [https://github.com/npm/proc-log#readme](https://github.com/npm/proc-log#readme) |
| process-nextick-args | 2.0.1 | MIT | [https://github.com/calvinmetcalf/process-nextick-args](https://github.com/calvinmetcalf/process-nextick-args) |
| progress | 2.0.3 | MIT | [https://github.com/visionmedia/node-progress#readme](https://github.com/visionmedia/node-progress#readme) |
| promise-retry | 2.0.1 | MIT | [https://github.com/IndigoUnited/node-promise-retry#readme](https://github.com/IndigoUnited/node-promise-retry#readme) |
| proper-lockfile | 4.1.2 | MIT | [https://github.com/moxystudio/node-proper-lockfile](https://github.com/moxystudio/node-proper-lockfile) |
| pump | 3.0.4 | MIT | [https://github.com/mafintosh/pump#readme](https://github.com/mafintosh/pump#readme) |
| pvtsutils | 1.3.6 | MIT | [https://github.com/PeculiarVentures/pvtsutils#readme](https://github.com/PeculiarVentures/pvtsutils#readme) |
| pvutils | 1.2.0 | MIT | [https://github.com/PeculiarVentures/pvutils#readme](https://github.com/PeculiarVentures/pvutils#readme) |
| quick-lru | 5.1.1 | MIT | [https://github.com/sindresorhus/quick-lru#readme](https://github.com/sindresorhus/quick-lru#readme) |
| react-refresh | 0.18.0 | MIT | [https://react.dev/](https://react.dev/) |
| read-binary-file-arch | 1.0.6 | MIT | [https://github.com/samuelmaddock/read-binary-file-arch#readme](https://github.com/samuelmaddock/read-binary-file-arch#readme) |
| readable-stream | 2.3.8 | MIT | [https://github.com/nodejs/readable-stream#readme](https://github.com/nodejs/readable-stream#readme) |
| require-directory | 2.1.1 | MIT | [https://github.com/troygoode/node-require-directory/](https://github.com/troygoode/node-require-directory/) |
| require-from-string | 2.0.2 | MIT | [https://github.com/floatdrop/require-from-string#readme](https://github.com/floatdrop/require-from-string#readme) |
| resedit | 1.7.2 | MIT | [https://github.com/jet2jet/resedit-js](https://github.com/jet2jet/resedit-js) |
| resolve-alpn | 1.2.1 | MIT | [https://github.com/szmarczak/resolve-alpn#readme](https://github.com/szmarczak/resolve-alpn#readme) |
| responselike | 2.0.1 | MIT | [https://github.com/sindresorhus/responselike#readme](https://github.com/sindresorhus/responselike#readme) |
| retry | 0.12.0 | MIT | [https://github.com/tim-kos/node-retry](https://github.com/tim-kos/node-retry) |
| rimraf | 2.6.3 | ISC | [https://github.com/isaacs/rimraf#readme](https://github.com/isaacs/rimraf#readme) |
| roarr | 2.15.4 | BSD-3-Clause | [https://github.com/gajus/roarr#readme](https://github.com/gajus/roarr#readme) |
| rollup | 4.69.3 | MIT | [https://rollupjs.org/](https://rollupjs.org/) |
| safe-buffer | 5.1.2 | MIT | [https://github.com/feross/safe-buffer](https://github.com/feross/safe-buffer) |
| sanitize-filename | 1.6.5 | WTFPL OR ISC | [https://github.com/parshap/node-sanitize-filename#readme](https://github.com/parshap/node-sanitize-filename#readme) |
| sax | 1.6.1 | BlueOak-1.0.0 | [https://github.com/isaacs/sax-js#readme](https://github.com/isaacs/sax-js#readme) |
| semver | 5.7.3,6.3.2,7.7.4,7.8.6 | ISC | [https://github.com/npm/node-semver#readme](https://github.com/npm/node-semver#readme) |
| semver-compare | 1.0.0 | MIT | [https://github.com/substack/semver-compare](https://github.com/substack/semver-compare) |
| serialize-error | 7.0.1 | MIT | [https://github.com/sindresorhus/serialize-error#readme](https://github.com/sindresorhus/serialize-error#readme) |
| shebang-command | 2.0.0 | MIT | [https://github.com/kevva/shebang-command#readme](https://github.com/kevva/shebang-command#readme) |
| shebang-regex | 3.0.0 | MIT | [https://github.com/sindresorhus/shebang-regex#readme](https://github.com/sindresorhus/shebang-regex#readme) |
| signal-exit | 3.0.7 | ISC | [https://github.com/tapjs/signal-exit](https://github.com/tapjs/signal-exit) |
| simple-update-notifier | 2.0.0 | MIT | [https://github.com/alexbrazier/simple-update-notifier.git](https://github.com/alexbrazier/simple-update-notifier.git) |
| source-map | 0.6.1 | BSD-3-Clause | [https://github.com/mozilla/source-map](https://github.com/mozilla/source-map) |
| source-map-js | 1.3.0 | BSD-3-Clause | [https://github.com/7rulnik/source-map-js](https://github.com/7rulnik/source-map-js) |
| source-map-support | 0.5.21 | MIT | [https://github.com/evanw/node-source-map-support#readme](https://github.com/evanw/node-source-map-support#readme) |
| sprintf-js | 1.1.3 | BSD-3-Clause | [https://github.com/alexei/sprintf.js#readme](https://github.com/alexei/sprintf.js#readme) |
| stat-mode | 1.0.0 | MIT | [https://github.com/TooTallNate/stat-mode](https://github.com/TooTallNate/stat-mode) |
| string-width | 4.2.3 | MIT | [https://github.com/sindresorhus/string-width#readme](https://github.com/sindresorhus/string-width#readme) |
| string_decoder | 1.1.1 | MIT | [https://github.com/nodejs/string_decoder](https://github.com/nodejs/string_decoder) |
| strip-ansi | 6.0.1 | MIT | [https://github.com/chalk/strip-ansi#readme](https://github.com/chalk/strip-ansi#readme) |
| sumchecker | 3.0.1 | Apache-2.0 | [https://github.com/malept/sumchecker#readme](https://github.com/malept/sumchecker#readme) |
| supports-color | 7.2.0 | MIT | [https://github.com/chalk/supports-color#readme](https://github.com/chalk/supports-color#readme) |
| tailwindcss | 4.3.5 | MIT | [https://tailwindcss.com](https://tailwindcss.com) |
| tapable | 2.3.4 | MIT | [https://github.com/webpack/tapable](https://github.com/webpack/tapable) |
| tar | 7.5.24 | BlueOak-1.0.0 | [https://github.com/isaacs/node-tar#readme](https://github.com/isaacs/node-tar#readme) |
| temp | 0.9.4 | MIT | [https://github.com/bruce/node-temp#readme](https://github.com/bruce/node-temp#readme) |
| temp-file | 3.4.0 | MIT | [https://github.com/develar/temp-file](https://github.com/develar/temp-file) |
| tiny-async-pool | 1.3.0 | MIT | [https://github.com/rxaviers/async-pool#readme](https://github.com/rxaviers/async-pool#readme) |
| tinyglobby | 0.2.17 | MIT | [https://superchupu.dev/tinyglobby](https://superchupu.dev/tinyglobby) |
| tmp | 0.2.7 | MIT | [http://github.com/raszi/node-tmp](http://github.com/raszi/node-tmp) |
| tmp-promise | 3.0.3 | MIT | [https://github.com/benjamingr/tmp-promise#readme](https://github.com/benjamingr/tmp-promise#readme) |
| truncate-utf8-bytes | 1.0.2 | WTFPL | [https://github.com/parshap/truncate-utf8-bytes#readme](https://github.com/parshap/truncate-utf8-bytes#readme) |
| tslib | 2.9.1 | 0BSD | [https://www.typescriptlang.org/](https://www.typescriptlang.org/) |
| type-fest | 0.13.1 | (MIT OR CC0-1.0) | [https://github.com/sindresorhus/type-fest#readme](https://github.com/sindresorhus/type-fest#readme) |
| typescript | 5.9.3 | Apache-2.0 | [https://www.typescriptlang.org/](https://www.typescriptlang.org/) |
| undici | 6.29.2,7.30.3 | MIT | [https://undici.nodejs.org](https://undici.nodejs.org) |
| undici-types | 7.24.6 | MIT | [https://undici.nodejs.org](https://undici.nodejs.org) |
| universalify | 0.1.2,2.0.1 | MIT | [https://github.com/RyanZim/universalify#readme](https://github.com/RyanZim/universalify#readme) |
| unzipper | 0.12.5 | MIT | [https://github.com/ZJONSSON/node-unzipper#readme](https://github.com/ZJONSSON/node-unzipper#readme) |
| update-browserslist-db | 1.4.0 | MIT | [https://github.com/browserslist/update-db#readme](https://github.com/browserslist/update-db#readme) |
| utf8-byte-length | 1.0.5 | (WTFPL OR MIT) | [https://github.com/parshap/utf8-byte-length#readme](https://github.com/parshap/utf8-byte-length#readme) |
| util-deprecate | 1.0.2 | MIT | [https://github.com/TooTallNate/util-deprecate](https://github.com/TooTallNate/util-deprecate) |
| vite | 7.3.8 | MIT | [https://vite.dev](https://vite.dev) |
| webcrypto-core | 1.9.2 | MIT | [https://github.com/PeculiarVentures/webcrypto-core#readme](https://github.com/PeculiarVentures/webcrypto-core#readme) |
| which | 2.0.2,5.0.0,6.0.1 | ISC | [https://github.com/npm/node-which#readme](https://github.com/npm/node-which#readme) |
| wrap-ansi | 7.0.0 | MIT | [https://github.com/chalk/wrap-ansi#readme](https://github.com/chalk/wrap-ansi#readme) |
| wrappy | 1.0.2 | ISC | [https://github.com/npm/wrappy](https://github.com/npm/wrappy) |
| xmlbuilder | 15.1.1 | MIT | [http://github.com/oozcitak/xmlbuilder-js](http://github.com/oozcitak/xmlbuilder-js) |
| y18n | 5.0.8 | ISC | [https://github.com/yargs/y18n](https://github.com/yargs/y18n) |
| yallist | 3.1.1,4.0.0 | ISC | [https://github.com/isaacs/yallist#readme](https://github.com/isaacs/yallist#readme) |
| yallist | 5.0.0 | BlueOak-1.0.0 | [https://github.com/isaacs/yallist#readme](https://github.com/isaacs/yallist#readme) |
| yargs | 17.7.3 | MIT | [https://yargs.js.org/](https://yargs.js.org/) |
| yargs-parser | 21.1.1 | ISC | [https://github.com/yargs/yargs-parser#readme](https://github.com/yargs/yargs-parser#readme) |
| yocto-queue | 0.1.0 | MIT | [https://github.com/sindresorhus/yocto-queue#readme](https://github.com/sindresorhus/yocto-queue#readme) |

## 4. 汇总

| 范围 | 包数量 | 许可证分布 |
| --- | ---: | --- |
| Python 运行时 | 14 | BSD-3-Clause: 3, MIT: 18, PSF-2.0: 2 |
| Node 运行时 | 11 | 0BSD: 1, Apache-2.0: 1, BSD-3-Clause: 3, MIT: 18 |
| Python 开发工具 | 15 | — |
| Node 开发依赖 | 313 | — |

所有**运行时**依赖均为宽松许可证（MIT / Apache-2.0 / BSD / 0BSD / ISC / PSF），
没有 GPL/AGPL/LGPL 或 source-available 许可。构建工具 PyInstaller 为 GPLv2 +
Bootloader Exception：引导代码随 sidecar 分发，但该例外允许分发打包产物。
若后续新增依赖，必须重新生成本文件并在 `THIRD_PARTY_NOTICES.md` 中保留其许可证全文（如要求）。
