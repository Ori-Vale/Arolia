// ===============================================================================================
// 中英双语本地化词典 (localization/messages)
// ===============================================================================================
// 职责：集中管理全部用户可见文案、报错本地化，并提供跟随系统语言的解析方法。
// 边界：业务组件只读取这里的字符串，不在页面代码里硬编码自然语言文案。

export type LanguagePreference = "follow_system" | "zh_CN" | "en";
export type ResolvedLocale = "zh_CN" | "en";

export interface Messages {
  untitledTab: string;
  welcomeTabTitle: string;
  newTabTooltip: string;
  closeTabTooltip: string;
  modeRich: string;
  modeSource: string;
  outlineTitle: string;
  outlineToggleTooltip: string;
  outlineEmpty: string;
  settingsTitle: string;
  settingsToggleTooltip: string;
  closeLabel: string;
  unsavedDraftPath: string;
  welcomePathLabel: string;
  fileListSeparator: string;
  unsavedConfirmTitle: (fileName: string, multiple?: boolean) => string;
  unsavedConfirmMessage: (fileName: string, multiple?: boolean) => string;
  unsavedSaveBtn: string;
  unsavedDiscardBtn: string;
  unsavedCancelBtn: string;
  readErrorPrefix: string;
  saveErrorPrefix: string;
  errorUnsupportedFile: string;
  errorFileNotFound: string;
  errorPermissionDenied: string;
  savedToast: string;
  copyPathTooltip: string;
  copiedPathToast: string;
  revealInFinderTooltip: string;
  wordCountLabel: (count: number) => string;
  wordCountDetailTooltip: (cjk: number, latin: number) => string;
  dropOverlayHint: string;
  settingsGroupAppearance: string;
  settingsGroupTypography: string;
  settingsGroupBottomBar: string;
  settingThemeLabel: string;
  themeFollowSystem: string;
  themeLight: string;
  themeDark: string;
  settingLanguageLabel: string;
  languageFollowSystem: string;
  languageZh: string;
  languageEn: string;
  settingLinkOpenModeLabel: string;
  linkOpenCmdClick: string;
  linkOpenSingleClick: string;
  linkHintCmdClick: string;
  linkHintClick: string;
  settingMotionLabel: string;
  motionFollowSystem: string;
  motionReduced: string;
  motionStandard: string;
  motionLively: string;
  settingQuitWhenLastTabClosesLabel: string;
  settingRestoreSessionLabel: string;
  settingRememberReadingPositionLabel: string;
  settingAutoSaveLabel: string;
  settingAutoSaveDelayLabel: string;
  autoSaveDelayOff: string;
  autoSaveDelay1s: string;
  autoSaveDelay3s: string;
  autoSaveDelay5s: string;
  settingAutoSaveOnBlurLabel: string;
  settingLineNumbersLabel: string;
  settingFontFamilyLabel: string;
  fontFamilySans: string;
  fontFamilySerif: string;
  fontFamilyMono: string;
  settingFontSizeLabel: string;
  settingLineHeightLabel: string;
  settingLetterSpacingLabel: string;
  letterSpacingNormal: string;
  letterSpacingRelaxed: string;
  letterSpacingWide: string;
  settingLineWidthLabel: string;
  lineWidthNarrowShort: string;
  lineWidthStandardShort: string;
  lineWidthWideShort: string;
  resetTypographyBtn: string;
  settingPathBarLabel: string;
  settingCopyPathLabel: string;
  settingRevealInFinderLabel: string;
  settingWordCountLabel: string;
  copyCode: string;
  copiedCode: string;
  plainTextLanguage: string;
  toggleWrapTooltip: string;
  decreaseTooltip: string;
  increaseTooltip: string;
  editorPlaceholder: string;
  externalModifiedNotice: string;
  externalDeletedNotice: string;
  externalViewDiffBtn: string;
  externalReloadBtn: string;
  externalKeepCurrentBtn: string;
  externalSaveRestoreBtn: string;
  externalDismissBtn: string;
  conflictDiffTitle: (fileName: string) => string;
  conflictLegendCurrent: string;
  conflictLegendDisk: string;
  conflictSaveCopyBtn: string;
  conflictLoadDiskBtn: string;
  conflictNoVisibleDiff: string;
  conflictStatsLabel: (removed: number, added: number) => string;
  findPlaceholder: string;
  replacePlaceholder: string;
  findCaseSensitiveTooltip: string;
  findPreviousTooltip: string;
  findNextTooltip: string;
  findToggleReplaceTooltip: string;
  findNoMatches: string;
  replaceOneBtn: string;
  replaceAllBtn: string;
}

