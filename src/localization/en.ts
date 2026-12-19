// ===============================================================================================
// English 文案 (localization/en)
// ===============================================================================================
// 职责：提供 English 的界面文案表与欢迎引导短文，是该语言全部用户可见内容的唯一来源。
// 边界：纯文案数据，不做语言解析，也不包含任何界面或业务逻辑。

import type { Messages } from "./locale";

export const enMessages: Messages = {
  untitledTab: "Untitled.md",
  welcomeTabTitle: "Welcome",
  newTabTooltip: "New Document (⌘N)",
  closeTabTooltip: "Close Tab (⌘W)",
  modeTypeset: "Typeset",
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
  errorUnopenedFile: "This file was not opened through Arolia. Open it via the file dialog, drag and drop, or system file association first.",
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

/// English 欢迎引导短文，供初始欢迎标签阅读与试写。
export const enWelcome = `# Welcome to Arolia

Click anywhere to read and edit directly in **Typeset** mode, or press \`⌘/\` to switch between Typeset and Source editing.

- Press \`⌘O\` or drag a \`.md\` file into the window to open it
- Press \`⌘S\` to save changes
- Press \`⌘\\\` to toggle the outline popover
- Press \`⌥⌘P\` to toggle the bottom path bar
- \`⌘ + Click\` a link to open webpages or local documents, or switch to single click in Settings
`;
