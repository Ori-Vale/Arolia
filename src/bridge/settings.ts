// ===============================================================================================
// 应用配置与持久化桥接 (bridge/settings)
// ===============================================================================================
// 职责：声明本地 `config.json` 分组配置类型，并负责前后端之间的读取与写入调用。
// 边界：只承载偏好设置、排版指标与会话元数据，不存储未保存草稿正文。

import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "./platform";

export interface WindowBounds {
  width: number;
  height: number;
  x: number | null;
  y: number | null;
}

export type LinkOpenMode = "cmd_click" | "click";
export type MotionPreset = "follow_system" | "reduced" | "standard" | "lively";
export type AutoSaveDelay = "off" | "1s" | "3s" | "5s";

export interface GeneralSettings {
  theme: "follow_system" | "light" | "dark";
  language: "follow_system" | "zh_CN" | "en";
  linkOpenMode: LinkOpenMode;
  motionPreset: MotionPreset;
  quitWhenLastTabCloses: boolean;
  restoreSession: boolean;
  rememberReadingPosition: boolean;
  autoSave: boolean;
  autoSaveDelay: AutoSaveDelay;
  autoSaveOnBlur: boolean;
  showLineNumbers: boolean;
}

export interface TypographySettings {
  fontFamily: "sans" | "serif" | "mono";
  fontSize: number;
  lineHeight: number;
  letterSpacing: "normal" | "relaxed" | "wide";
  lineWidth: 680 | 760 | 860;
}

export interface BottomBarSettings {
  showPathBar: boolean;
  showCopyPath: boolean;
  showRevealInFinder: boolean;
  showWordCount: boolean;
}

export interface SessionSettings {
  editMode: "typeset" | "source";
  outlineOpen: boolean;
  lastOpenFiles: string[];
  lastActiveFile: string | null;
  recentFiles: string[];
}

export interface AppConfig {
  window: WindowBounds;
  general: GeneralSettings;
  typography: TypographySettings;
  bottomBar: BottomBarSettings;
  session: SessionSettings;
}

export interface ReadingPositionEntry {
  path: string;
  ratio: number;
}

export interface ReadingState {
  readingPositions: ReadingPositionEntry[];
}

/// 读取本地 `config.json` 配置（浏览器预览返回 null）。
export async function loadAppConfig(): Promise<AppConfig | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<AppConfig>("load_app_config");
}

/// 将应用配置持久化到本地 `config.json`。
export async function saveAppConfig(config: AppConfig): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke<void>("save_app_config", { config });
}

/// 读取独立存放于 `state.json` 的阅读进度状态（浏览器预览返回 null）。
export async function loadReadingState(): Promise<ReadingState | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<ReadingState>("load_reading_state");
}

/// 将阅读进度状态持久化到 `state.json`。
export async function saveReadingState(state: ReadingState): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke<void>("save_reading_state", { state });
}
