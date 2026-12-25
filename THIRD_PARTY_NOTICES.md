# 第三方开源声明与许可（Third-Party Notices）

`Arolia` 本身采用 [Apache-2.0 License](./LICENSE) 开源。构建与分发时使用到的主要直接开源组件如下，下表是许可概览；MIT 与 ISC 的完整许可文本见文末附录，Apache-2.0 全文见 [LICENSE](./LICENSE)。

## 前端主要依赖（`package.json`）

| 组件 | 许可证 | 上游项目 |
| --- | --- | --- |
| React / React DOM | MIT | https://github.com/facebook/react |
| Milkdown（`@milkdown/*`） | MIT | https://github.com/Milkdown/milkdown |
| ProseMirror（经 Milkdown 引入） | MIT | https://github.com/ProseMirror |
| CodeMirror 6（`@codemirror/*`、`@lezer/highlight`） | MIT | https://github.com/codemirror/dev |
| DOMPurify | Apache-2.0 OR MPL-2.0 | https://github.com/cure53/DOMPurify |
| Lucide React | ISC | https://github.com/lucide-icons/lucide |
| Tauri JavaScript API（`@tauri-apps/api`） | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri |

## Rust 后端主要依赖（`src-tauri/Cargo.toml`）

| 组件 | 许可证 | 上游项目 |
| --- | --- | --- |
| Tauri（`tauri`、`tauri-build`、`tauri-plugin-dialog`、`tauri-plugin-single-instance`） | Apache-2.0 OR MIT | https://github.com/tauri-apps/tauri |
| Serde / Serde JSON | Apache-2.0 OR MIT | https://github.com/serde-rs/serde |
| rfd | MIT | https://github.com/PolyMeilex/rfd |

## 说明

- macOS / Linux 的 WebKit 与 Windows 的 WebView2 由操作系统提供，不随本应用分发。
- Arolia 的界面源码与打包产物中不额外包含未列明的专有字体或闭源二进制组件。
- 若后续新增或替换直接依赖，请在发版前同步更新本文件；`LICENSE` 与 `THIRD_PARTY_NOTICES.md` 已通过 `src-tauri/tauri.conf.json` 的 `bundle.resources` 及各平台打包脚本随应用包与安装包一并分发。

## 附录：完整许可文本

### MIT License

Copyright (c) 各上游项目作者（各组件版权声明见对应上游仓库与分发包）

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

### ISC License

Copyright (c) 各上游项目作者（各组件版权声明见对应上游仓库与分发包）

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
