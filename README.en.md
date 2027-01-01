<p align="center">
  <img src="assets/icons/App_Icon.png" width="100" alt="Arolia">
</p>

<h1 align="center">Arolia</h1>

<p align="center">
  <a href="https://github.com/Ori-Vale/Arolia/releases"><img src="https://img.shields.io/github/v/release/Ori-Vale/Arolia?display_name=release&style=flat-square&color=0066cc" alt="Latest release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-838da8?style=flat-square" alt="License Apache-2.0"></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-5c9e82?style=flat-square" alt="macOS, Windows, and Linux">
  <a href="https://tauri.app"><img src="https://img.shields.io/badge/built%20with-Tauri%202-24C8DB?style=flat-square" alt="Built with Tauri 2"></a>
  <a href="https://www.rust-lang.org"><img src="https://img.shields.io/badge/built%20with-Rust-CE422B?style=flat-square" alt="Built with Rust"></a>
</p>

<p align="center">
  <a href="./README.md">简体中文</a> · English
</p>

Arolia is a lightweight, low-noise local Markdown reader and editor that brings together calm formatted reading, source editing, and refined interaction details on **macOS**, **Windows**, and **Linux**.

![Arolia Light Typeset View](assets/screenshots/Screenshots_01.png)

***

## Why Arolia

**Reading and editing Markdown shouldn't require a full development environment.**

Today, whether it's project docs, everyday notes, or text written alongside AI, Markdown is lightweight and versatile—used far beyond coding alone. Yet the usual tools rarely feel quite right for simply opening a file:

- **IDEs and plugins:** Built for writing code, they feel too heavy for a plain document, and editing and previewing rarely feel cohesive.
- **Knowledge-base apps:** Great for organizing long-term archives, yet they usually ask for a vault or workspace setup just to read a single file.
- **Other standalone editors:** Some lean heavily toward either editing or previewing, while others are paid or limited to a single platform.

So Arolia was created to bring Markdown back to its purest essentials: as light and quiet as a built-in system text app, free, open-source, and cross-platform. Open any local file directly—no vault, no distracting sidebar—switch smoothly between Typeset and Source, and simply read, edit, and save.

*Read and write, naturally.*

***

## Features

- **Single-Row Top Bar & Tabs:** All three platforms share a single-row native-feeling top bar containing only tabs, the view switcher, outline toggle, and settings button. Open, create, close, and reorder tabs by dragging; unsaved documents show a subtle dot, and overflowing tabs narrow gently with horizontal wheel scrolling.
- **Dual-View Reading & Editing:**
  - **Typeset (formatted view):** Read and edit directly in place with support for tables, task lists, blockquotes, code blocks (word wrap and one-click copy), relative-path images, and lossless YAML Frontmatter editing. Links open with `⌘` / `Ctrl` + click by default, or switch to single click in Settings.
  - **Source view:** Monospace Markdown editing with syntax highlighting and optional line numbers.
  - View state is preserved across switches—as long as the other view has not been edited, switching back keeps both your undo history and scroll position.
- **Find & Replace:** A floating find-and-replace bar shared across views with match case, replace current / replace all, and automatic selection prefill.
- **Outline:** Expand on demand while shifting the content cleanly out of the way, highlighting the active section as you read.
- **Local Files & Auto-Save:**
  - Supports `.md`, `.markdown`, `.mdown`, `.mkd`, and `.mkdn` files (double-clicking, Open With, or dragging into the window all open in the current window).
  - Restores previously open tabs on launch, remembers reading positions, and offers optional auto-save after idle or when switching away from the active tab.
- **File Change Handling:**
  - When a file is modified by another app, clean tabs refresh automatically; tabs with unsaved changes show a subtle notice with a line-by-line diff view.
  - If the original file is deleted or moved, Arolia keeps your current content and prompts you to save it again.

***

## Appearance & Motion

Arolia is designed to stay quiet and uncluttered, with generous breathing room and a consistent visual language across corners, colors, and controls—carrying the same overall feel across macOS, Windows, and Linux while respecting each platform's native conventions.

