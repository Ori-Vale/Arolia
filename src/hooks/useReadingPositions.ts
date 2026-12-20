// ===============================================================================================
// 阅读滚动进度记录与持久化 (hooks/useReadingPositions)
// ===============================================================================================
// 职责：管理会话内标签滚动比例与持久化到 `state.json` 的最近 50 篇阅读进度（MRU 顺序）。
// 边界：与用户偏好 `config.json` 隔离；不直接操控 DOM 滚动容器。

import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import { saveReadingState, type ReadingState } from "../bridge/settings";
import { isTauriRuntime } from "../bridge/platform";
import {
  MAX_READING_POSITIONS,
  READING_STATE_SAVE_DEBOUNCE_MS,
  type TabDocument,
} from "./configHelpers";

export function useReadingPositions(
  rememberReadingPosition: boolean,
  configHydratedRef: MutableRefObject<boolean>
) {
  const readingStateSaveTimerRef = useRef<number | null>(null);
  const readingStateDirtyRef = useRef(false);
  const sessionScrollRatiosRef = useRef<Map<string, number>>(new Map());
  // 持久化阅读进度按 MRU 顺序存放：最旧在前、最新在后，序列化时反转写入 `state.json`
  const persistedScrollRatiosRef = useRef<Map<string, number>>(new Map());

  const clearPendingReadingStateSave = useCallback(() => {
    if (readingStateSaveTimerRef.current !== null) {
      window.clearTimeout(readingStateSaveTimerRef.current);
      readingStateSaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return clearPendingReadingStateSave;
  }, [clearPendingReadingStateSave]);

  const hydrateReadingState = useCallback((readingState: ReadingState | null) => {
    if (!readingState) {
      return;
    }
    const restoredMap = new Map<string, number>();
    for (let i = readingState.readingPositions.length - 1; i >= 0; i -= 1) {
      const entry = readingState.readingPositions[i];
      if (entry.path && Number.isFinite(entry.ratio)) {
        restoredMap.delete(entry.path);
        restoredMap.set(entry.path, Math.max(0, Math.min(1, entry.ratio)));
      }
    }
    persistedScrollRatiosRef.current = restoredMap;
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
  }, [buildReadingStateSnapshot, clearPendingReadingStateSave, configHydratedRef]);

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
    [buildReadingStateSnapshot, clearPendingReadingStateSave, configHydratedRef]
  );

  const handleScrollRatioChange = useCallback(
    (tabId: string, filePath: string | null, ratio: number) => {
      sessionScrollRatiosRef.current.set(tabId, ratio);
      if (filePath && rememberReadingPosition) {
        setPersistedReadingRatio(filePath, ratio);
      }
    },
    [rememberReadingPosition, setPersistedReadingRatio]
  );

  const getInitialScrollRatio = useCallback(
    (tab: TabDocument): number => {
      const sessionRatio = sessionScrollRatiosRef.current.get(tab.id);
      if (sessionRatio !== undefined) {
        return sessionRatio;
      }
      if (tab.path && rememberReadingPosition) {
        return persistedScrollRatiosRef.current.get(tab.path) ?? 0;
      }
      return 0;
    },
    [rememberReadingPosition]
  );

  const getSessionScrollRatio = useCallback(
    (tabId: string) => sessionScrollRatiosRef.current.get(tabId),
    []
  );

  const deleteSessionScrollRatio = useCallback((tabId: string) => {
    sessionScrollRatiosRef.current.delete(tabId);
  }, []);

  const clearSessionScrollRatios = useCallback(() => {
    sessionScrollRatiosRef.current.clear();
  }, []);

  return {
    hydrateReadingState,
    flushReadingStateSave,
    setPersistedReadingRatio,
    handleScrollRatioChange,
    getInitialScrollRatio,
    getSessionScrollRatio,
    deleteSessionScrollRatio,
    clearSessionScrollRatios,
  };
}
