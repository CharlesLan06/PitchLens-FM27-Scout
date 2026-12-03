# 第三方许可证与署名（Third-Party Notices）

PitchLens 自身采用 MIT License，全文见仓库根目录的 [LICENSE](LICENSE)。

本文件记录 PitchLens 使用、依赖或分发的第三方软件及其许可证。发布任何安装包、便携目录或源码归档前，必须确认本文件与打包内容一致。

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

## 2. 其他依赖

M0 仓库尚未包含实际依赖清单。M1–M6 引入 Electron、React、Vite、Tailwind CSS、TanStack Table、Apache ECharts、SQLAlchemy、Alembic、PyInstaller 及其他 Python/Node 依赖时，必须：

1. 记录包名、版本、许可证和用途；
2. 保留所有要求随分发物提供的许可证与 NOTICE 全文；
3. 对 copyleft、源码可用（source-available）或非商业许可证进行单独评审；
4. 在发布检查中确认 `THIRD_PARTY_NOTICES.md` 与实际依赖一致；
5. 不把官方 Football Manager 素材当作“第三方依赖”引入。

---

## 3. 商标与素材声明

PitchLens 是非官方项目，与 Sports Interactive 及 SEGA 无关联、未获授权、未获赞助或背书。

- 不使用 Football Manager 官方 Logo、官方 UI 素材、官方数据库、官方字体或官方图标。
- Football Manager、Sports Interactive、SEGA 及相关名称与标识是其各自权利人的商标或注册商标。
- 本项目仅在说明兼容性时以文字方式提及这些名称。
- 本项目 MIT 许可证仅适用于 PitchLens 自身代码与文档，不授予任何 Football Manager 相关素材、商标或数据库的权利。
