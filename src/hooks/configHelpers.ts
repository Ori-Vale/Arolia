// ===============================================================================================
// 应用配置校验与标签基础工具 (hooks/configHelpers)
// ===============================================================================================
// 职责：集中管理标签数据结构、全局配置常量、枚举白名单校验、数值钳制与根节点视觉令牌同步。
// 边界：只包含纯函数与常量定义，不持有 React 状态或发起 IPC 调用。

import type { FileSignature } from "../bridge/files";
import type { AppConfig, AutoSaveDelay, MotionPreset } from "../bridge/settings";
import type { LanguagePreference } from "../localization/composer";
import {
  DEFAULT_PREFERENCES,
  type FontFamilyPreference,
  type LetterSpacingPreference,
  type LineWidthOption,
  type ThemePreference,
  type UserPreferences,
} from "../shell/SettingsDialog";
import type { ResolvedMotion } from "../visual/motion";

export interface TabDocument {
  id: string;
  path: string | null;
  fileName: string;
  pathSegments: string[];
  content: string;
  savedContent: string;
  isWelcome?: boolean;
  isWelcomeEdited?: boolean;
  diskSignature?: FileSignature | null;
  externalStatus?: "conflict" | "deleted" | null;
  externalDiskContent?: string | null;
  externalDiskSignature?: FileSignature | null;
  externalDeletedDismissed?: boolean;
  contentRevision?: number;
  keptModes?: { typeset?: boolean; source?: boolean }; // 内存中保活且内容未过期的编辑模式，不写入磁盘
}

export const MAX_RECENT_FILES = 10; // 最近打开文件上限 (条)
export const MAX_READING_POSITIONS = 50; // 持久化阅读进度上限 (篇)
export const SHORTCUT_DEDUP_MS = 80; // 系统菜单与网页按键兜底的防重窗口 (ms)
export const CONFIG_SAVE_DEBOUNCE_MS = 220; // config.json 防抖写盘延迟 (ms)
export const READING_STATE_SAVE_DEBOUNCE_MS = 600; // state.json 防抖写盘延迟 (ms)
export const EXTERNAL_POLL_INTERVAL_MS = 2000; // 外部文件变动轻量轮询间隔 (ms)
export const EMPTY_SEARCH_QUERY = { query: "", caseSensitive: false } as const;
export const NOOP_CALLBACK = () => {};

const MIN_FONT_SIZE = 12; // 正文字号下限 (px)
const MAX_FONT_SIZE = 22; // 正文字号上限 (px)
const MIN_LINE_HEIGHT = 1.45; // 正文行高倍数下限
const MAX_LINE_HEIGHT = 2.1; // 正文行高倍数上限

export const AUTO_SAVE_DELAY_MS: Record<AutoSaveDelay, number | null> = {
  off: null,
  "1s": 1000,
  "3s": 3000,
  "5s": 5000,
};

export const FONT_FAMILY_VARS: Record<FontFamilyPreference, string> = {
  sans: "var(--font-reading-sans)",
  serif: "var(--font-reading-serif)",
  mono: "var(--font-reading-mono)",
};

export const LETTER_SPACING_VALUES: Record<LetterSpacingPreference, string> = {
  normal: "0em",
  relaxed: "0.025em",
  wide: "0.055em",
};

/// 比较两次磁盘文件元数据签名是否完全一致。
export function signaturesEqual(a: FileSignature | null | undefined, b: FileSignature): boolean {
  if (!a) {
    return false;
  }
  return a.exists === b.exists && a.modifiedMs === b.modifiedMs && a.len === b.len;
}

/// 根据用户偏好与系统深色模式解析实际主题。
export function resolveTheme(pref: ThemePreference, systemDark: boolean): "light" | "dark" {
  if (pref === "light" || pref === "dark") {
    return pref;
  }
  return systemDark ? "dark" : "light";
}

/// 根据用户偏好与系统减弱动态效果设置解析实际动效档位。
export function resolveMotion(preset: MotionPreset, systemReduced: boolean): ResolvedMotion {
  if (preset === "follow_system") {
    return systemReduced ? "reduced" : "standard";
  }
  return preset;
}

/// 把外观、动态效果与排版令牌一次性写入文档根节点，确保首帧显示前样式已落定。
export function applyRootVisuals(
  resolvedTheme: "light" | "dark",
  resolvedMotion: ResolvedMotion,
  prefs: UserPreferences
) {
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  root.dataset.motion = resolvedMotion;
  root.style.setProperty("--reading-font-family", FONT_FAMILY_VARS[prefs.fontFamily]);
  root.style.setProperty("--reading-font-size", `${prefs.fontSize}px`);
  root.style.setProperty("--reading-line-height", String(prefs.lineHeight));
  root.style.setProperty(
    "--reading-letter-spacing",
    LETTER_SPACING_VALUES[prefs.letterSpacing]
  );
  root.style.setProperty("--reading-max-width", `${prefs.lineWidth}px`);
}

