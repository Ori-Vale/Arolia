// ===============================================================================================
// Arolia 页面与文档标签管理 (App)
// ===============================================================================================
// 职责：管理打开的文档标签、编辑模式、文件读写、拖放打开、菜单快捷键与本地配置持久化。
// 边界：颜色和尺寸来自样式文件，界面文字来自词典，欢迎短文来自独立模块。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  MARKDOWN_FILE_PATTERN,
  extractFileName,
  inspectMarkdownFile,
  openMarkdownDialog,
  readMarkdownFile,
  saveMarkdownDialog,
  writeMarkdownFile,
  type FileSignature,
} from "./bridge/files";
import {
  loadAppConfig,
  loadReadingState,
  saveAppConfig,
  saveReadingState,
  type AppConfig,
  type AutoSaveDelay,
  type MotionPreset,
  type ReadingState,
} from "./bridge/settings";
import {
  confirmAppExit,
  hideMainWindow,
  isTauriRuntime,
  listenMenuActions,
  listenOpenFiles,
  listenWindowReopened,
  revealInFinder,
  showMainWindow,
  syncAppMenu,
  takePendingOpenFiles,
  type MenuAction,
} from "./bridge/platform";
import { extractOutline, type OutlineItem } from "./editor/outline";
import type { EditorSearchHandle, SearchMatchSummary } from "./editor/findReplace";
import { TypesetEditor } from "./editor/TypesetEditor";
import { SourceEditor } from "./editor/SourceEditor";
import { analyzeWordCount } from "./editor/wordCount";
import {
  formatErrorDetail,
  getMessages,
  getWelcomeMarkdown,
  resolveLocale,
  type LanguagePreference,
} from "./localization/locale";
import { OutlinePopover } from "./shell/OutlinePopover";
import { PathBar } from "./shell/PathBar";
import {
  DEFAULT_PREFERENCES,
  SettingsDialog,
  type FontFamilyPreference,
  type LetterSpacingPreference,
  type LineWidthOption,
  type ThemePreference,
  type UserPreferences,
} from "./shell/SettingsDialog";
import { TabBar, type EditMode } from "./shell/TabBar";
import { ConflictDiffDialog } from "./shell/ConflictDiffDialog";
import { FindReplaceBar } from "./shell/FindReplaceBar";
import { UnsavedDialog } from "./shell/UnsavedDialog";
import { getMotionDurationMs, useAnimatedPresence, type ResolvedMotion } from "./visual/motion";

interface TabDocument {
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
}

