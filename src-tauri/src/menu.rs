// ===============================================================================================
// 中英双语系统菜单栏构建 (menu)
// ===============================================================================================
// 职责：根据当前界面语言构建原生应用菜单（应用 / 文件 / 编辑 / 视图 / 窗口 / 帮助）并绑定快捷键。
// 边界：只负责创建菜单结构与语言判断（仅在 macOS 编译），菜单事件响应与状态同步由 `lib.rs` 与界面层处理。

use tauri::menu::{
    AboutMetadata, Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder,
};
use tauri::{AppHandle, Wry};

/// 集中维护双语系统菜单文案，避免在构建逻辑里散落 `if is_zh` 分支。
struct MenuLabels {
    about: &'static str,
    settings: &'static str,
    services: &'static str,
    hide: &'static str,
    hide_others: &'static str,
    show_all: &'static str,
    quit: &'static str,
    file_menu: &'static str,
    new_doc: &'static str,
    open: &'static str,
    save: &'static str,
    save_as: &'static str,
    close_tab: &'static str,
    edit_menu: &'static str,
    undo: &'static str,
    redo: &'static str,
    cut: &'static str,
    copy: &'static str,
    paste: &'static str,
    select_all: &'static str,
    find: &'static str,
    find_replace: &'static str,
    find_next: &'static str,
    find_prev: &'static str,
    view_menu: &'static str,
    toggle_mode: &'static str,
    toggle_outline: &'static str,
    fullscreen: &'static str,
    window_menu: &'static str,
    minimize: &'static str,
    zoom: &'static str,
    close_window: &'static str,
    help_menu: &'static str,
    show_welcome: &'static str,
}

impl MenuLabels {
    const ZH: Self = Self {
        about: "关于 Arolia",
        settings: "设置…",
        services: "服务",
        hide: "隐藏 Arolia",
        hide_others: "隐藏其他",
        show_all: "全部显示",
        quit: "退出 Arolia",
        file_menu: "文件",
        new_doc: "新建",
        open: "打开…",
        save: "保存",
        save_as: "另存为…",
        close_tab: "关闭标签页",
        edit_menu: "编辑",
        undo: "撤销",
        redo: "重做",
        cut: "剪切",
        copy: "拷贝",
        paste: "粘贴",
        select_all: "全选",
        find: "查找…",
        find_replace: "查找与替换…",
        find_next: "查找下一个",
        find_prev: "查找上一个",
        view_menu: "视图",
        toggle_mode: "切换排版 / 源码",
        toggle_outline: "显示或隐藏大纲",
        fullscreen: "进入全屏幕",
        window_menu: "窗口",
        minimize: "最小化",
        zoom: "缩放",
        close_window: "关闭窗口",
        help_menu: "帮助",
        show_welcome: "显示欢迎页",
    };

    const EN: Self = Self {
        about: "About Arolia",
        settings: "Settings…",
        services: "Services",
        hide: "Hide Arolia",
        hide_others: "Hide Others",
        show_all: "Show All",
        quit: "Quit Arolia",
        file_menu: "File",
        new_doc: "New",
        open: "Open…",
        save: "Save",
        save_as: "Save As…",
        close_tab: "Close Tab",
        edit_menu: "Edit",
        undo: "Undo",
        redo: "Redo",
        cut: "Cut",
        copy: "Copy",
        paste: "Paste",
        select_all: "Select All",
        find: "Find…",
        find_replace: "Find and Replace…",
        find_next: "Find Next",
        find_prev: "Find Previous",
        view_menu: "View",
        toggle_mode: "Switch Typeset / Source",
        toggle_outline: "Toggle Outline",
        fullscreen: "Toggle Full Screen",
        window_menu: "Window",
        minimize: "Minimize",
        zoom: "Zoom",
        close_window: "Close Window",
        help_menu: "Help",
        show_welcome: "Show Welcome",
    };
}

