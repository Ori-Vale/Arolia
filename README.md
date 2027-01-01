<p align="center">
  <img src="assets/icons/App_Icon.png" width="100" alt="Arolia">
</p>

<h1 align="center">Arolia</h1>

<p align="center">
  <a href="https://github.com/Ori-Vale/Arolia/releases"><img src="https://img.shields.io/github/v/release/Ori-Vale/Arolia?display_name=release&style=flat-square&color=0066cc" alt="最新版本"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-838da8?style=flat-square" alt="许可证 Apache-2.0"></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-5c9e82?style=flat-square" alt="支持 macOS、Windows 和 Linux">
  <a href="https://tauri.app"><img src="https://img.shields.io/badge/built%20with-Tauri%202-24C8DB?style=flat-square" alt="使用 Tauri 2 构建"></a>
  <a href="https://www.rust-lang.org"><img src="https://img.shields.io/badge/built%20with-Rust-CE422B?style=flat-square" alt="使用 Rust 构建"></a>
</p>

<p align="center">
  简体中文 · <a href="./README.en.md">English</a>
</p>

Arolia 是一款轻量、低噪的本地 Markdown 阅读与编辑器，将安静的排版阅读、源码编辑与细腻克制的交互体验融为一体，支持 **macOS**、**Windows** 和 **Linux** 桌面端。

![Arolia 浅色排版视图](assets/screenshots/Screenshots_01.png)

***

## 项目缘起

**Markdown 不应该需要一套开发环境，才能获得舒适的阅读与编辑体验。**

现如今无论是项目文档、日常笔记，还是与 AI 协作时的文本，Markdown 本身都轻巧通用，早已不止出现在写代码的场景里。可日常要处理它时，常见的选择往往都不够顺手：

- **IDE 与插件：** 为写代码而设计，只为看改一份普通文档显得太重，编辑与预览也常有些割裂。
- **知识库与笔记软件：** 适合长期整理资料，但通常需要先建库或导入目录；只是随手打开一个文件，反而多了不少负担。
- **其他独立编辑器：** 有的偏重编辑或预览其中一端，有的需要付费或只支持单一平台。

于是 Arolia 诞生了，它想做的正是把这件事收回到一种最纯粹的状态：像系统自带的文本应用一样轻量低噪，且开源免费、支持多平台。直接打开本地文件，不建私有库，也不设多余的侧边栏；在排版与源码视图之间随时切换，安心读完、改完、保存。

*Read and write, naturally.*

***

## 它能做什么

- **单行顶部栏与标签栏：** 三个平台均采用贴合系统的单行顶部栏，只保留一行标签栏与视图切换开关、大纲按钮、设置按钮。支持多标签打开、新建、关闭、横向拖拽排序与未保存文档蓝点提示；标签较多时自动收窄，并支持滚轮横向滑动。
- **双视图阅读与编辑：**
  - **排版视图：** 所见即所得阅读与直接编辑，支持表格、任务列表、引用、代码块（支持自动换行、一键拷贝）、相对路径图片与无损 YAML Frontmatter 编辑；链接默认按住 `⌘` / `Ctrl` 点击打开，也可在设置中改为直接点击。
  - **源码视图：** 等宽源码编辑、语法高亮与可选行号。
  - 切换视图时保留原有状态，只要未在另一视图改动内容，切回后不会丢失撤销记录与滚动位置。
- **查找与替换：** 支持跨视图悬浮查找替换条（区分大小写、单处 / 全部替换、选中文本自动带入）。
- **大纲：** 大纲按需展开并同步让位正文，阅读时自动高亮当前章节。
- **本地读写与自动保存：**
  - 支持 `.md` / `.markdown` / `.mdown` / `.mkd` / `.mkdn` 后缀的文件（双击、打开方式或拖入窗口，均在当前窗口打开）。
  - 支持启动时恢复上次打开的标签页、阅读进度记忆与自动保存（停止编辑或切出当前标签页时）。
- **原文件变动处理：**
  - 当文件被其他应用程序改动时，若未在 Arolia 中修改则会自动刷新最新内容；若 Arolia 中存在未保存的更改，则会给出提醒并支持逐行对比差异。
  - 若原文件被删除或移动，则仍会在 Arolia 中保留当前内容并提示重新保存。

***

## 外观与动效

Arolia 的界面低噪克制、留白宽裕，从圆角、色彩到控件层级保持统一的视觉语言；在三个平台上延续一致的整体质感，同时贴合各自的系统习惯。