interface ActiveUnsavedPrompt {
  fileName: string;
  multiple: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

const MAX_RECENT_FILES = 10;
const MAX_READING_POSITIONS = 50;
const SHORTCUT_DEDUP_MS = 80;
const CONFIG_SAVE_DEBOUNCE_MS = 220;
const READING_STATE_SAVE_DEBOUNCE_MS = 600;
const EXTERNAL_POLL_INTERVAL_MS = 2000;
const EMPTY_SEARCH_QUERY = { query: "", caseSensitive: false } as const;
const NOOP_CALLBACK = () => {};

const AUTO_SAVE_DELAY_MS: Record<AutoSaveDelay, number | null> = {
  off: null,
  "1s": 1000,
  "3s": 3000,
  "5s": 5000,
};

function signaturesEqual(a: FileSignature | null | undefined, b: FileSignature): boolean {
  if (!a) {
    return false;
  }
  return a.exists === b.exists && a.modifiedMs === b.modifiedMs && a.len === b.len;
}

const FONT_FAMILY_VARS: Record<FontFamilyPreference, string> = {
  sans: "var(--font-reading-sans)",
  serif: "var(--font-reading-serif)",
  mono: "var(--font-reading-mono)",
};

const LETTER_SPACING_VALUES: Record<LetterSpacingPreference, string> = {
  normal: "0em",
  relaxed: "0.025em",
  wide: "0.055em",
};

function resolveTheme(pref: ThemePreference, systemDark: boolean): "light" | "dark" {
  if (pref === "light" || pref === "dark") {
    return pref;
  }
  return systemDark ? "dark" : "light";
}

function resolveMotion(
  preset: MotionPreset,
  systemReduced: boolean
): ResolvedMotion {
  if (preset === "follow_system") {
    return systemReduced ? "reduced" : "standard";
  }
  return preset;
}

/// 把外观、动态效果与排版令牌一次性写入文档根节点，确保首帧显示前样式已落定。
function applyRootVisuals(
  resolvedTheme: "light" | "dark",
  resolvedMotion: "reduced" | "standard" | "lively",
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

function buildUntitledTab(fileName: string, content = "", isWelcome = false): TabDocument {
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

function normalizeRecentList(items: string[]): string[] {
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

function preferencesFromConfig(cfg: AppConfig): UserPreferences {
  const { general, typography, bottomBar } = cfg;
  const validLineWidth: LineWidthOption =
    typography.lineWidth === 680 || typography.lineWidth === 760 || typography.lineWidth === 860
      ? typography.lineWidth
      : DEFAULT_PREFERENCES.lineWidth;

  const validMotion: MotionPreset =
    general.motionPreset === "reduced" ||
    general.motionPreset === "standard" ||
    general.motionPreset === "lively"
      ? general.motionPreset
      : DEFAULT_PREFERENCES.motionPreset;

  const validAutoSaveDelay: AutoSaveDelay =
    general.autoSaveDelay === "off" ||
    general.autoSaveDelay === "1s" ||
    general.autoSaveDelay === "3s" ||
    general.autoSaveDelay === "5s"
      ? general.autoSaveDelay
      : DEFAULT_PREFERENCES.autoSaveDelay;

  return {
    theme: (general.theme as ThemePreference) ?? DEFAULT_PREFERENCES.theme,
    language: (general.language as LanguagePreference) ?? DEFAULT_PREFERENCES.language,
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
    fontFamily: (typography.fontFamily as FontFamilyPreference) ?? DEFAULT_PREFERENCES.fontFamily,
    fontSize: Math.max(12, typography.fontSize || DEFAULT_PREFERENCES.fontSize),
    lineHeight: typography.lineHeight || DEFAULT_PREFERENCES.lineHeight,
    letterSpacing:
      (typography.letterSpacing as LetterSpacingPreference) ?? DEFAULT_PREFERENCES.letterSpacing,
    lineWidth: validLineWidth,
    showPathBar: bottomBar.showPathBar ?? DEFAULT_PREFERENCES.showPathBar,
    showCopyPath: bottomBar.showCopyPath ?? DEFAULT_PREFERENCES.showCopyPath,
    showRevealInFinder: bottomBar.showRevealInFinder ?? DEFAULT_PREFERENCES.showRevealInFinder,
    showWordCount: bottomBar.showWordCount ?? DEFAULT_PREFERENCES.showWordCount,
  };
}

export function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [configReady, setConfigReady] = useState<boolean>(() => !isTauriRuntime());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const locale = useMemo(() => resolveLocale(preferences.language), [preferences.language]);
  const messages = useMemo(() => getMessages(locale), [locale]);
  const welcomeMarkdown = useMemo(() => getWelcomeMarkdown(locale), [locale]);
  const resolvedTheme = resolveTheme(preferences.theme, systemDark);
  const resolvedMotion = resolveMotion(preferences.motionPreset, systemReducedMotion);

  const [tabs, setTabs] = useState<TabDocument[]>(() => [
    buildUntitledTab(messages.welcomeTabTitle, "", true),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [editMode, setEditMode] = useState<EditMode>("typeset");
  const [isScrolled, setIsScrolled] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [activeHeadingIndex, setActiveHeadingIndex] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [conflictDiffTabId, setConflictDiffTabId] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [replaceExpanded, setReplaceExpanded] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findSummary, setFindSummary] = useState<SearchMatchSummary>({ total: 0, activeIndex: -1 });
  const [findFocusSeq, setFindFocusSeq] = useState(0);
  const [findFocusTarget, setFindFocusTarget] = useState<"find" | "replace">("find");
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);
  const [pendingExitMode, setPendingExitMode] = useState<
    "quit" | "close_window" | "close_window_quit" | null
  >(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [closingTabIds, setClosingTabIds] = useState<string[]>([]);
  const [recentFiles, setRecentFiles] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [scrollToHeading, setScrollToHeading] = useState<{
    headingIndex: number;
    seq: number;
  } | null>(null);
  const [scrollToLine, setScrollToLine] = useState<{ line: number; seq: number } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const configSaveTimerRef = useRef<number | null>(null);
  const readingStateSaveTimerRef = useRef<number | null>(null);
  const readingStateDirtyRef = useRef(false);
  const sessionScrollRatiosRef = useRef<Map<string, number>>(new Map());
  // 持久化阅读进度按 MRU 顺序存放：最旧在前、最新在后，序列化时反转写入 `state.json`
  const persistedScrollRatiosRef = useRef<Map<string, number>>(new Map());
  const themeSwitchTimerRef = useRef<number | null>(null);
  const prevThemeStateRef = useRef<{
    pref: ThemePreference;
    resolved: "light" | "dark";
  } | null>(null);
  const closingTabIdsRef = useRef<string[]>([]);
  closingTabIdsRef.current = closingTabIds;
  const closingTimersRef = useRef<Map<string, number>>(new Map());
  const lastUnsavedPromptRef = useRef<ActiveUnsavedPrompt | null>(null);
  const windowHiddenRef = useRef(false);
  const scrollSeqRef = useRef(0);
  const configHydratedRef = useRef(!isTauriRuntime());
  const lastMenuDispatchRef = useRef<{ action: MenuAction; at: number } | null>(null);
  const savingTabIdsRef = useRef<Set<string>>(new Set());
  const checkingExternalRef = useRef(false);
  const tabsRef = useRef<TabDocument[]>(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef<string>(activeTabId);
  activeTabIdRef.current = activeTabId;
  const editorSearchHandleRef = useRef<EditorSearchHandle | null>(null);
  const lastExternalBannerRef = useRef<{
    tab: TabDocument;
    status: "conflict" | "deleted";
  } | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2200);
  }, []);

  // 选择“跟随系统”时，系统切换深浅外观或减弱动态效果后同步更新页面
  useEffect(() => {
    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const darkListener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    const motionListener = (event: MediaQueryListEvent) => setSystemReducedMotion(event.matches);
    darkQuery.addEventListener("change", darkListener);
    motionQuery.addEventListener("change", motionListener);
    return () => {
      darkQuery.removeEventListener("change", darkListener);
      motionQuery.removeEventListener("change", motionListener);
    };
  }, []);

  // 卸载时清理尚未结束的提示、配置防抖、外观渐变与标签关闭计时器
  useEffect(() => {
    const timers = closingTimersRef.current;
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (configSaveTimerRef.current !== null) {
        window.clearTimeout(configSaveTimerRef.current);
      }
      if (themeSwitchTimerRef.current !== null) {
        window.clearTimeout(themeSwitchTimerRef.current);
      }
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  // 把外观、动态效果与排版令牌实时同步到页面根节点；手动切明暗外观时叠加受控颜色淡变
  useEffect(() => {
    const root = document.documentElement;
    const prevTheme = prevThemeStateRef.current;
    const shouldCrossFade =
      configReady &&
      prevTheme !== null &&
      prevTheme.pref !== preferences.theme &&
      prevTheme.resolved !== resolvedTheme &&
      resolvedMotion !== "reduced";

    if (shouldCrossFade) {
      if (themeSwitchTimerRef.current !== null) {
        window.clearTimeout(themeSwitchTimerRef.current);
      }
      root.dataset.themeSwitching = "true";
      // 先提交过渡属性再翻写主题变量，确保 WebKit 在单帧内触发颜色交叉淡变
      void root.offsetHeight;
      applyRootVisuals(resolvedTheme, resolvedMotion, preferences);
      themeSwitchTimerRef.current = window.setTimeout(() => {
        delete document.documentElement.dataset.themeSwitching;
        themeSwitchTimerRef.current = null;
      }, getMotionDurationMs(resolvedMotion, "panel") + 40);
    } else {
      applyRootVisuals(resolvedTheme, resolvedMotion, preferences);
    }

    if (configReady) {
      prevThemeStateRef.current = {
        pref: preferences.theme,
        resolved: resolvedTheme,
      };
    }
  }, [
    configReady,
    resolvedTheme,
    resolvedMotion,
    preferences,
  ]);

  // 首帧配置应用并完成首次布局绘制后，再安全显示主窗口，消除启动字号闪跳
  useEffect(() => {
    if (!configReady || !isTauriRuntime()) {
      return;
    }
    let cancelled = false;
    let rafInner = 0;
    const rafOuter = window.requestAnimationFrame(() => {
      rafInner = window.requestAnimationFrame(() => {
        if (!cancelled) {
          void showMainWindow().catch(() => {});
        }
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafOuter);
      if (rafInner !== 0) {
        window.cancelAnimationFrame(rafInner);
      }
    };
  }, [configReady]);

  // 界面语言变化时实时同步 macOS / 系统原生菜单栏
  useEffect(() => {
    if (!configReady) {
      return;
    }
    void syncAppMenu(locale).catch(() => {});
  }, [configReady, locale]);

  // 启动时注册外部打开监听并读取 `config.json`，按方案 A 合并恢复标签与冷启动访达传入的文档
  useEffect(() => {
    if (!isTauriRuntime()) {
      return;
    }
    let active = true;
    let hydratingStartup = true;
    const lateLiveOpenPaths: string[] = [];
    let unlistenOpenFiles: (() => void) | undefined;

    void (async () => {
      try {
        // 先挂载实时推送监听，再领走冷启动暂存队列；若首屏标签尚未组装完则先暂存，避免与 setTabs 相互覆盖
        const stopOpenListener = await listenOpenFiles((paths) => {
          windowHiddenRef.current = false;
          const uniquePaths = Array.from(new Set(paths));
          if (hydratingStartup) {
            for (const filePath of uniquePaths) {
              if (!lateLiveOpenPaths.includes(filePath)) {
                lateLiveOpenPaths.push(filePath);
              }
            }
            return;
          }
          void (async () => {
            for (const filePath of uniquePaths) {
              await openDocumentByPathRef.current(filePath);
            }
          })();
        });
        if (!active) {
          stopOpenListener();
          return;
        }
        unlistenOpenFiles = stopOpenListener;

        const [cfg, readingState] = await Promise.all([
          loadAppConfig(),
          loadReadingState().catch(() => null),
        ]);
        if (!active) {
          return;
        }
        if (readingState) {
          const restoredMap = new Map<string, number>();
          for (let i = readingState.readingPositions.length - 1; i >= 0; i -= 1) {
            const entry = readingState.readingPositions[i];
            if (entry.path && Number.isFinite(entry.ratio)) {
              restoredMap.delete(entry.path);
              restoredMap.set(entry.path, Math.max(0, Math.min(1, entry.ratio)));
            }
          }
          persistedScrollRatiosRef.current = restoredMap;
        }

        const loadedPrefs = cfg ? preferencesFromConfig(cfg) : DEFAULT_PREFERENCES;
        const startupMessages = getMessages(resolveLocale(loadedPrefs.language));
        if (cfg) {
          const sysDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
          const sysReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          applyRootVisuals(
            resolveTheme(loadedPrefs.theme, sysDark),
            resolveMotion(loadedPrefs.motionPreset, sysReduced),
            loadedPrefs
          );
          setPreferences(loadedPrefs);
          setEditMode(cfg.session.editMode === "source" ? "source" : "typeset");
          setOutlineOpen(Boolean(cfg.session.outlineOpen));
        }

        const initialTabs: TabDocument[] = [];
        let restoredActiveId: string | null = null;
        if (cfg && loadedPrefs.restoreSession && cfg.session.lastOpenFiles.length > 0) {
          for (const filePath of cfg.session.lastOpenFiles) {
            try {
              const doc = await readMarkdownFile(filePath);
              const restoredTab: TabDocument = {
                id: crypto.randomUUID(),
                path: doc.path,
                fileName: doc.fileName,
                pathSegments: doc.pathSegments,
                content: doc.content,
                savedContent: doc.content,
                diskSignature: { exists: true, modifiedMs: doc.modifiedMs, len: doc.len },
              };
              initialTabs.push(restoredTab);
              if (doc.path === cfg.session.lastActiveFile) {
                restoredActiveId = restoredTab.id;
              }
            } catch {
              // 已被移动或删除的文件安静跳过，不阻断启动
            }
          }
        }

        let externalActiveId: string | null = null;
        const openedRecentPaths: string[] = [];
        const appendExternalPaths = async (paths: string[]) => {
          for (const filePath of paths) {
            try {
              const doc = await readMarkdownFile(filePath);
              const existing = initialTabs.find((tab) => tab.path === doc.path);
              if (existing) {
                externalActiveId = existing.id;
                continue;
              }
              const nextTab: TabDocument = {
                id: crypto.randomUUID(),
                path: doc.path,
                fileName: doc.fileName,
                pathSegments: doc.pathSegments,
                content: doc.content,
                savedContent: doc.content,
                diskSignature: { exists: true, modifiedMs: doc.modifiedMs, len: doc.len },
              };
              initialTabs.push(nextTab);
              externalActiveId = nextTab.id;
              openedRecentPaths.push(doc.path);
            } catch (err) {
              if (active) {
                showToast(
                  `${startupMessages.readErrorPrefix}${formatErrorDetail(err, startupMessages)}`
                );
              }
            }
          }
        };

        const pendingPaths = await takePendingOpenFiles();
        await appendExternalPaths(pendingPaths);
        // 在无 await 的同步提交前彻底排干首屏装配期间到达的实时打开事件，避免与已恢复标签重复
        while (lateLiveOpenPaths.length > 0) {
          const drained = Array.from(new Set(lateLiveOpenPaths.splice(0, lateLiveOpenPaths.length)));
          await appendExternalPaths(drained);
        }

        if (!active) {
          return;
        }
        hydratingStartup = false;
        setRecentFiles(
          normalizeRecentList([
            ...openedRecentPaths.reverse(),
            ...(cfg?.session.recentFiles ?? []),
          ])
        );
        if (initialTabs.length > 0) {
          setTabs(initialTabs);
          setActiveTabId(externalActiveId ?? restoredActiveId ?? initialTabs[0].id);
        }
      } catch {
        // 配置读取异常时仍领走冷启动待打开路径与期间到达的实时事件，确保外部传入文档不丢失
        const fallbackPending = await takePendingOpenFiles().catch(() => []);
        const fallbackAll = Array.from(
          new Set([
            ...fallbackPending,
            ...lateLiveOpenPaths.splice(0, lateLiveOpenPaths.length),
          ])
        );
        hydratingStartup = false;
        if (active && fallbackAll.length > 0) {
          windowHiddenRef.current = false;
          for (const filePath of fallbackAll) {
            if (!active) {
              break;
            }
            await openDocumentByPathRef.current(filePath);
          }
        }
      } finally {
        if (active) {
          configHydratedRef.current = true;
          setConfigReady(true);
        }
      }
    })();

    return () => {
      active = false;
      unlistenOpenFiles?.();
    };
  }, [showToast]);

  const activeTab = useMemo(
    () =>
      tabs.find((tab) => tab.id === activeTabId && !closingTabIds.includes(tab.id)) ??
      tabs.find((tab) => !closingTabIds.includes(tab.id)) ??
      tabs[0],
    [tabs, activeTabId, closingTabIds]
  );

  // 未试写过的欢迎页内容在渲染期同步由当前语言派生，避免切换语言时内容滞后一拍
  const activeContent =
    activeTab.isWelcome && !activeTab.isWelcomeEdited ? welcomeMarkdown : activeTab.content;

  // 构建待落盘的分组 AppConfig 快照（窗口几何在 Rust 侧自动合并）
  const buildConfigSnapshot = useCallback((): AppConfig => {
    return {
      window: { width: 1360, height: 880, x: null, y: null },
      general: {
        theme: preferences.theme,
        language: preferences.language,
        linkOpenMode: preferences.linkOpenMode,
        motionPreset: preferences.motionPreset,
        quitWhenLastTabCloses: preferences.quitWhenLastTabCloses,
        restoreSession: preferences.restoreSession,
        rememberReadingPosition: preferences.rememberReadingPosition,
        autoSave: preferences.autoSave,
        autoSaveDelay: preferences.autoSaveDelay,
        autoSaveOnBlur: preferences.autoSaveOnBlur,
        showLineNumbers: preferences.showLineNumbers,
      },
      typography: {
        fontFamily: preferences.fontFamily,
        fontSize: preferences.fontSize,
        lineHeight: preferences.lineHeight,
        letterSpacing: preferences.letterSpacing,
        lineWidth: preferences.lineWidth,
      },
      bottomBar: {
        showPathBar: preferences.showPathBar,
        showCopyPath: preferences.showCopyPath,
        showRevealInFinder: preferences.showRevealInFinder,
        showWordCount: preferences.showWordCount,
      },
      session: {
        editMode,
        outlineOpen,
        lastOpenFiles: tabs
          .filter((tab) => tab.path !== null && !closingTabIds.includes(tab.id))
          .map((tab) => tab.path as string),
        lastActiveFile: activeTab?.path ?? null,
        recentFiles: normalizeRecentList(recentFiles),
      },
    };
  }, [activeTab?.path, closingTabIds, editMode, outlineOpen, preferences, recentFiles, tabs]);

  const clearPendingConfigSave = useCallback(() => {
    if (configSaveTimerRef.current !== null) {
      window.clearTimeout(configSaveTimerRef.current);
      configSaveTimerRef.current = null;
    }
  }, []);

  const clearPendingReadingStateSave = useCallback(() => {
    if (readingStateSaveTimerRef.current !== null) {
      window.clearTimeout(readingStateSaveTimerRef.current);
      readingStateSaveTimerRef.current = null;
    }
  }, []);

  const buildReadingStateSnapshot = useCallback((): ReadingState => {
    const entries = Array.from(persistedScrollRatiosRef.current.entries())
      .reverse()
      .slice(0, MAX_READING_POSITIONS)
      .map(([path, ratio]) => ({ path, ratio }));
    return { readingPositions: entries };
  }, []);

  const flushReadingStateSave = useCallback(async () => {
    clearPendingReadingStateSave();
    if (!isTauriRuntime() || !configHydratedRef.current || !readingStateDirtyRef.current) {
      return;
    }
    readingStateDirtyRef.current = false;
    await saveReadingState(buildReadingStateSnapshot()).catch(() => {});
  }, [buildReadingStateSnapshot, clearPendingReadingStateSave]);

  const setPersistedReadingRatio = useCallback(
    (filePath: string, ratio: number) => {
      const normalized = Math.round(Math.max(0, Math.min(1, ratio)) * 10_000) / 10_000;
      const map = persistedScrollRatiosRef.current;
      map.delete(filePath);
      map.set(filePath, normalized);
      while (map.size > MAX_READING_POSITIONS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        map.delete(oldestKey);
      }
      if (!isTauriRuntime() || !configHydratedRef.current) {
        return;
      }
      readingStateDirtyRef.current = true;
      clearPendingReadingStateSave();
      readingStateSaveTimerRef.current = window.setTimeout(() => {
        readingStateSaveTimerRef.current = null;
        if (!readingStateDirtyRef.current) {
          return;
        }
        readingStateDirtyRef.current = false;
        void saveReadingState(buildReadingStateSnapshot()).catch(() => {});
      }, READING_STATE_SAVE_DEBOUNCE_MS);
    },
    [buildReadingStateSnapshot, clearPendingReadingStateSave]
  );

  const handleScrollRatioChange = useCallback(
    (tabId: string, filePath: string | null, ratio: number) => {
      sessionScrollRatiosRef.current.set(tabId, ratio);
      if (filePath && preferences.rememberReadingPosition) {
        setPersistedReadingRatio(filePath, ratio);
      }
    },
    [preferences.rememberReadingPosition, setPersistedReadingRatio]
  );

  const getInitialScrollRatio = useCallback(
    (tab: TabDocument): number => {
      const sessionRatio = sessionScrollRatiosRef.current.get(tab.id);
      if (sessionRatio !== undefined) {
        return sessionRatio;
      }
      if (tab.path && preferences.rememberReadingPosition) {
        return persistedScrollRatiosRef.current.get(tab.path) ?? 0;
      }
      return 0;
    },
    [preferences.rememberReadingPosition]
  );

  const handleReorderTabs = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) {
      return;
    }
    setTabs((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  // 防抖写入本地 `config.json`
  useEffect(() => {
    if (!isTauriRuntime() || !configHydratedRef.current) {
      return;
    }
    clearPendingConfigSave();
    configSaveTimerRef.current = window.setTimeout(() => {
      configSaveTimerRef.current = null;
      void saveAppConfig(buildConfigSnapshot()).catch(() => {});
    }, CONFIG_SAVE_DEBOUNCE_MS);
    return clearPendingConfigSave;
  }, [buildConfigSnapshot, clearPendingConfigSave]);

  // 切换编辑模式时重置滚动状态与大纲高亮；切换标签由保活编辑器主动同步状态
  useEffect(() => {
    setIsScrolled(false);
    setActiveHeadingIndex(null);
  }, [editMode]);

  useEffect(() => {
    if (!findOpen || !findQuery) {
      setFindSummary((prev) =>
        prev.total === 0 && prev.activeIndex === -1 ? prev : { total: 0, activeIndex: -1 }
      );
    }
  }, [activeTab.id, findOpen, findQuery]);

  const outlineItems = useMemo(() => extractOutline(activeContent), [activeContent]);

  const activeWordStats = useMemo(() => analyzeWordCount(activeContent), [activeContent]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateTabContent = useCallback((tabId: string, nextContent: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              content: nextContent,
              isWelcomeEdited: tab.isWelcome ? true : tab.isWelcomeEdited,
            }
          : tab
      )
    );
  }, []);

  const recordRecentFile = useCallback((filePath: string) => {
    setRecentFiles((prev) => normalizeRecentList([filePath, ...prev]));
  }, []);

  const revealWindowIfHidden = useCallback(() => {
    if (!windowHiddenRef.current) {
      return;
    }
    windowHiddenRef.current = false;
    // 隐藏窗口下 rAF 可能被 WebKit 节流，直接走异步显窗命令避免死锁
    void showMainWindow().catch(() => {});
  }, []);

  const handleNewTab = useCallback(() => {
    const wasHidden = windowHiddenRef.current;
    const fresh = buildUntitledTab(messages.untitledTab, "");
    setTabs((prev) => (wasHidden ? [fresh] : [...prev, fresh]));
    setActiveTabId(fresh.id);
    revealWindowIfHidden();
  }, [messages.untitledTab, revealWindowIfHidden]);

  /// 打开或切换到欢迎页（已有欢迎标签时直接激活，不重复堆叠多个欢迎页）。
  const handleShowWelcome = useCallback(() => {
    const existingWelcome = tabs.find(
      (tab) => tab.isWelcome && !closingTabIdsRef.current.includes(tab.id)
    );
    if (existingWelcome) {
      setActiveTabId(existingWelcome.id);
      revealWindowIfHidden();
      return;
    }
    const wasHidden = windowHiddenRef.current;
    const welcome = buildUntitledTab(messages.welcomeTabTitle, "", true);
    setTabs((prev) => {
      if (
        wasHidden ||
        (prev.length === 1 && !prev[0].isWelcome && prev[0].path === null && prev[0].content === "")
      ) {
        return [welcome];
      }
      return [...prev, welcome];
    });
    setActiveTabId(welcome.id);
    revealWindowIfHidden();
  }, [messages.welcomeTabTitle, revealWindowIfHidden, tabs]);

  /// 按路径打开一个 Markdown 文档：已在标签中则直接切换过去，否则读取并新建标签。
  const openDocumentByPath = useCallback(
    async (filePath: string) => {
      try {
        const existing = tabs.find(
          (tab) => tab.path === filePath && !closingTabIdsRef.current.includes(tab.id)
        );
        if (existing) {
          setActiveTabId(existing.id);
          return;
        }
        const loaded = await readMarkdownFile(filePath);
        const sameLoaded = tabs.find(
          (tab) => tab.path === loaded.path && !closingTabIdsRef.current.includes(tab.id)
        );
        if (sameLoaded) {
          setActiveTabId(sameLoaded.id);
          return;
        }
        const nextTab: TabDocument = {
          id: crypto.randomUUID(),
          path: loaded.path,
          fileName: loaded.fileName,
          pathSegments: loaded.pathSegments,
          content: loaded.content,
          savedContent: loaded.content,
          diskSignature: { exists: true, modifiedMs: loaded.modifiedMs, len: loaded.len },
        };
        setTabs((prev) => {
          // 若当前仅有一个未试写过的欢迎页或未输入过内容的空白页，打开首个真实文档时自动让位替换
          if (
            prev.length === 1 &&
            ((prev[0].isWelcome && !prev[0].isWelcomeEdited) ||
              (!prev[0].isWelcome && prev[0].path === null && prev[0].content === ""))
          ) {
            return [nextTab];
          }
          return [...prev, nextTab];
        });
        setActiveTabId(nextTab.id);
        recordRecentFile(loaded.path);
      } catch (err) {
        showToast(`${messages.readErrorPrefix}${formatErrorDetail(err, messages)}`);
      }
    },
    [messages, recordRecentFile, showToast, tabs]
  );

  const openDocumentByPathRef = useRef(openDocumentByPath);
  openDocumentByPathRef.current = openDocumentByPath;

  const handleOpenFiles = useCallback(async () => {
    try {
      const selectedPaths = await openMarkdownDialog();
      if (selectedPaths.length === 0) {
        return;
      }
      for (const filePath of selectedPaths) {
        await openDocumentByPath(filePath);
      }
      revealWindowIfHidden();
    } catch (err) {
      showToast(`${messages.readErrorPrefix}${formatErrorDetail(err, messages)}`);
    }
  }, [messages, openDocumentByPath, revealWindowIfHidden, showToast]);

  const saveTab = useCallback(
    async (
      tab: TabDocument,
      forceSaveAs = false,
      options?: { silent?: boolean }
    ): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const contentToSave =
        tab.isWelcome && !tab.isWelcomeEdited ? welcomeMarkdown : tab.content;
      savingTabIdsRef.current.add(tab.id);
      try {
        let targetPath = forceSaveAs ? null : tab.path;
        if (!targetPath) {
          targetPath = await saveMarkdownDialog(
            tab.isWelcome ? messages.untitledTab : tab.fileName
          );
          if (!targetPath) {
            return false;
          }
        }

        const writtenSig = await writeMarkdownFile(targetPath, contentToSave);
        const needsMetadataReload = forceSaveAs || tab.path === null;
        const reloaded = needsMetadataReload
          ? await readMarkdownFile(targetPath).catch(() => null)
          : null;
        const resolvedPath = reloaded?.path ?? targetPath;
        const nextName = reloaded?.fileName ?? extractFileName(targetPath);
        const nextSegments = reloaded?.pathSegments ?? tab.pathSegments;
        const nextSig: FileSignature = reloaded
          ? { exists: true, modifiedMs: reloaded.modifiedMs, len: reloaded.len }
          : writtenSig;

        setTabs((prev) =>
          prev.map((item) =>
            item.id === tab.id
              ? {
                  ...item,
                  path: resolvedPath,
                  fileName: nextName,
                  pathSegments: nextSegments,
                  // 写盘期间如果用户继续输入，保留实时正文，仅推进 savedContent 快照
                  content:
                    item.isWelcome && !item.isWelcomeEdited ? contentToSave : item.content,
                  savedContent: contentToSave,
                  isWelcome: false,
                  isWelcomeEdited: false,
                  diskSignature: nextSig,
                  externalStatus: null,
                  externalDiskContent: null,
                  externalDiskSignature: null,
                  externalDeletedDismissed: false,
                }
              : item
          )
        );
        if (conflictDiffTabId === tab.id) {
          setConflictDiffTabId(null);
        }
        recordRecentFile(resolvedPath);
        const sessionRatio = sessionScrollRatiosRef.current.get(tab.id);
        if (sessionRatio !== undefined && preferences.rememberReadingPosition) {
          setPersistedReadingRatio(resolvedPath, sessionRatio);
        }
        if (!silent) {
          showToast(messages.savedToast);
        }
        return true;
      } catch (err) {
        showToast(`${messages.saveErrorPrefix}${formatErrorDetail(err, messages)}`);
        return false;
      } finally {
        savingTabIdsRef.current.delete(tab.id);
      }
    },
    [
      conflictDiffTabId,
      messages,
      preferences.rememberReadingPosition,
      recordRecentFile,
      setPersistedReadingRatio,
      showToast,
      welcomeMarkdown,
    ]
  );

  const saveTabRef = useRef(saveTab);
  saveTabRef.current = saveTab;

  /// 对满足条件的已落盘脏标签执行静默自动保存（存在外部冲突或删除状态时绝不自动覆写）。
  const triggerAutoSaveForTab = useCallback((tab: TabDocument | undefined) => {
    if (
      !tab ||
      !tab.path ||
      tab.isWelcome ||
      tab.externalStatus ||
      tab.externalDeletedDismissed ||
      tab.content === tab.savedContent ||
      savingTabIdsRef.current.has(tab.id) ||
      closingTabIdsRef.current.includes(tab.id)
    ) {
      return;
    }
    void saveTabRef.current(tab, false, { silent: true });
  }, []);

  const handleSelectTab = useCallback(
    (nextTabId: string) => {
      if (nextTabId === activeTabIdRef.current) {
        return;
      }
      if (preferences.autoSave && preferences.autoSaveOnBlur) {
        const current = tabsRef.current.find((tab) => tab.id === activeTabIdRef.current);
        triggerAutoSaveForTab(current);
      }
      setActiveTabId(nextTabId);
    },
    [preferences.autoSave, preferences.autoSaveOnBlur, triggerAutoSaveForTab]
  );

  /// 停笔后自动保存：仅在开启自动保存且停笔档位非「关闭」时为当前真实文档启动防抖写盘。
  useEffect(() => {
    if (!isTauriRuntime() || !configHydratedRef.current || !preferences.autoSave) {
      return;
    }
    const delayMs = AUTO_SAVE_DELAY_MS[preferences.autoSaveDelay];
    if (delayMs === null) {
      return;
    }
    if (
      !activeTab.path ||
      activeTab.isWelcome ||
      activeTab.externalStatus ||
      activeTab.externalDeletedDismissed ||
      activeTab.content === activeTab.savedContent
    ) {
      return;
    }
    const targetTabId = activeTab.id;
    const timer = window.setTimeout(() => {
      const latest = tabsRef.current.find((item) => item.id === targetTabId);
      triggerAutoSaveForTab(latest);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    activeTab.content,
    activeTab.externalDeletedDismissed,
    activeTab.externalStatus,
    activeTab.id,
    activeTab.isWelcome,
    activeTab.path,
    activeTab.savedContent,
    preferences.autoSave,
    preferences.autoSaveDelay,
    triggerAutoSaveForTab,
  ]);

  /// 窗口失焦时若开启「切换标签或失焦时保存」，静默落盘全部符合条件的脏文档。
  useEffect(() => {
    if (!isTauriRuntime() || !preferences.autoSave || !preferences.autoSaveOnBlur) {
      return;
    }
    const handleWindowBlur = () => {
      for (const tab of tabsRef.current) {
        triggerAutoSaveForTab(tab);
      }
    };
    window.addEventListener("blur", handleWindowBlur);
    return () => window.removeEventListener("blur", handleWindowBlur);
  }, [preferences.autoSave, preferences.autoSaveOnBlur, triggerAutoSaveForTab]);

  /// 检查指定真实文档在磁盘上是否被外部修改或删除。
  const checkTabExternalChange = useCallback(async (tabId: string) => {
    if (!isTauriRuntime() || windowHiddenRef.current || checkingExternalRef.current) {
      return;
    }
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab || !tab.path || tab.isWelcome || savingTabIdsRef.current.has(tab.id)) {
      return;
    }
    checkingExternalRef.current = true;
    try {
      const sig = await inspectMarkdownFile(tab.path);
      const latest = tabsRef.current.find((item) => item.id === tabId);
      if (!latest || !latest.path || savingTabIdsRef.current.has(tabId)) {
        return;
      }
      if (!sig.exists) {
        if (latest.externalDeletedDismissed) {
          return;
        }
        if (latest.externalStatus !== "deleted") {
          setTabs((prev) =>
            prev.map((item) =>
              item.id === tabId
                ? {
                    ...item,
                    diskSignature: sig,
                    externalStatus: "deleted",
                    externalDiskContent: null,
                    externalDiskSignature: null,
                  }
                : item
            )
          );
        }
        return;
      }

      if (
        signaturesEqual(latest.diskSignature, sig) &&
        latest.externalStatus !== "deleted" &&
        !latest.externalDeletedDismissed
      ) {
        return;
      }

      const diskDoc = await readMarkdownFile(latest.path).catch(() => null);
      if (!diskDoc) {
        return;
      }
      const freshSig: FileSignature = {
        exists: true,
        modifiedMs: diskDoc.modifiedMs,
        len: diskDoc.len,
      };
      const current = tabsRef.current.find((item) => item.id === tabId);
      if (!current || savingTabIdsRef.current.has(tabId)) {
        return;
      }

      if (diskDoc.content === current.content) {
        setTabs((prev) =>
          prev.map((item) =>
            item.id === tabId
              ? {
                  ...item,
                  savedContent: diskDoc.content,
                  diskSignature: freshSig,
                  externalStatus: null,
                  externalDiskContent: null,
                  externalDiskSignature: null,
                  externalDeletedDismissed: false,
                }
              : item
          )
        );
        return;
      }

      // 本地无未保存修改时静默热刷新，并沿用会话滚动比例保住阅读位置
      if (current.content === current.savedContent) {
        setTabs((prev) =>
          prev.map((item) =>
            item.id === tabId
              ? {
                  ...item,
                  content: diskDoc.content,
                  savedContent: diskDoc.content,
                  diskSignature: freshSig,
                  externalStatus: null,
                  externalDiskContent: null,
                  externalDiskSignature: null,
                  externalDeletedDismissed: false,
                  contentRevision: (item.contentRevision ?? 0) + 1,
                }
              : item
          )
        );
        return;
      }

      // 两端均有改动：绝不静默覆盖，标记冲突供用户查看差异后抉择
      setTabs((prev) =>
        prev.map((item) =>
          item.id === tabId
            ? {
                ...item,
                diskSignature: freshSig,
                externalStatus: "conflict",
                externalDiskContent: diskDoc.content,
                externalDiskSignature: freshSig,
                externalDeletedDismissed: false,
              }
            : item
        )
      );
    } finally {
      checkingExternalRef.current = false;
    }
  }, []);

  // 切标签、窗口回焦与 2 秒轻量轮询共同驱动外部改动检测
  useEffect(() => {
    if (!isTauriRuntime() || !configReady) {
      return;
    }
    void checkTabExternalChange(activeTab.id);

    const handleFocus = () => {
      void checkTabExternalChange(activeTabIdRef.current);
    };
    window.addEventListener("focus", handleFocus);
    const interval = window.setInterval(() => {
      void checkTabExternalChange(activeTabIdRef.current);
    }, EXTERNAL_POLL_INTERVAL_MS);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.clearInterval(interval);
    };
  }, [activeTab.id, checkTabExternalChange, configReady]);

  const handleReloadFromDisk = useCallback(
    async (tab: TabDocument) => {
      if (!tab.path) {
        return;
      }
      try {
        const diskDoc =
          tab.externalDiskContent !== null && tab.externalDiskContent !== undefined
            ? {
                content: tab.externalDiskContent,
                sig: tab.externalDiskSignature ?? tab.diskSignature ?? null,
              }
            : await readMarkdownFile(tab.path).then((doc) => ({
                content: doc.content,
                sig: { exists: true, modifiedMs: doc.modifiedMs, len: doc.len } as FileSignature,
              }));
        setTabs((prev) =>
          prev.map((item) =>
            item.id === tab.id
              ? {
                  ...item,
                  content: diskDoc.content,
                  savedContent: diskDoc.content,
                  diskSignature: diskDoc.sig,
                  externalStatus: null,
                  externalDiskContent: null,
                  externalDiskSignature: null,
                  externalDeletedDismissed: false,
                  contentRevision: (item.contentRevision ?? 0) + 1,
                }
              : item
          )
        );
        setConflictDiffTabId(null);
      } catch (err) {
        showToast(`${messages.readErrorPrefix}${formatErrorDetail(err, messages)}`);
      }
    },
    [messages, showToast]
  );

  const handleKeepCurrentVersion = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((item) =>
        item.id === tabId
          ? {
              ...item,
              externalStatus: null,
              externalDiskContent: null,
              externalDiskSignature: null,
            }
          : item
      )
    );
    setConflictDiffTabId(null);
  }, []);

  /// 外部文件被删除时点「忽略」，在文件重新出现或重新保存前不再重复弹出提醒。
  const handleDismissExternalDeleted = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((item) =>
        item.id === tabId
          ? {
              ...item,
              externalStatus: null,
              externalDiskContent: null,
              externalDiskSignature: null,
              externalDeletedDismissed: true,
            }
          : item
      )
    );
  }, []);

  const finishAppExit = useCallback(
    (clearSession = false) => {
      clearPendingConfigSave();
      setPendingExitMode(null);
      const snapshot = buildConfigSnapshot();
      if (clearSession) {
        snapshot.session.lastOpenFiles = [];
        snapshot.session.lastActiveFile = null;
      }
      void (async () => {
        if (configHydratedRef.current) {
          await saveAppConfig(snapshot).catch(() => {});
          await flushReadingStateSave();
        }
        await confirmAppExit();
      })();
    },
    [buildConfigSnapshot, clearPendingConfigSave, flushReadingStateSave]
  );

  const clearAllClosingTabs = useCallback(() => {
    for (const timer of closingTimersRef.current.values()) {
      window.clearTimeout(timer);
    }
    closingTimersRef.current.clear();
    closingTabIdsRef.current = [];
    setClosingTabIds([]);
  }, []);

  /// 关闭最后一个标签或点击红叉（且未开启自动退出）时，隐藏窗口留在程序坞待命并预置干净空白页（不再自动回到欢迎页）。
  const hideWindowToDock = useCallback(() => {
    clearPendingConfigSave();
    clearAllClosingTabs();
    setPendingExitMode(null);
    setSettingsOpen(false);
    setOutlineOpen(false);
    setFindOpen(false);
    const blank = buildUntitledTab(messages.untitledTab, "", false);
    sessionScrollRatiosRef.current.clear();
    setTabs([blank]);
    setActiveTabId(blank.id);
    windowHiddenRef.current = true;

    if (!isTauriRuntime()) {
      return;
    }
    const snapshot = buildConfigSnapshot();
    snapshot.session.outlineOpen = false;
    snapshot.session.lastOpenFiles = [];
    snapshot.session.lastActiveFile = null;
    void (async () => {
      if (configHydratedRef.current) {
        await saveAppConfig(snapshot).catch(() => {});
        await flushReadingStateSave();
      }
      await hideMainWindow().catch(() => {});
    })();
  }, [
    buildConfigSnapshot,
    clearAllClosingTabs,
    clearPendingConfigSave,
    flushReadingStateSave,
    messages.untitledTab,
  ]);

  const requestAppExit = useCallback(() => {
    if (!isTauriRuntime()) {
      return;
    }
    const hasUnsaved = tabs.some(
      (tab) => !tab.isWelcome && !closingTabIdsRef.current.includes(tab.id) && tab.content !== tab.savedContent
    );
    if (hasUnsaved) {
      setPendingCloseTabId(null);
      setPendingExitMode("quit");
      return;
    }
    finishAppExit(false);
  }, [finishAppExit, tabs]);

  const requestCloseWindow = useCallback(() => {
    const hasUnsaved = tabs.some(
      (tab) => !tab.isWelcome && !closingTabIdsRef.current.includes(tab.id) && tab.content !== tab.savedContent
    );
    if (hasUnsaved) {
      setPendingCloseTabId(null);
      setPendingExitMode(preferences.quitWhenLastTabCloses ? "close_window_quit" : "close_window");
      return;
    }
    if (preferences.quitWhenLastTabCloses && isTauriRuntime()) {
      finishAppExit(true);
      return;
    }
    hideWindowToDock();
  }, [finishAppExit, hideWindowToDock, preferences.quitWhenLastTabCloses, tabs]);

  const requestCloseWindowRef = useRef(requestCloseWindow);
  requestCloseWindowRef.current = requestCloseWindow;

  const removeTabNow = useCallback(
    (tabId: string) => {
      if (closingTabIdsRef.current.includes(tabId)) {
        return;
      }
      const openTabs = tabs.filter((tab) => !closingTabIdsRef.current.includes(tab.id));
      const remaining = openTabs.filter((tab) => tab.id !== tabId);
      if (remaining.length === 0) {
        clearAllClosingTabs();
        if (preferences.quitWhenLastTabCloses && isTauriRuntime()) {
          // 主动关掉最后一个标签导致的退出，应清空恢复列表，不再于下次启动恢复刚关掉的标签
          finishAppExit(true);
          return;
        }
        hideWindowToDock();
        return;
      }
      if (activeTabId === tabId) {
        const closedIndex = openTabs.findIndex((tab) => tab.id === tabId);
        const fallback = remaining[Math.max(0, closedIndex - 1)];
        setActiveTabId(fallback.id);
      }
      const microMs = getMotionDurationMs(resolvedMotion, "micro");
      if (microMs <= 0) {
        sessionScrollRatiosRef.current.delete(tabId);
        setTabs((prev) => prev.filter((tab) => tab.id !== tabId));
        return;
      }
      closingTabIdsRef.current = [...closingTabIdsRef.current, tabId];
      setClosingTabIds(closingTabIdsRef.current);
      const timer = window.setTimeout(() => {
        closingTimersRef.current.delete(tabId);
        closingTabIdsRef.current = closingTabIdsRef.current.filter((id) => id !== tabId);
        sessionScrollRatiosRef.current.delete(tabId);
        setClosingTabIds((prev) => prev.filter((id) => id !== tabId));
        setTabs((prev) => prev.filter((tab) => tab.id !== tabId));
      }, microMs);
      closingTimersRef.current.set(tabId, timer);
    },
    [
      activeTabId,
      clearAllClosingTabs,
      finishAppExit,
      hideWindowToDock,
      preferences.quitWhenLastTabCloses,
      resolvedMotion,
      tabs,
    ]
  );

  const requestCloseTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((tab) => tab.id === tabId);
      if (!target) {
        return;
      }
      if (!target.isWelcome && target.content !== target.savedContent) {
        setPendingCloseTabId(tabId);
        return;
      }
      removeTabNow(tabId);
    },
    [removeTabNow, tabs]
  );

  const handleSelectOutline = useCallback(
    (item: OutlineItem) => {
      setActiveHeadingIndex(item.headingIndex);
      scrollSeqRef.current += 1;
      const seq = scrollSeqRef.current;
      if (editMode === "typeset") {
        setScrollToHeading({ headingIndex: item.headingIndex, seq });
      } else {
        setScrollToLine({ line: item.lineNumber, seq });
      }
    },
    [editMode]
  );

  const handleCopyPath = useCallback(
    (path: string) => {
      void navigator.clipboard
        .writeText(path)
        .then(() => showToast(messages.copiedPathToast))
        .catch(() => {});
    },
    [messages.copiedPathToast, showToast]
  );

  const handleRevealInFinder = useCallback(
    (path: string) => {
      void revealInFinder(path).catch((err) => showToast(formatErrorDetail(err, messages)));
    },
    [messages, showToast]
  );

  // 菜单命令与快捷键分派（带短时间防重，避免系统菜单与网页兜底重复触发）
  const dispatchAction = useCallback((action: MenuAction, source: "menu" | "keydown") => {
    const now = performance.now();
    const last = lastMenuDispatchRef.current;
    if (source === "keydown" && last && last.action === action && now - last.at < SHORTCUT_DEDUP_MS) {
      return;
    }
    if (source === "menu") {
      lastMenuDispatchRef.current = { action, at: now };
    }
    menuHandlersRef.current(action);
  }, []);

  const menuHandlersRef = useRef<(action: MenuAction) => void>(() => {});
  menuHandlersRef.current = (action: MenuAction) => {
    if (
      windowHiddenRef.current &&
      action !== "new" &&
      action !== "open" &&
      action !== "settings" &&
      action !== "show_welcome" &&
      action !== "quit"
    ) {
      return;
    }
    switch (action) {
      case "new":
        handleNewTab();
        break;
      case "open":
        void handleOpenFiles();
        break;
      case "save":
        if (activeTab.externalStatus === "conflict") {
          setConflictDiffTabId(activeTab.id);
        } else {
          void saveTab(activeTab, false);
        }
        break;
      case "save_as":
        void saveTab(activeTab, true);
        break;
      case "close_tab":
        requestCloseTab(activeTab.id);
        break;
      case "find":
        setFindOpen(true);
        setFindFocusTarget("find");
        setFindFocusSeq((seq) => seq + 1);
        break;
      case "find_replace":
        setFindOpen(true);
        setReplaceExpanded(true);
        setFindFocusTarget(findQuery ? "replace" : "find");
        setFindFocusSeq((seq) => seq + 1);
        break;
      case "toggle_mode":
        setEditMode((prev) => (prev === "typeset" ? "source" : "typeset"));
        break;
      case "toggle_outline":
        setOutlineOpen((prev) => !prev);
        break;
      case "toggle_pathbar":
        updatePreferences({ showPathBar: !preferences.showPathBar });
        break;
      case "settings":
        if (windowHiddenRef.current) {
          setSettingsOpen(true);
          revealWindowIfHidden();
        } else {
          setSettingsOpen((prev) => !prev);
        }
        break;
      case "show_welcome":
        handleShowWelcome();
        break;
      case "quit":
        requestAppExit();
        break;
    }
  };

  useEffect(() => {
    let unlistenMenu: (() => void) | undefined;
    let unlistenReopen: (() => void) | undefined;
    void listenMenuActions((action) => dispatchAction(action, "menu")).then((fn) => {
      unlistenMenu = fn;
    });
    void listenWindowReopened(() => {
      windowHiddenRef.current = false;
    }).then((fn) => {
      unlistenReopen = fn;
    });
    return () => {
      unlistenMenu?.();
      unlistenReopen?.();
    };
  }, [dispatchAction]);

  // 监听关闭请求（红叉关闭）与文件拖入窗口事件
  useEffect(() => {
    if (!isTauriRuntime()) {
      return;
    }
    let active = true;
    let unlistenClose: (() => void) | undefined;
    let unlistenDrop: (() => void) | undefined;
    const win = getCurrentWindow();

    void win
      .onCloseRequested((event) => {
        event.preventDefault();
        requestCloseWindowRef.current();
      })
      .then((stopListening) => {
        if (active) {
          unlistenClose = stopListening;
        } else {
          stopListening();
        }
      })
      .catch((err) => showToast(String(err)));

    void win
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDraggingOver(true);
        } else if (payload.type === "leave") {
          setIsDraggingOver(false);
        } else if (payload.type === "drop") {
          setIsDraggingOver(false);
          const mdPaths = payload.paths.filter((p) => MARKDOWN_FILE_PATTERN.test(p));
          void (async () => {
            for (const path of mdPaths) {
              await openDocumentByPathRef.current(path);
            }
          })();
        }
      })
      .then((stopListening) => {
        if (active) {
          unlistenDrop = stopListening;
        } else {
          stopListening();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unlistenClose?.();
      unlistenDrop?.();
    };
  }, [showToast]);

  // 键盘快捷键兜底：Tauri 下对 `⌘\` 同时留网页兜底（80ms 防重），其余快捷键在浏览器预览时生效
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOutlineOpen(false);
        setSettingsOpen(false);
        setFindOpen(false);
        setConflictDiffTabId(null);
        setPendingCloseTabId(null);
        setPendingExitMode(null);
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      if (!mod) {
        return;
      }

      if (event.key === "\\" && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        dispatchAction("toggle_outline", "keydown");
        return;
      }

      // macOS 上 Option+⌘+F 的 event.key 常变为 `ƒ`，同时匹配 event.code 保证双快捷键稳定拦截
      if ((event.code === "KeyF" || event.key.toLowerCase() === "f") && !event.shiftKey) {
        event.preventDefault();
        dispatchAction(event.altKey ? "find_replace" : "find", "keydown");
        return;
      }

      if (isTauriRuntime()) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "o") {
        event.preventDefault();
        dispatchAction("open", "keydown");
      } else if (key === "s") {
        event.preventDefault();
        dispatchAction(event.shiftKey ? "save_as" : "save", "keydown");
      } else if (key === "n") {
        event.preventDefault();
        dispatchAction("new", "keydown");
      } else if (key === "w") {
        event.preventDefault();
        dispatchAction("close_tab", "keydown");
      } else if (key === "/") {
        event.preventDefault();
        dispatchAction("toggle_mode", "keydown");
      } else if (key === "p" && event.altKey) {
        event.preventDefault();
        dispatchAction("toggle_pathbar", "keydown");
      } else if (key === ",") {
        event.preventDefault();
        dispatchAction("settings", "keydown");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dispatchAction]);

  const tabSummaries = useMemo(
    () =>
      tabs.map((tab) => ({
        id: tab.id,
        fileName: tab.isWelcome ? messages.welcomeTabTitle : tab.fileName,
        isDirty: tab.isWelcome ? false : tab.content !== tab.savedContent,
        hasExternalAlert: tab.externalStatus === "conflict" || tab.externalStatus === "deleted",
        isClosing: closingTabIds.includes(tab.id),
      })),
    [closingTabIds, messages.welcomeTabTitle, tabs]
  );

  const activeSearchQuery = useMemo(
    () => ({
      query: findOpen ? findQuery : "",
      caseSensitive: findCaseSensitive,
    }),
    [findCaseSensitive, findOpen, findQuery]
  );

  const openEditorTabs = useMemo(
    () => tabs.filter((tab) => !closingTabIds.includes(tab.id)),
    [closingTabIds, tabs]
  );

  if (activeTab.externalStatus === "conflict" || activeTab.externalStatus === "deleted") {
    lastExternalBannerRef.current = {
      tab: activeTab,
      status: activeTab.externalStatus,
    };
  }
  const externalBannerOpen =
    activeTab.externalStatus === "conflict" || activeTab.externalStatus === "deleted";
  const externalBannerState = externalBannerOpen
    ? {
        tab: activeTab,
        status: activeTab.externalStatus as "conflict" | "deleted",
      }
    : lastExternalBannerRef.current;

  const pendingCloseTab = useMemo(
    () => tabs.find((tab) => tab.id === pendingCloseTabId) ?? null,
    [pendingCloseTabId, tabs]
  );

  let activeUnsavedPrompt: ActiveUnsavedPrompt | null = null;
  if (pendingExitMode) {
    const unsavedTabs = tabs.filter(
      (tab) =>
        !tab.isWelcome && !closingTabIds.includes(tab.id) && tab.content !== tab.savedContent
    );
    const completeAction =
      pendingExitMode === "quit"
        ? () => finishAppExit(false)
        : pendingExitMode === "close_window_quit"
          ? () => finishAppExit(true)
          : hideWindowToDock;
    activeUnsavedPrompt = {
      fileName: unsavedTabs.map((tab) => tab.fileName).join(messages.fileListSeparator),
      multiple: unsavedTabs.length > 1,
      onSave: () => {
        void (async () => {
          for (const tab of unsavedTabs) {
            const saved = await saveTab(tab);
            if (!saved) {
              return;
            }
          }
          completeAction();
        })();
      },
      onDiscard: completeAction,
      onCancel: () => setPendingExitMode(null),
    };
  } else if (pendingCloseTab) {
    activeUnsavedPrompt = {
      fileName: pendingCloseTab.fileName,
      multiple: false,
      onSave: () => {
        void saveTab(pendingCloseTab).then((ok) => {
          if (ok) {
            setPendingCloseTabId(null);
            removeTabNow(pendingCloseTab.id);
          }
        });
      },
      onDiscard: () => {
        setPendingCloseTabId(null);
        removeTabNow(pendingCloseTab.id);
      },
      onCancel: () => setPendingCloseTabId(null),
    };
  }

  if (activeUnsavedPrompt) {
    lastUnsavedPromptRef.current = activeUnsavedPrompt;
  }
  const unsavedPresence = useAnimatedPresence(
    activeUnsavedPrompt !== null,
    getMotionDurationMs(resolvedMotion, "panel")
  );
  const unsavedPromptToRender = activeUnsavedPrompt ?? lastUnsavedPromptRef.current;

  if (!configReady) {
    return <div className="arolia-app" />;
  }

  return (
    <div className="arolia-app">
      <TabBar
        tabs={tabSummaries}
        activeTabId={activeTab.id}
        editMode={editMode}
        outlineOpen={outlineOpen}
        isScrolled={isScrolled}
        messages={messages}
        onSelectTab={handleSelectTab}
        onCloseTab={requestCloseTab}
        onReorderTabs={handleReorderTabs}
        onNewTab={handleNewTab}
        onChangeMode={setEditMode}
        onToggleOutline={() => setOutlineOpen((prev) => !prev)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="arolia-workspace" data-outline-open={outlineOpen}>
        {externalBannerState && (
          <div
            className="arolia-external-banner-wrap"
            data-open={externalBannerOpen}
            aria-hidden={!externalBannerOpen}
          >
            <div className="arolia-external-banner-inner">
              {externalBannerState.status === "conflict" ? (
                <div className="arolia-external-banner" role="status">
                  <span className="arolia-external-banner-text">
                    {messages.externalModifiedNotice}
                  </span>
                  <div className="arolia-external-banner-actions">
                    <button
                      type="button"
                      className="arolia-external-banner-btn arolia-external-banner-btn-primary"
                      tabIndex={externalBannerOpen ? undefined : -1}
                      onClick={() => setConflictDiffTabId(externalBannerState.tab.id)}
                    >
                      {messages.externalViewDiffBtn}
                    </button>
                    <button
                      type="button"
                      className="arolia-external-banner-btn"
                      tabIndex={externalBannerOpen ? undefined : -1}
                      onClick={() => void handleReloadFromDisk(externalBannerState.tab)}
                    >
                      {messages.externalReloadBtn}
                    </button>
                    <button
                      type="button"
                      className="arolia-external-banner-btn"
                      tabIndex={externalBannerOpen ? undefined : -1}
                      onClick={() => handleKeepCurrentVersion(externalBannerState.tab.id)}
                    >
                      {messages.externalKeepCurrentBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="arolia-external-banner" role="status">
                  <span className="arolia-external-banner-text">
                    {messages.externalDeletedNotice}
                  </span>
                  <div className="arolia-external-banner-actions">
                    <button
                      type="button"
                      className="arolia-external-banner-btn arolia-external-banner-btn-primary"
                      tabIndex={externalBannerOpen ? undefined : -1}
                      onClick={() => void saveTab(externalBannerState.tab)}
                    >
                      {messages.externalSaveRestoreBtn}
                    </button>
                    <button
                      type="button"
                      className="arolia-external-banner-btn"
                      tabIndex={externalBannerOpen ? undefined : -1}
                      onClick={() => handleDismissExternalDeleted(externalBannerState.tab.id)}
                    >
                      {messages.externalDismissBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div key={editMode} className="arolia-editor-stage">
          {openEditorTabs.map((tab) => {
            const isTabActive = tab.id === activeTab.id;
            const tabContent =
              tab.isWelcome && !tab.isWelcomeEdited ? welcomeMarkdown : tab.content;
            const tabOutlineItems = isTabActive ? outlineItems : [];
            return (
              <div key={tab.id} className="arolia-tab-pane" data-active={isTabActive}>
                {editMode === "typeset" ? (
                  <TypesetEditor
                    key={
                      tab.isWelcome && !tab.isWelcomeEdited
                        ? `${tab.id}-rich-${locale}`
                        : `${tab.id}-rich-${tab.contentRevision ?? 0}`
                    }
                    initialContent={tabContent}
                    initialScrollRatio={getInitialScrollRatio(tab)}
                    isActive={isTabActive}
                    scrollToHeading={isTabActive ? scrollToHeading : null}
                    autoFocus={!tab.isWelcome && tab.path === null && tab.content === ""}
                    isWelcomeLayout={Boolean(tab.isWelcome)}
                    linkOpenMode={preferences.linkOpenMode}
                    documentPath={tab.path}
                    messages={messages}
                    searchQuery={isTabActive ? activeSearchQuery : EMPTY_SEARCH_QUERY}
                    searchHandleRef={isTabActive ? editorSearchHandleRef : undefined}
                    onSearchSummaryChange={isTabActive ? setFindSummary : NOOP_CALLBACK}
                    onActiveHeadingChange={isTabActive ? setActiveHeadingIndex : NOOP_CALLBACK}
                    onOpenLocalPath={(absolutePath) => void openDocumentByPath(absolutePath)}
                    onScrollChange={isTabActive ? setIsScrolled : NOOP_CALLBACK}
                    onScrollRatioChange={(ratio) =>
                      handleScrollRatioChange(tab.id, tab.path, ratio)
                    }
                    onChange={(next) => updateTabContent(tab.id, next)}
                  />
                ) : (
                  <SourceEditor
                    key={
                      tab.isWelcome && !tab.isWelcomeEdited
                        ? `${tab.id}-source-${locale}`
                        : `${tab.id}-source-${tab.contentRevision ?? 0}`
                    }
                    initialContent={tabContent}
                    initialScrollRatio={getInitialScrollRatio(tab)}
                    isActive={isTabActive}
                    showLineNumbers={preferences.showLineNumbers}
                    scrollToLine={isTabActive ? scrollToLine : null}
                    outlineItems={tabOutlineItems}
                    autoFocus={!tab.isWelcome && tab.path === null && tab.content === ""}
                    searchQuery={isTabActive ? activeSearchQuery : EMPTY_SEARCH_QUERY}
                    searchHandleRef={isTabActive ? editorSearchHandleRef : undefined}
                    onSearchSummaryChange={isTabActive ? setFindSummary : NOOP_CALLBACK}
                    onActiveHeadingChange={isTabActive ? setActiveHeadingIndex : NOOP_CALLBACK}
                    onScrollChange={isTabActive ? setIsScrolled : NOOP_CALLBACK}
                    onScrollRatioChange={(ratio) =>
                      handleScrollRatioChange(tab.id, tab.path, ratio)
                    }
                    onChange={(next) => updateTabContent(tab.id, next)}
                  />
                )}
              </div>
            );
          })}
        </div>

        <FindReplaceBar
          open={findOpen}
          showReplace={replaceExpanded}
          query={findQuery}
          replaceText={replaceText}
          caseSensitive={findCaseSensitive}
          summary={findSummary}
          focusRequestSeq={findFocusSeq}
          focusTarget={findFocusTarget}
          resolvedMotion={resolvedMotion}
          messages={messages}
          onQueryChange={setFindQuery}
          onReplaceTextChange={setReplaceText}
          onToggleCaseSensitive={() => setFindCaseSensitive((prev) => !prev)}
          onToggleReplace={() => setReplaceExpanded((prev) => !prev)}
          onFindPrev={() => editorSearchHandleRef.current?.findPrev()}
          onFindNext={() => editorSearchHandleRef.current?.findNext()}
          onReplaceCurrent={() => editorSearchHandleRef.current?.replaceCurrent(replaceText)}
          onReplaceAll={() => editorSearchHandleRef.current?.replaceAll(replaceText)}
          onClose={() => setFindOpen(false)}
        />

        <OutlinePopover
          open={outlineOpen}
          items={outlineItems}
          activeIndex={activeHeadingIndex}
          messages={messages}
          onSelectHeading={handleSelectOutline}
          onClose={() => setOutlineOpen(false)}
        />

        {isDraggingOver && (
          <div className="arolia-drop-overlay">{messages.dropOverlayHint}</div>
        )}
      </main>

      <PathBar
        showPath={preferences.showPathBar}
        showCopyPath={preferences.showCopyPath}
        showRevealInFinder={preferences.showRevealInFinder}
        showWordCount={preferences.showWordCount}
        filePath={activeTab.path}
        segments={activeTab.pathSegments}
        fallbackLabel={activeTab.isWelcome ? messages.welcomePathLabel : messages.unsavedDraftPath}
        wordStats={activeWordStats}
        messages={messages}
        onCopyPath={handleCopyPath}
        onRevealInFinder={handleRevealInFinder}
      />

      <SettingsDialog
        open={settingsOpen}
        resolvedMotion={resolvedMotion}
        preferences={preferences}
        messages={messages}
        onUpdate={updatePreferences}
        onClose={() => setSettingsOpen(false)}
      />

      {(() => {
        const diffTab = conflictDiffTabId
          ? tabs.find((item) => item.id === conflictDiffTabId) ?? null
          : null;
        return (
          <ConflictDiffDialog
            open={Boolean(diffTab && diffTab.externalStatus === "conflict")}
            fileName={diffTab?.fileName ?? ""}
            currentContent={diffTab?.content ?? ""}
            diskContent={diffTab?.externalDiskContent ?? ""}
            resolvedMotion={resolvedMotion}
            messages={messages}
            onSaveCopy={() => {
              if (diffTab) {
                void saveTab(diffTab, true);
              }
            }}
            onKeepCurrent={() => {
              if (diffTab) {
                handleKeepCurrentVersion(diffTab.id);
              }
            }}
            onLoadDisk={() => {
              if (diffTab) {
                void handleReloadFromDisk(diffTab);
              }
            }}
            onClose={() => setConflictDiffTabId(null)}
          />
        );
      })()}

      {unsavedPresence.mounted && unsavedPromptToRender && (
        <UnsavedDialog
          fileName={unsavedPromptToRender.fileName}
          multiple={unsavedPromptToRender.multiple}
          closing={unsavedPresence.closing}
          messages={messages}
          onSave={unsavedPromptToRender.onSave}
          onDiscard={unsavedPromptToRender.onDiscard}
          onCancel={unsavedPromptToRender.onCancel}
        />
      )}

      {toast && <div className="arolia-toast">{toast}</div>}
    </div>
  );
}