const ZH_CN: Messages = {
  untitledTab: "未命名.md",
  welcomeTabTitle: "欢迎",
  newTabTooltip: "新建文档 (⌘N)",
  closeTabTooltip: "关闭标签 (⌘W)",
  modeRich: "排版",
  modeSource: "源码",
  outlineTitle: "大纲",
  outlineToggleTooltip: "大纲 (⌘\\)",
  outlineEmpty: "当前文档暂无标题",
  settingsTitle: "设置",
  settingsToggleTooltip: "设置 (⌘,)",
  closeLabel: "关闭",
  unsavedDraftPath: "未保存草稿",
  welcomePathLabel: "",
  fileListSeparator: "、",
  unsavedConfirmTitle: (fileName, multiple = false) =>
    multiple ? "保存对多个文档的更改？" : `保存对「${fileName}」的更改？`,
  unsavedConfirmMessage: (fileName, multiple = false) =>
    multiple
      ? `${fileName} 有尚未保存的修改。如果不保存，这些更改将会丢失。`
      : "如果不保存，你的更改将会丢失。",
  unsavedSaveBtn: "保存",
  unsavedDiscardBtn: "不保存",
  unsavedCancelBtn: "取消",
  readErrorPrefix: "无法打开文件：",
  saveErrorPrefix: "保存失败：",
  errorUnsupportedFile: "仅支持打开 .md、.markdown、.mdown、.mkd 或 .mkdn 文件",
  errorFileNotFound: "文件已不存在或已被移动",
  errorPermissionDenied: "没有访问该文件的权限",
  savedToast: "已保存",
  copyPathTooltip: "复制文件路径",
  copiedPathToast: "已复制路径",
  revealInFinderTooltip: "在访达中显示",
  wordCountLabel: (count) => `共 ${count.toLocaleString()} 字`,
  wordCountDetailTooltip: (cjk, latin) =>
    `中文 ${cjk.toLocaleString()} 字 · 英文/数字 ${latin.toLocaleString()} 词`,
  dropOverlayHint: "松开以打开 Markdown 文件",
  settingsGroupAppearance: "通用",
  settingsGroupTypography: "排版",
  settingsGroupBottomBar: "底部栏",
  settingThemeLabel: "外观",
  themeFollowSystem: "跟随系统",
  themeLight: "浅色",
  themeDark: "深色",
  settingLanguageLabel: "语言",
  languageFollowSystem: "跟随系统",
  languageZh: "简体中文",
  languageEn: "English",
  settingLinkOpenModeLabel: "打开链接",
  linkOpenCmdClick: "⌘ + 点击",
  linkOpenSingleClick: "直接点击",
  linkHintCmdClick: "按住 ⌘ 点击打开",
  linkHintClick: "点击打开",
  settingMotionLabel: "动态效果",
  motionFollowSystem: "跟随系统",
  motionReduced: "减弱",
  motionStandard: "标准",
  motionLively: "灵动",
  settingQuitWhenLastTabClosesLabel: "没有标签页打开时退出",
  settingRestoreSessionLabel: "启动时恢复上次打开的标签",
  settingRememberReadingPositionLabel: "记住阅读位置",
  settingAutoSaveLabel: "自动保存",
  settingAutoSaveDelayLabel: "停笔后保存",
  autoSaveDelayOff: "关闭",
  autoSaveDelay1s: "1 秒后",
  autoSaveDelay3s: "3 秒后",
  autoSaveDelay5s: "5 秒后",
  settingAutoSaveOnBlurLabel: "切换标签或失焦时保存",
  settingLineNumbersLabel: "在源码模式中显示行号",
  settingFontFamilyLabel: "正文字体",
  fontFamilySans: "无衬线",
  fontFamilySerif: "衬线",
  fontFamilyMono: "等宽",
  settingFontSizeLabel: "正文字号",
  settingLineHeightLabel: "行高",
  settingLetterSpacingLabel: "字间距",
  letterSpacingNormal: "默认",
  letterSpacingRelaxed: "微松",
  letterSpacingWide: "舒展",
  settingLineWidthLabel: "正文栏宽",
  lineWidthNarrowShort: "较窄",
  lineWidthStandardShort: "标准",
  lineWidthWideShort: "较宽",
  resetTypographyBtn: "恢复默认",
  settingPathBarLabel: "路径栏",
  settingCopyPathLabel: "复制路径",
  settingRevealInFinderLabel: "在访达中显示",
  settingWordCountLabel: "字数统计",
  copyCode: "复制",
  copiedCode: "已复制",
  plainTextLanguage: "纯文本",
  toggleWrapTooltip: "自动换行",
  decreaseTooltip: "减小",
  increaseTooltip: "增大",
  editorPlaceholder: "开始写作，或直接输入 Markdown…",
  externalModifiedNotice: "文件已在外部被修改，当前标签有未保存更改",
  externalDeletedNotice: "磁盘上的文件已被删除或移动，当前内容已保留",
  externalViewDiffBtn: "查看差异",
  externalReloadBtn: "重新载入",
  externalKeepCurrentBtn: "保留当前",
  externalSaveRestoreBtn: "保存恢复",
  externalDismissBtn: "忽略",
  conflictDiffTitle: (fileName) => `「${fileName}」外部改动对比`,
  conflictLegendCurrent: "当前未保存内容",
  conflictLegendDisk: "磁盘最新版本",
  conflictSaveCopyBtn: "另存当前副本",
  conflictLoadDiskBtn: "载入磁盘版",
  conflictNoVisibleDiff: "两端正文内容一致。",
  conflictStatsLabel: (removed, added) => `-${removed} / +${added} 行`,
  findPlaceholder: "查找…",
  replacePlaceholder: "替换为…",
  findCaseSensitiveTooltip: "区分大小写",
  findPreviousTooltip: "上一个 (⇧↩)",
  findNextTooltip: "下一个 (↩)",
  findToggleReplaceTooltip: "展开或收起替换 (⌥⌘F)",
  findNoMatches: "无结果",
  replaceOneBtn: "替换",
  replaceAllBtn: "全部",
};