/// 结合配置与系统环境变量判断初始菜单语言是否为简体中文（前端挂载后还会按真实 locale 再同步一次）。
pub fn resolve_initial_is_zh(language_pref: &str) -> bool {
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
pub fn build_app_menu(app: &AppHandle, is_zh: bool) -> tauri::Result<Menu<Wry>> {
    let labels = if is_zh { &MenuLabels::ZH } else { &MenuLabels::EN };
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
    let about_item =
        PredefinedMenuItem::about(app, Some(labels.about), Some(about_metadata))?;
    let settings_item = MenuItemBuilder::with_id("settings", labels.settings)
        .accelerator("CmdOrCtrl+,")
        .build(app)?;
    let services_item = PredefinedMenuItem::services(app, Some(labels.services))?;
    let hide_item = PredefinedMenuItem::hide(app, Some(labels.hide))?;
    let hide_others_item = PredefinedMenuItem::hide_others(app, Some(labels.hide_others))?;
    let show_all_item = PredefinedMenuItem::show_all(app, Some(labels.show_all))?;
    let quit_item = MenuItemBuilder::with_id("quit", labels.quit)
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

    let new_item = MenuItemBuilder::with_id("new", labels.new_doc)
        .accelerator("CmdOrCtrl+N")
        .build(app)?;
    let open_item = MenuItemBuilder::with_id("open", labels.open)
        .accelerator("CmdOrCtrl+O")
        .build(app)?;
    let save_item = MenuItemBuilder::with_id("save", labels.save)
        .accelerator("CmdOrCtrl+S")
        .build(app)?;
    let save_as_item = MenuItemBuilder::with_id("save_as", labels.save_as)
        .accelerator("CmdOrCtrl+Shift+S")
        .build(app)?;
    let close_tab_item = MenuItemBuilder::with_id("close_tab", labels.close_tab)
        .accelerator("CmdOrCtrl+W")
        .build(app)?;

    let file_submenu = SubmenuBuilder::new(app, labels.file_menu)
        .item(&new_item)
        .item(&open_item)
        .separator()
        .item(&save_item)
        .item(&save_as_item)
        .separator()
        .item(&close_tab_item)
        .build()?;

    let undo_item = PredefinedMenuItem::undo(app, Some(labels.undo))?;
    let redo_item = PredefinedMenuItem::redo(app, Some(labels.redo))?;
    let cut_item = PredefinedMenuItem::cut(app, Some(labels.cut))?;
    let copy_item = PredefinedMenuItem::copy(app, Some(labels.copy))?;
    let paste_item = PredefinedMenuItem::paste(app, Some(labels.paste))?;
    let select_all_item = PredefinedMenuItem::select_all(app, Some(labels.select_all))?;
    let find_item = MenuItemBuilder::with_id("find", labels.find)
        .accelerator("CmdOrCtrl+F")
        .build(app)?;
    let find_replace_item = MenuItemBuilder::with_id("find_replace", labels.find_replace)
        .accelerator("CmdOrCtrl+Alt+F")
        .build(app)?;
    let find_next_item = MenuItemBuilder::with_id("find_next", labels.find_next)
        .accelerator("CmdOrCtrl+G")
        .build(app)?;
    let find_prev_item = MenuItemBuilder::with_id("find_prev", labels.find_prev)
        .accelerator("CmdOrCtrl+Shift+G")
        .build(app)?;

    let edit_submenu = SubmenuBuilder::new(app, labels.edit_menu)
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
        .item(&find_next_item)
        .item(&find_prev_item)
        .build()?;

    let toggle_mode_item = MenuItemBuilder::with_id("toggle_mode", labels.toggle_mode)
        .accelerator("CmdOrCtrl+/")
        .build(app)?;
    let toggle_outline_item = MenuItemBuilder::with_id("toggle_outline", labels.toggle_outline)
        .accelerator("CmdOrCtrl+\\")
        .build(app)?;
    let fullscreen_item = PredefinedMenuItem::fullscreen(app, Some(labels.fullscreen))?;

    let view_submenu = SubmenuBuilder::new(app, labels.view_menu)
        .item(&toggle_mode_item)
        .item(&toggle_outline_item)
        .separator()
        .item(&fullscreen_item)
        .build()?;

    let minimize_item = PredefinedMenuItem::minimize(app, Some(labels.minimize))?;
    let maximize_item = PredefinedMenuItem::maximize(app, Some(labels.zoom))?;
    let close_window_item = PredefinedMenuItem::close_window(app, Some(labels.close_window))?;

    let window_submenu = SubmenuBuilder::new(app, labels.window_menu)
        .item(&minimize_item)
        .item(&maximize_item)
        .item(&close_window_item)
        .build()?;

    let show_welcome_item = MenuItemBuilder::with_id("show_welcome", labels.show_welcome).build(app)?;

    let help_submenu = SubmenuBuilder::new(app, labels.help_menu)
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