- **外观与排版：** 支持浅色、深色与跟随系统外观，提供简体中文 / English 双语界面；正文字体、字号、行高、字间距与栏宽均可实时调节。
- **三档动态效果：** 提供「减弱 / 标准 / 灵动」三档动效（默认跟随系统），以全局统一的节拍覆盖标签开合、弹窗进出、查找条与大纲收展等交互。喜欢干脆利落可以选择「减弱」或「标准」，喜欢柔和弹性可以选择「灵动」。
- **细微处的克制反馈：** 浅深色切换、提醒横幅与设置子项收展、标签栏溢出边缘渐隐，以及各平台原生的菜单、滚动条与术语习惯，都尽量做到自然顺手、不打断阅读。
- **按需显示的底部栏：** 底部栏里的文件路径、复制路径、在文件管理器中显示与字数统计（悬停可查看中英明细）均可逐项开关，全部关闭后底部栏会自动收起。

![Arolia 深色源码视图](assets/screenshots/Screenshots_02.png)

***

## 下载与安装

到 [发布页](https://github.com/Ori-Vale/Arolia/releases) 下载对应平台的安装包：

- **macOS：** `.dmg` 安装镜像（Apple Silicon / Intel / Universal）
- **Windows：** NSIS 安装程序（x64 / ARM64）
- **Linux：** `.deb` / `.AppImage` / `.rpm`（x64 / ARM64）

运行环境：macOS 10.15+；Windows 10+（WebView2 由系统提供）；Linux 需要 WebKitGTK 4.1 与 GTK 3。

***

## 使用方法

常用快捷键：

| 操作          | macOS        | Windows / Linux           |
| ----------- | ------------ | ------------------------- |
| 新建文档        | `⌘N`         | `Ctrl+N`                  |
| 打开文件        | `⌘O`         | `Ctrl+O`                  |
| 保存 / 另存为    | `⌘S` / `⇧⌘S` | `Ctrl+S` / `Ctrl+Shift+S` |
| 关闭标签页       | `⌘W`         | `Ctrl+W`                  |
| 查找 / 查找与替换  | `⌘F` / `⌥⌘F` | `Ctrl+F` / `Ctrl+H`       |
| 查找下一个 / 上一个 | `⌘G` / `⇧⌘G` | `Ctrl+G` / `Ctrl+Shift+G` |
| 切换排版 / 源码   | `⌘/`         | `Ctrl+/`                  |
| 显示或隐藏大纲     | `⌘\`         | `Ctrl+\`                  |
| 打开设置        | `⌘,`         | `Ctrl+,`                  |

- 首次打开会展示欢迎页，可直接试写，只有主动保存时才会询问保存位置。
- 按 `Esc` 会逐层关闭当前弹窗或查找条；大纲与顶部文件变动提醒横幅不会被 `Esc` 误关。
- macOS 默认关闭最后一个标签或窗口后隐藏至程序坞待命，可在「设置 → 通用」中开启「没有标签页打开时退出」。

***

## 从源码构建

开发环境需要 **Node.js 20+** 与 **Rust 工具链**；macOS 打包 `.dmg` 另需 `create-dmg`，Windows 需 MSVC 构建工具，Linux 需 WebKitGTK 4.1 与 GTK 3 开发库。

```bash
# 安装依赖并启动开发窗口
npm install
npm run tauri dev

# 前端构建与 Rust 检查
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

各平台打包脚本默认按本机架构构建（可用 `--help` 查看全部参数）：

```bash
./scripts/Package_macOS.sh          # 输出至 src-tauri/target/bundle/macOS/
.\scripts\Package_Windows.ps1       # 输出至 src-tauri/target/bundle/Windows/
./scripts/Package_Linux.sh          # 输出至 src-tauri/target/bundle/Linux/
```

交互式清理构建缓存、打包成品和依赖（加 `--dry-run` 仅预览）：

```bash
./scripts/Cleanup_Workspace.sh      # macOS / Linux
.\scripts\Cleanup_Workspace.ps1     # Windows
```

主要目录：

- `src/` — 界面与编辑器（排版 / 源码视图、标签栏、弹窗、样式与动效）
- `src-tauri/` — Rust 桌面核心（原生窗口、系统菜单、本地文件读写与配置）
- `scripts/` — 三平台打包与工作区清理脚本
- `assets/` — 图标原稿与展示截图

***

## 技术栈与开源许可

基于 Tauri 2、Rust、React 19、TypeScript、Milkdown 与 CodeMirror 6 构建。

本项目采用 [Apache-2.0 License](./LICENSE) 开源；主要直接依赖与许可说明见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
