// ===============================================================================================
// 双语文案装配与语言解析 (localization/composer)
// ===============================================================================================
// 职责：定义界面文案契约（Messages）与语言偏好解析规则，按解析结果装配对应语言的文案表与欢迎短文。
// 边界：只负责装配与语言解析，具体文案内容分别放在 zh_CN.ts 与 en.ts，业务组件不在此文件之外硬编码自然语言文案。

import { enMessages, enWelcome } from "./en";
import { zhCnMessages, zhCnWelcome } from "./zh_CN";

export type LanguagePreference = "follow_system" | "zh_CN" | "en";
export type ResolvedLocale = "zh_CN" | "en";

export interface Messages {
  untitledTab: string;
  welcomeTabTitle: string;
  newTabTooltip: string;
  closeTabTooltip: string;
  modeTypeset: string;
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
  errorUnopenedFile: string;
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
  replaceOneTooltip: string;
  replaceAllTooltip: string;
}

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
  return locale === "zh_CN" ? zhCnMessages : enMessages;
}

/// 返回与当前界面语言对应的欢迎引导文档。
export function getWelcomeMarkdown(locale: ResolvedLocale): string {
  return locale === "zh_CN" ? zhCnWelcome : enWelcome;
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
  if (lower.includes("not opened through arolia")) {
    return messages.errorUnopenedFile;
  }
  return text;
}
