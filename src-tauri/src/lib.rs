// ===============================================================================================
// Arolia 桌面功能入口 (lib)
// ===============================================================================================
// 职责：启动桌面窗口、恢复上次窗口尺寸与位置、创建系统菜单并向界面暴露本地文件与配置命令。
// 边界：这里只连接各业务模块与窗口生命周期；具体文件与配置处理下沉到 files 与 settings。

mod files;
mod settings;

use files::{
    inspect_markdown_file, is_supported_markdown, open_external_url, read_markdown_file,
    resolve_relative_path, reveal_in_finder, write_markdown_file, OpenedPaths,
    SUPPORTED_MARKDOWN_EXTENSIONS,
};
use settings::{
    config_file_path, load_app_config, load_config_from_path, load_reading_state, save_app_config,
    save_config_to_path, save_reading_state, LiveWindowBounds, WindowBounds, DEFAULT_WINDOW_HEIGHT,
    DEFAULT_WINDOW_WIDTH, MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH,
};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{
    AboutMetadata, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder,
};
use tauri::{
    AppHandle, DragDropEvent, Emitter, LogicalPosition, LogicalSize, Manager, State, WindowEvent,
};
use tauri_plugin_dialog::DialogExt;

/// 标记主窗口是否已由前端首帧就绪或兜底定时器显示，避免重复触发显示与聚焦。
struct WindowShown(AtomicBool);

/// 统一缓存冷启动与运行期从访达/程序坞传入的待打开文件，确保前端就绪前绝不漏掉文件。
#[derive(Default)]
struct OpenFileQueueState {
    frontend_ready: bool,
    pending_paths: Vec<String>,
}

struct OpenFileQueue(Mutex<OpenFileQueueState>);

/// 前端完成配置读取与首帧样式同步后再展示窗口，彻底消除启动字体闪跳。
const WINDOW_SHOW_FALLBACK_MS: u64 = 380;

/// 筛选存在的受支持 Markdown 文件，规范化为绝对路径并按原顺序去重。
fn collect_supported_file_paths(paths: impl IntoIterator<Item = PathBuf>) -> Vec<String> {
    let mut collected = Vec::new();
    for path in paths {
        if !is_supported_markdown(&path) || !path.is_file() {
            continue;
        }
        let canonical = fs::canonicalize(&path).unwrap_or(path);
        let text = canonical.to_string_lossy().into_owned();
        if !collected.iter().any(|existing| existing == &text) {
            collected.push(text);
        }
    }
    collected
}

/// 结合配置与系统环境变量判断初始菜单语言是否为简体中文（前端挂载后还会按真实 locale 再同步一次）。
fn resolve_initial_is_zh(language_pref: &str) -> bool {
    match language_pref {
        "zh_CN" => true,
        "en" => false,
        _ => std::env::var("LC_ALL")
            .or_else(|_| std::env::var("LANG"))
            .map(|val| val.to_ascii_lowercase().starts_with("zh"))
            .unwrap_or(false),
    }
}