const EN: Messages = {
  untitledTab: "Untitled.md",
  welcomeTabTitle: "Welcome",
  newTabTooltip: "New Document (⌘N)",
  closeTabTooltip: "Close Tab (⌘W)",
  modeRich: "Rich",
  modeSource: "Source",
  outlineTitle: "Outline",
  outlineToggleTooltip: "Outline (⌘\\)",
  outlineEmpty: "No headings in this document",
  settingsTitle: "Settings",
  settingsToggleTooltip: "Settings (⌘,)",
  closeLabel: "Close",
  unsavedDraftPath: "Unsaved draft",
  welcomePathLabel: "",
  fileListSeparator: ", ",
  unsavedConfirmTitle: (fileName, multiple = false) =>
    multiple ? "Save changes to unsaved documents?" : `Save changes to "${fileName}"?`,
  unsavedConfirmMessage: (fileName, multiple = false) =>
    multiple
      ? `${fileName} have unsaved changes. Your changes will be lost if you don't save them.`
      : "Your changes will be lost if you don't save them.",
  unsavedSaveBtn: "Save",
  unsavedDiscardBtn: "Don't Save",
  unsavedCancelBtn: "Cancel",
  readErrorPrefix: "Failed to open file: ",
  saveErrorPrefix: "Failed to save file: ",
  errorUnsupportedFile: "Only .md, .markdown, .mdown, .mkd, and .mkdn files are supported.",
  errorFileNotFound: "The file no longer exists or was moved.",
  errorPermissionDenied: "Permission denied.",
  savedToast: "Saved",
  copyPathTooltip: "Copy file path",
  copiedPathToast: "Path copied",
  revealInFinderTooltip: "Reveal in Finder",
  wordCountLabel: (count) =>
    count === 1 ? "1 word" : `${count.toLocaleString()} words`,
  wordCountDetailTooltip: (cjk, latin) =>
    `${cjk.toLocaleString()} CJK · ${latin.toLocaleString()} words`,
  dropOverlayHint: "Drop to open Markdown file",
  settingsGroupAppearance: "General",
  settingsGroupTypography: "Typography",
  settingsGroupBottomBar: "Bottom Bar",
  settingThemeLabel: "Appearance",
  themeFollowSystem: "Follow System",
  themeLight: "Light",
  themeDark: "Dark",
  settingLanguageLabel: "Language",
  languageFollowSystem: "Follow System",
  languageZh: "简体中文",
  languageEn: "English",
  settingLinkOpenModeLabel: "Open Links",
  linkOpenCmdClick: "⌘ + Click",
  linkOpenSingleClick: "Single Click",
  linkHintCmdClick: "⌘ + Click to open",
  linkHintClick: "Click to open",
  settingMotionLabel: "Motion",
  motionFollowSystem: "System",
  motionReduced: "Reduced",
  motionStandard: "Standard",
  motionLively: "Lively",
  settingQuitWhenLastTabClosesLabel: "Quit when last tab closes",
  settingRestoreSessionLabel: "Restore open tabs on launch",
  settingRememberReadingPositionLabel: "Remember reading position",
  settingAutoSaveLabel: "Auto-save",
  settingAutoSaveDelayLabel: "Save after idle",
  autoSaveDelayOff: "Off",
  autoSaveDelay1s: "1 second",
  autoSaveDelay3s: "3 seconds",
  autoSaveDelay5s: "5 seconds",
  settingAutoSaveOnBlurLabel: "Save on tab switch or blur",
  settingLineNumbersLabel: "Show line numbers in Source mode",
  settingFontFamilyLabel: "Body Font",
  fontFamilySans: "Sans",
  fontFamilySerif: "Serif",
  fontFamilyMono: "Mono",
  settingFontSizeLabel: "Font Size",
  settingLineHeightLabel: "Line Height",
  settingLetterSpacingLabel: "Letter Spacing",
  letterSpacingNormal: "Normal",
  letterSpacingRelaxed: "Relaxed",
  letterSpacingWide: "Wide",
  settingLineWidthLabel: "Reading Width",
  lineWidthNarrowShort: "Compact",
  lineWidthStandardShort: "Standard",
  lineWidthWideShort: "Wide",
  resetTypographyBtn: "Reset",
  settingPathBarLabel: "Path Bar",
  settingCopyPathLabel: "Copy Path",
  settingRevealInFinderLabel: "Reveal in Finder",
  settingWordCountLabel: "Word Count",
  copyCode: "Copy",
  copiedCode: "Copied",
  plainTextLanguage: "Plain Text",
  toggleWrapTooltip: "Word Wrap",
  decreaseTooltip: "Decrease",
  increaseTooltip: "Increase",
  editorPlaceholder: "Start writing, or type Markdown…",
  externalModifiedNotice: "File changed on disk while you have unsaved edits",
  externalDeletedNotice: "File was deleted or moved on disk; current text is kept",
  externalViewDiffBtn: "View Diff",
  externalReloadBtn: "Reload",
  externalKeepCurrentBtn: "Keep Current",
  externalSaveRestoreBtn: "Save to Restore",
  externalDismissBtn: "Dismiss",
  conflictDiffTitle: (fileName) => `Changes in "${fileName}"`,
  conflictLegendCurrent: "Current unsaved",
  conflictLegendDisk: "Latest on disk",
  conflictSaveCopyBtn: "Save Copy As…",
  conflictLoadDiskBtn: "Load Disk Version",
  conflictNoVisibleDiff: "Both versions have identical content.",
  conflictStatsLabel: (removed, added) => `-${removed} / +${added} lines`,
  findPlaceholder: "Find…",
  replacePlaceholder: "Replace with…",
  findCaseSensitiveTooltip: "Match Case",
  findPreviousTooltip: "Previous (⇧↩)",
  findNextTooltip: "Next (↩)",
  findToggleReplaceTooltip: "Toggle Replace (⌥⌘F)",
  findNoMatches: "No results",
  replaceOneBtn: "Replace",
  replaceAllBtn: "All",
};

/// 将语言偏好解析为实际使用的双语键。
export function resolveLocale(pref: LanguagePreference): ResolvedLocale {
  if (pref === "zh_CN" || pref === "en") {
    return pref;
  }
  const systemLang = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "en";
  return systemLang.startsWith("zh") ? "zh_CN" : "en";
}

/// 根据解析后的语言返回完整文案表。
export function getMessages(locale: ResolvedLocale): Messages {
  return locale === "zh_CN" ? ZH_CN : EN;
}

/// 将底层文件或系统错误转换为用户友好的双语提示。
export function formatErrorDetail(rawError: unknown, messages: Messages): string {
  const text = String(rawError ?? "").trim();
  const lower = text.toLowerCase();
  if (lower.includes("unsupported file type")) {
    return messages.errorUnsupportedFile;
  }
  if (
    lower.includes("file no longer exists") ||
    lower.includes("no such file") ||
    lower.includes("not found")
  ) {
    return messages.errorFileNotFound;
  }
  if (lower.includes("permission denied")) {
    return messages.errorPermissionDenied;
  }
  return text;
}