/// 构建一个新的未落盘草稿标签或欢迎引导标签。
export function buildUntitledTab(fileName: string, content = "", isWelcome = false): TabDocument {
  return {
    id: crypto.randomUUID(),
    path: null,
    fileName,
    pathSegments: [],
    content,
    savedContent: content,
    isWelcome,
    isWelcomeEdited: false,
  };
}

/// 对最近打开的文件路径去重、剔除空白并按上限裁剪。
export function normalizeRecentList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_RECENT_FILES) {
      break;
    }
  }
  return result;
}

/// 把本地 `config.json` 转成前端偏好对象：对所有枚举执行白名单校验并对数值钳制上下界，防止手改配置文件写入非法 CSS 值。
export function preferencesFromConfig(cfg: AppConfig): UserPreferences {
  const { general, typography, bottomBar } = cfg;

  const validTheme: ThemePreference =
    general.theme === "light" || general.theme === "dark" || general.theme === "follow_system"
      ? general.theme
      : DEFAULT_PREFERENCES.theme;

  const validLanguage: LanguagePreference =
    general.language === "zh_CN" ||
    general.language === "en" ||
    general.language === "follow_system"
      ? general.language
      : DEFAULT_PREFERENCES.language;

  const validMotion: MotionPreset =
    general.motionPreset === "reduced" ||
    general.motionPreset === "standard" ||
    general.motionPreset === "lively" ||
    general.motionPreset === "follow_system"
      ? general.motionPreset
      : DEFAULT_PREFERENCES.motionPreset;

  const validAutoSaveDelay: AutoSaveDelay =
    general.autoSaveDelay === "off" ||
    general.autoSaveDelay === "1s" ||
    general.autoSaveDelay === "3s" ||
    general.autoSaveDelay === "5s"
      ? general.autoSaveDelay
      : DEFAULT_PREFERENCES.autoSaveDelay;

  const validFontFamily: FontFamilyPreference =
    typography.fontFamily === "sans" ||
    typography.fontFamily === "serif" ||
    typography.fontFamily === "mono"
      ? typography.fontFamily
      : DEFAULT_PREFERENCES.fontFamily;

  const validLetterSpacing: LetterSpacingPreference =
    typography.letterSpacing === "normal" ||
    typography.letterSpacing === "relaxed" ||
    typography.letterSpacing === "wide"
      ? typography.letterSpacing
      : DEFAULT_PREFERENCES.letterSpacing;

  const validLineWidth: LineWidthOption =
    typography.lineWidth === 680 || typography.lineWidth === 760 || typography.lineWidth === 860
      ? typography.lineWidth
      : DEFAULT_PREFERENCES.lineWidth;

  const rawFontSize = Number.isFinite(typography.fontSize)
    ? typography.fontSize
    : DEFAULT_PREFERENCES.fontSize;
  const clampedFontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(rawFontSize)));

  const rawLineHeight = Number.isFinite(typography.lineHeight)
    ? typography.lineHeight
    : DEFAULT_PREFERENCES.lineHeight;
  const clampedLineHeight =
    Math.round(Math.min(MAX_LINE_HEIGHT, Math.max(MIN_LINE_HEIGHT, rawLineHeight)) * 100) / 100;

  return {
    theme: validTheme,
    language: validLanguage,
    linkOpenMode:
      general.linkOpenMode === "click" ? "click" : DEFAULT_PREFERENCES.linkOpenMode,
    motionPreset: validMotion,
    quitWhenLastTabCloses:
      general.quitWhenLastTabCloses ?? DEFAULT_PREFERENCES.quitWhenLastTabCloses,
    restoreSession: general.restoreSession ?? DEFAULT_PREFERENCES.restoreSession,
    rememberReadingPosition:
      general.rememberReadingPosition ?? DEFAULT_PREFERENCES.rememberReadingPosition,
    autoSave: general.autoSave ?? DEFAULT_PREFERENCES.autoSave,
    autoSaveDelay: validAutoSaveDelay,
    autoSaveOnBlur: general.autoSaveOnBlur ?? DEFAULT_PREFERENCES.autoSaveOnBlur,
    showLineNumbers: general.showLineNumbers ?? DEFAULT_PREFERENCES.showLineNumbers,
    fontFamily: validFontFamily,
    fontSize: clampedFontSize,
    lineHeight: clampedLineHeight,
    letterSpacing: validLetterSpacing,
    lineWidth: validLineWidth,
    showPathBar: bottomBar.showPathBar ?? DEFAULT_PREFERENCES.showPathBar,
    showCopyPath: bottomBar.showCopyPath ?? DEFAULT_PREFERENCES.showCopyPath,
    showRevealInFinder: bottomBar.showRevealInFinder ?? DEFAULT_PREFERENCES.showRevealInFinder,
    showWordCount: bottomBar.showWordCount ?? DEFAULT_PREFERENCES.showWordCount,
  };
}