/// 创建中英双语桌面应用菜单，并为菜单命令设置快捷键。
fn build_app_menu(app: &AppHandle, is_zh: bool) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let pkg_info = app.package_info();
    let about_metadata = AboutMetadata {
        name: Some(pkg_info.name.clone()),
        version: Some(pkg_info.version.to_string()),
        copyright: app
            .config()
            .bundle
            .copyright
            .clone()
            .or_else(|| Some("© Ori Vale".to_string())),
        ..Default::default()
    };
    let about_item = PredefinedMenuItem::about(
        app,
        Some(if is_zh { "关于 Arolia" } else { "About Arolia" }),
        Some(about_metadata),
    )?;
    let settings_item =
        MenuItemBuilder::with_id("settings", if is_zh { "设置…" } else { "Settings…" })
            .accelerator("CmdOrCtrl+,")
            .build(app)?;
    let services_item = PredefinedMenuItem::services(
        app,
        Some(if is_zh { "服务" } else { "Services" }),
    )?;
    let hide_item = PredefinedMenuItem::hide(
        app,
        Some(if is_zh { "隐藏 Arolia" } else { "Hide Arolia" }),
    )?;
    let hide_others_item = PredefinedMenuItem::hide_others(
        app,
        Some(if is_zh { "隐藏其他" } else { "Hide Others" }),
    )?;
    let show_all_item = PredefinedMenuItem::show_all(
        app,
        Some(if is_zh { "全部显示" } else { "Show All" }),
    )?;
    let quit_item =
        MenuItemBuilder::with_id("quit", if is_zh { "退出 Arolia" } else { "Quit Arolia" })
            .accelerator("CmdOrCtrl+Q")
            .build(app)?;

    let app_submenu = SubmenuBuilder::new(app, "Arolia")
        .item(&about_item)
        .separator()
        .item(&settings_item)
        .separator()
        .item(&services_item)
        .separator()
        .item(&hide_item)
        .item(&hide_others_item)
        .item(&show_all_item)
        .separator()
        .item(&quit_item)
        .build()?;

    let new_item = MenuItemBuilder::with_id("new", if is_zh { "新建" } else { "New" })
        .accelerator("CmdOrCtrl+N")
        .build(app)?;
    let open_item = MenuItemBuilder::with_id("open", if is_zh { "打开…" } else { "Open…" })
        .accelerator("CmdOrCtrl+O")
        .build(app)?;
    let save_item = MenuItemBuilder::with_id("save", if is_zh { "保存" } else { "Save" })
        .accelerator("CmdOrCtrl+S")
        .build(app)?;
    let save_as_item =
        MenuItemBuilder::with_id("save_as", if is_zh { "另存为…" } else { "Save As…" })
            .accelerator("CmdOrCtrl+Shift+S")
            .build(app)?;
    let close_tab_item = MenuItemBuilder::with_id(
        "close_tab",
        if is_zh { "关闭标签页" } else { "Close Tab" },
    )
    .accelerator("CmdOrCtrl+W")
    .build(app)?;

    let file_submenu = SubmenuBuilder::new(app, if is_zh { "文件" } else { "File" })
        .item(&new_item)
        .item(&open_item)
        .separator()
        .item(&save_item)
        .item(&save_as_item)
        .separator()
        .item(&close_tab_item)
        .build()?;

    let undo_item = PredefinedMenuItem::undo(app, Some(if is_zh { "撤销" } else { "Undo" }))?;
    let redo_item = PredefinedMenuItem::redo(app, Some(if is_zh { "重做" } else { "Redo" }))?;
    let cut_item = PredefinedMenuItem::cut(app, Some(if is_zh { "剪切" } else { "Cut" }))?;
    let copy_item = PredefinedMenuItem::copy(app, Some(if is_zh { "拷贝" } else { "Copy" }))?;
    let paste_item = PredefinedMenuItem::paste(app, Some(if is_zh { "粘贴" } else { "Paste" }))?;
    let select_all_item = PredefinedMenuItem::select_all(
        app,
        Some(if is_zh { "全选" } else { "Select All" }),
    )?;
    let find_item = MenuItemBuilder::with_id("find", if is_zh { "查找…" } else { "Find…" })
        .accelerator("CmdOrCtrl+F")
        .build(app)?;
    let find_replace_item = MenuItemBuilder::with_id(
        "find_replace",
        if is_zh {
            "查找与替换…"
        } else {
            "Find and Replace…"
        },
    )
    .accelerator("CmdOrCtrl+Alt+F")
    .build(app)?;

    let edit_submenu = SubmenuBuilder::new(app, if is_zh { "编辑" } else { "Edit" })
        .item(&undo_item)
        .item(&redo_item)
        .separator()
        .item(&cut_item)
        .item(&copy_item)
        .item(&paste_item)
        .item(&select_all_item)
        .separator()
        .item(&find_item)
        .item(&find_replace_item)
        .build()?;

    let toggle_mode_item = MenuItemBuilder::with_id(
        "toggle_mode",
        if is_zh {
            "切换排版 / 源码"
        } else {
            "Switch Rich / Source"
        },
    )
    .accelerator("CmdOrCtrl+/")
    .build(app)?;
    let toggle_outline_item = MenuItemBuilder::with_id(
        "toggle_outline",
        if is_zh { "显示或隐藏大纲" } else { "Toggle Outline" },
    )
    .accelerator("CmdOrCtrl+\\")
    .build(app)?;
    let toggle_pathbar_item = MenuItemBuilder::with_id(
        "toggle_pathbar",
        if is_zh { "显示或隐藏路径栏" } else { "Toggle Path Bar" },
    )
    .accelerator("CmdOrCtrl+Alt+P")
    .build(app)?;
    let fullscreen_item = PredefinedMenuItem::fullscreen(
        app,
        Some(if is_zh { "进入全屏幕" } else { "Toggle Full Screen" }),
    )?;

    let view_submenu = SubmenuBuilder::new(app, if is_zh { "视图" } else { "View" })
        .item(&toggle_mode_item)
        .item(&toggle_outline_item)
        .item(&toggle_pathbar_item)
        .separator()
        .item(&fullscreen_item)
        .build()?;

    let minimize_item =
        PredefinedMenuItem::minimize(app, Some(if is_zh { "最小化" } else { "Minimize" }))?;
    let maximize_item =
        PredefinedMenuItem::maximize(app, Some(if is_zh { "缩放" } else { "Zoom" }))?;
    let close_window_item = PredefinedMenuItem::close_window(
        app,
        Some(if is_zh { "关闭窗口" } else { "Close Window" }),
    )?;

    let window_submenu = SubmenuBuilder::new(app, if is_zh { "窗口" } else { "Window" })
        .item(&minimize_item)
        .item(&maximize_item)
        .item(&close_window_item)
        .build()?;

    let show_welcome_item = MenuItemBuilder::with_id(
        "show_welcome",
        if is_zh { "显示欢迎页" } else { "Show Welcome" },
    )
    .build(app)?;

    let help_submenu = SubmenuBuilder::new(app, if is_zh { "帮助" } else { "Help" })
        .item(&show_welcome_item)
        .build()?;

    MenuBuilder::new(app)
        .items(&[
            &app_submenu,
            &file_submenu,
            &edit_submenu,
            &view_submenu,
            &window_submenu,
            &help_submenu,
        ])
        .build()
}