- **Appearance & Typography:** Light, dark, and follow-system themes; English and Simplified Chinese UI; live adjustments for body font, size, line height, letter spacing, and reading width.
- **Three-Tier Motion:** Choose between **Reduced**, **Standard**, and **Lively** (following the system setting by default) with unified timing across tab transitions, dialogs, find bar, and outline—crisp when you want speed, softly elastic when you want warmth.
- **Quiet, Thoughtful Feedback:** Theme transitions, alert banners, expanding setting groups, horizontal tab fade hints, and platform-native menus, scrollbars, and terminology all aim to feel natural without interrupting reading.
- **Optional Bottom Bar:** File path, copy path, reveal in file manager, and word count (hover for a Chinese/English breakdown) can each be toggled independently; turning them all off hides the bottom bar automatically.

![Arolia Dark Source View](assets/screenshots/Screenshots_02.png)

***

## Download & Install

Download installers for your platform from the [Releases page](https://github.com/Ori-Vale/Arolia/releases):

- **macOS:** `.dmg` disk image (Apple Silicon / Intel / Universal)
- **Windows:** NSIS installer (x64 / ARM64)
- **Linux:** `.deb` / `.AppImage` / `.rpm` (x64 / ARM64)

System requirements: macOS 10.15+; Windows 10+ (WebView2 provided by the OS); Linux with WebKitGTK 4.1 and GTK 3.

***

## Usage

Common shortcuts:

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| New document | `⌘N` | `Ctrl+N` |
| Open file | `⌘O` | `Ctrl+O` |
| Save / Save As | `⌘S` / `⇧⌘S` | `Ctrl+S` / `Ctrl+Shift+S` |
| Close tab | `⌘W` | `Ctrl+W` |
| Find / Find and Replace | `⌘F` / `⌥⌘F` | `Ctrl+F` / `Ctrl+H` |
| Find Next / Previous | `⌘G` / `⇧⌘G` | `Ctrl+G` / `Ctrl+Shift+G` |
| Switch Typeset / Source | `⌘/` | `Ctrl+/` |
| Toggle outline | `⌘\` | `Ctrl+\` |
| Open Settings | `⌘,` | `Ctrl+,` |

- First launch opens a welcome page you can freely edit; Arolia only asks where to save when you choose to save.
- Pressing `Esc` closes the topmost dialog or the find bar one layer at a time without dismissing the outline or the top file-change banner.
- On macOS, closing the last tab or window hides Arolia to the Dock by default; you can enable **Quit when last tab closes** under **Settings → General**.

***

## Build from Source

Development requires **Node.js 20+** and the **Rust toolchain**. Packaging also requires `create-dmg` for macOS `.dmg`, MSVC build tools on Windows, and WebKitGTK 4.1 / GTK 3 development libraries on Linux.

```bash
# Install dependencies and start the dev window
npm install
npm run tauri dev

# Frontend build and Rust checks
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
```

Platform packaging scripts build for the host architecture by default (pass `--help` for all options):

```bash
./scripts/Package_macOS.sh          # Output to src-tauri/target/bundle/macOS/
.\scripts\Package_Windows.ps1       # Output to src-tauri/target/bundle/Windows/
./scripts/Package_Linux.sh          # Output to src-tauri/target/bundle/Linux/
```

Interactively clean build caches, packaged artifacts, and dependencies (add `--dry-run` to preview only):

```bash
./scripts/Cleanup_Workspace.sh      # macOS / Linux
.\scripts\Cleanup_Workspace.ps1     # Windows
```

Main directories:

- `src/` — UI and editors (Typeset / Source views, tab bar, dialogs, styles, and motion)
- `src-tauri/` — Rust desktop core (native window, system menus, local file I/O, and configuration)
- `scripts/` — Cross-platform packaging and workspace cleanup scripts
- `assets/` — Icon sources and showcase screenshots

***

## Tech Stack & License

Built with Tauri 2, Rust, React 19, TypeScript, Milkdown, and CodeMirror 6.

Released under the [Apache-2.0 License](./LICENSE). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for direct dependencies and full license texts.