/// 根据前端解析后的界面语言重建并同步系统菜单栏。
#[tauri::command]
fn sync_app_menu(app: AppHandle, locale: String) -> Result<(), String> {
    let menu = build_app_menu(&app, locale == "zh_CN").map_err(|err| err.to_string())?;
    app.set_menu(menu).map_err(|err| err.to_string())?;
    Ok(())
}

/// 根据显示器可用区域钳制并恢复主窗口尺寸与位置，避免首次闪跳或超出屏幕范围。
fn restore_main_window(app: &AppHandle, saved: &WindowBounds) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let (max_w, max_h) = window
        .current_monitor()
        .ok()
        .flatten()
        .map(|monitor| {
            let scale = monitor.scale_factor();
            let logical = monitor.work_area().size.to_logical::<f64>(scale);
            (logical.width, logical.height)
        })
        .unwrap_or((1920.0, 1200.0));

    let raw_w = if saved.width >= MIN_WINDOW_WIDTH {
        saved.width
    } else {
        DEFAULT_WINDOW_WIDTH
    };
    let raw_h = if saved.height >= MIN_WINDOW_HEIGHT {
        saved.height
    } else {
        DEFAULT_WINDOW_HEIGHT
    };

    let target_w = raw_w.min(max_w).max(MIN_WINDOW_WIDTH.min(max_w));
    let target_h = raw_h.min(max_h).max(MIN_WINDOW_HEIGHT.min(max_h));
    let _ = window.set_size(LogicalSize::new(target_w, target_h));

    if let (Some(x), Some(y)) = (saved.x, saved.y) {
        if x > -400.0 && y > -100.0 && x < max_w - 120.0 && y < max_h - 120.0 {
            let _ = window.set_position(LogicalPosition::new(x, y));
        } else {
            let _ = window.center();
        }
    } else {
        let _ = window.center();
    }

    let app_handle = app.clone();
    let tracked_window = window.clone();
    window.on_window_event(move |event| {
        let scale = tracked_window.scale_factor().unwrap_or(1.0);
        match event {
            WindowEvent::Resized(physical_size) => {
                let logical = physical_size.to_logical::<f64>(scale);
                if logical.width >= MIN_WINDOW_WIDTH && logical.height >= MIN_WINDOW_HEIGHT {
                    if let Ok(mut live) = app_handle.state::<LiveWindowBounds>().0.lock() {
                        live.width = logical.width;
                        live.height = logical.height;
                    }
                }
            }
            WindowEvent::Moved(physical_pos) => {
                let logical = physical_pos.to_logical::<f64>(scale);
                if logical.x > -4000.0 && logical.y > -4000.0 {
                    if let Ok(mut live) = app_handle.state::<LiveWindowBounds>().0.lock() {
                        live.x = Some(logical.x);
                        live.y = Some(logical.y);
                    }
                }
            }
            WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
                // 拖放路径属可信入口：在事件分发链上同步登记，前端收到拖放事件发起读取前集合已就绪
                let opened = app_handle.state::<OpenedPaths>();
                for path in paths {
                    opened.register(path);
                }
            }
            _ => {}
        }
    });

    // 前端首帧应用好字体、字号和主题后会调用 `show_main_window`；若超时仍未收到通知则兜底显示
    let fallback_app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(WINDOW_SHOW_FALLBACK_MS));
        let shown = fallback_app.state::<WindowShown>();
        if !shown.0.swap(true, Ordering::SeqCst) {
            if let Some(win) = fallback_app.get_webview_window("main") {
                let _ = win.show();
            }
        }
    });
}

/// 由前端在应用完本地配置或从程序坞后台唤醒需要显窗时调用，展示并聚焦主窗口。
#[tauri::command]
fn show_main_window(app: AppHandle, shown: State<'_, WindowShown>) {
    shown.0.store(true, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// 打开 Markdown 文件选择器：主窗口可见时挂在其下方作为 sheet；主窗口藏在程序坞时走独立模态面板，避免 macOS 强行顶出隐藏窗口。
///
/// 选中的路径登记为已打开，读取命令据此放行。
#[tauri::command]
async fn pick_markdown_files(app: AppHandle) -> Vec<String> {
    let visible_window = app
        .get_webview_window("main")
        .filter(|win| win.is_visible().unwrap_or(false));

    let picked: Vec<PathBuf> = if let Some(window) = visible_window {
        app.dialog()
            .file()
            .add_filter("Markdown", SUPPORTED_MARKDOWN_EXTENSIONS)
            .set_parent(&window)
            .blocking_pick_files()
            .unwrap_or_default()
            .into_iter()
            .filter_map(|file_path| file_path.into_path().ok())
            .collect()
    } else {
        rfd::FileDialog::new()
            .add_filter("Markdown", SUPPORTED_MARKDOWN_EXTENSIONS)
            .pick_files()
            .unwrap_or_default()
    };

    let opened = app.state::<OpenedPaths>();
    picked.iter().for_each(|path| opened.register(path));

    picked
        .into_iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect()
}

/// 打开「另存为」对话框：主窗口可见时挂在其下方作为 sheet，主窗口藏在程序坞时走独立模态面板。
///
/// 用户选定的保存路径登记为已打开，写回命令据此放行；取消时返回 `None`。
#[tauri::command]
async fn save_markdown_dialog(app: AppHandle, default_name: String) -> Option<String> {
    let visible_window = app
        .get_webview_window("main")
        .filter(|win| win.is_visible().unwrap_or(false));

    let chosen: Option<PathBuf> = if let Some(window) = visible_window {
        app.dialog()
            .file()
            .set_file_name(&default_name)
            .add_filter("Markdown", SUPPORTED_MARKDOWN_EXTENSIONS)
            .set_parent(&window)
            .blocking_save_file()
            .and_then(|file_path| file_path.into_path().ok())
    } else {
        rfd::FileDialog::new()
            .set_file_name(&default_name)
            .add_filter("Markdown", SUPPORTED_MARKDOWN_EXTENSIONS)
            .save_file()
    };

    let chosen = chosen?;
    app.state::<OpenedPaths>().register(&chosen);
    Some(chosen.to_string_lossy().into_owned())
}

/// 由前端在监听就绪后领走冷启动暂存的外部打开路径，并标记此后可直接通过事件推送文件。
#[tauri::command]
fn take_pending_open_files(queue: State<'_, OpenFileQueue>) -> Vec<String> {
    if let Ok(mut state) = queue.0.lock() {
        state.frontend_ready = true;
        return std::mem::take(&mut state.pending_paths);
    }
    Vec::new()
}

/// 关闭所有标签或点红叉但保留应用在程序坞运行时，隐藏主窗口。
#[tauri::command]
fn hide_main_window(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

/// 前端确认退出后保存当前窗口边界并结束桌面程序。
#[tauri::command]
fn confirm_app_exit(app: AppHandle, bounds: State<'_, LiveWindowBounds>) {
    if let Ok(path) = config_file_path(&app) {
        let mut config = load_config_from_path(&path);
        if let Ok(live) = bounds.0.lock() {
            config.window = live.clone();
        }
        let _ = save_config_to_path(&path, &config);
    }
    app.exit(0);
}

/// 启动 Arolia 桌面程序。
///
/// 恢复本地窗口几何、挂载菜单与文件对话框，并向界面暴露文档与配置命令。
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let startup_paths = collect_supported_file_paths(
        std::env::args_os()
            .skip(1)
            .filter(|arg| !arg.to_string_lossy().starts_with('-'))
            .map(PathBuf::from),
    );

    // 所有全局托管状态均在 Builder 阶段注册：`RunEvent::Opened` 等早期生命周期事件可能在 `setup()` 之前触发，
    // 统一提前托管可从根本上消除跨 FFI 回调读取 `state()` 时的时序 panic 隐患。
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(LiveWindowBounds(Mutex::new(WindowBounds::default())))
        .manage(WindowShown(AtomicBool::new(false)))
        .manage(OpenedPaths::default())
        .manage(OpenFileQueue(Mutex::new(OpenFileQueueState {
            frontend_ready: false,
            pending_paths: startup_paths,
        })))
        .setup(|app| {
            let initial_config = config_file_path(app.handle())
                .map(|path| load_config_from_path(&path))
                .unwrap_or_default();

            if let Ok(mut live) = app.state::<LiveWindowBounds>().0.lock() {
                *live = initial_config.window.clone();
            }

            // 启动恢复标签与冷启动关联文件都来自配置或系统事件，属可信入口，统一登记为已打开
            {
                let opened = app.state::<OpenedPaths>();
                for path in &initial_config.session.last_open_files {
                    opened.register(Path::new(path));
                }
                if let Ok(queue) = app.state::<OpenFileQueue>().0.lock() {
                    for path in queue.pending_paths.iter() {
                        opened.register(Path::new(path));
                    }
                }
            }

            let is_zh = resolve_initial_is_zh(&initial_config.general.language);
            let menu = build_app_menu(app.handle(), is_zh)?;
            app.set_menu(menu)?;
            restore_main_window(app.handle(), &initial_config.window);
            Ok(())
        })
        .on_menu_event(|app, event| {
            let action = event.id().as_ref();
            let _ = app.emit("arolia://menu-action", action);
        })
        .invoke_handler(tauri::generate_handler![
            read_markdown_file,
            write_markdown_file,
            inspect_markdown_file,
            open_external_url,
            resolve_relative_path,
            reveal_in_finder,
            load_app_config,
            save_app_config,
            load_reading_state,
            save_reading_state,
            sync_app_menu,
            show_main_window,
            hide_main_window,
            pick_markdown_files,
            save_markdown_dialog,
            take_pending_open_files,
            confirm_app_exit
        ])
        .build(tauri::generate_context!())
        .expect("error while building Arolia application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        match event {
            tauri::RunEvent::Reopen {
                has_visible_windows,
                ..
            } => {
                if !has_visible_windows {
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                    let _ = app_handle.emit("arolia://window-reopened", ());
                }
            }
            tauri::RunEvent::Opened { urls } => {
                let paths = collect_supported_file_paths(
                    urls.into_iter().filter_map(|url| url.to_file_path().ok()),
                );
                if paths.is_empty() {
                    return;
                }

                // 系统文件关联属可信入口，先登记再排队，前端领走读取前集合已就绪
                if let Some(opened) = app_handle.try_state::<OpenedPaths>() {
                    for path in &paths {
                        opened.register(Path::new(path));
                    }
                }

                let Some(queue) = app_handle.try_state::<OpenFileQueue>() else {
                    return;
                };
                let should_emit = if let Ok(mut state) = queue.0.lock() {
                    if state.frontend_ready {
                        true
                    } else {
                        for path in &paths {
                            if !state.pending_paths.iter().any(|existing| existing == path) {
                                state.pending_paths.push(path.clone());
                            }
                        }
                        false
                    }
                } else {
                    false
                };
                if should_emit {
                    if let Some(shown) = app_handle.try_state::<WindowShown>() {
                        shown.0.store(true, Ordering::SeqCst);
                    }
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                    let _ = app_handle.emit("arolia://open-files", paths);
                }
            }
            _ => {}
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}
