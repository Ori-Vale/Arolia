// ===============================================================================================
// CodeMirror 6 源码编辑器 (editor/SourceEditor)
// ===============================================================================================
// 职责：提供纯文本 Markdown 源码编辑体验，支持语法高亮、可选行号、查找替换与大纲定位。
// 边界：颜色与字体完全绑定 CSS 变量令牌，自身不持有文档保存状态。

import { useEffect, useRef, type MutableRefObject } from "react";
import { Compartment, EditorState, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  drawSelection,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { tags } from "@lezer/highlight";
import type { OutlineItem } from "./outline";
import {
  findStringRanges,
  type EditorSearchHandle,
  type SearchMatchSummary,
  type SearchQueryState,
  type TextMatchRange,
} from "./findReplace";

export interface SourceEditorProps {
  initialContent: string;
  initialScrollRatio?: number;
  isActive?: boolean;
  showLineNumbers: boolean;
  readOnly?: boolean;
  scrollToLine: { line: number; seq: number } | null;
  outlineItems: OutlineItem[];
  autoFocus?: boolean;
  searchQuery?: SearchQueryState;
  searchHandleRef?: MutableRefObject<EditorSearchHandle | null>;
  onSearchSummaryChange?: (summary: SearchMatchSummary) => void;
  onActiveHeadingChange: (headingIndex: number | null) => void;
  onScrollChange: (scrolled: boolean) => void;
  onScrollRatioChange?: (ratio: number) => void;
  onChange: (nextMarkdown: string) => void;
}

const SOURCE_CHANGE_DEBOUNCE_MS = 80; // 与排版模式保持一致的输入同步防抖延迟 (ms)

const setSearchDecorationsEffect = StateEffect.define<DecorationSet>();

const searchDecorationsField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (value, tr) => {
    for (const effect of tr.effects) {
      if (effect.is(setSearchDecorationsEffect)) {
        return effect.value;
      }
    }
    return tr.docChanged ? value.map(tr.changes) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const aroliaTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--surface-canvas)",
    color: "var(--text-primary)",
    fontFamily: "var(--font-mono)",
    fontSize: "calc(var(--reading-font-size) * 0.9)",
  },
  ".cm-scroller": {
    padding: "28px 0 64px",
    lineHeight: "1.68",
    fontFamily: "var(--font-mono)",
  },
  ".cm-content": {
    maxWidth: "var(--reading-max-width)",
    margin: "0 auto",
    padding: "0 28px",
    caretColor: "var(--text-accent)",
  },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "var(--text-muted)",
    borderRight: "none",
    paddingLeft: "12px",
    userSelect: "none",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "transparent",
    color: "var(--text-secondary)",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--surface-hover)",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "var(--surface-selection) !important",
  },
  ".cm-panels": {
    backgroundColor: "var(--surface-chrome-translucent)",
    color: "var(--text-primary)",
    borderTop: "1px solid var(--border-hairline)",
    borderBottom: "1px solid var(--border-hairline)",
  },
  ".cm-textfield": {
    backgroundColor: "var(--surface-canvas)",
    color: "var(--text-primary)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
  },
  ".cm-button": {
    backgroundImage: "none",
    backgroundColor: "var(--surface-segment-track)",
    color: "var(--text-primary)",
    border: "1px solid var(--border-hairline)",
    borderRadius: "var(--radius-sm)",
  },
});

const aroliaHighlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: "600", color: "var(--text-primary)" },
  { tag: tags.strong, fontWeight: "600" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.link, color: "var(--text-accent)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--text-accent)" },
  { tag: tags.quote, color: "var(--text-secondary)" },
  { tag: [tags.monospace, tags.processingInstruction], color: "var(--text-secondary)" },
  { tag: [tags.meta, tags.comment], color: "var(--text-muted)" },
]);

export function SourceEditor({
  initialContent,
  initialScrollRatio = 0,
  isActive = true,
  showLineNumbers,
  readOnly = false,
  scrollToLine,
  outlineItems,
  autoFocus = false,
  searchQuery,
  searchHandleRef,
  onSearchSummaryChange,
  onActiveHeadingChange,
  onScrollChange,
  onScrollRatioChange,
  onChange,
}: SourceEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lineNumberCompartmentRef = useRef(new Compartment());
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const restoredInitialScrollRef = useRef(!(initialScrollRatio > 0));
  const lastKnownScrollTopRef = useRef(0);
  const handleScrollRef = useRef<(() => void) | null>(null);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onScrollChangeRef = useRef(onScrollChange);
  onScrollChangeRef.current = onScrollChange;
  const onScrollRatioChangeRef = useRef(onScrollRatioChange);
  onScrollRatioChangeRef.current = onScrollRatioChange;
  const outlineItemsRef = useRef(outlineItems);
  outlineItemsRef.current = outlineItems;
  const onActiveHeadingChangeRef = useRef(onActiveHeadingChange);
  onActiveHeadingChangeRef.current = onActiveHeadingChange;
  const onSearchSummaryChangeRef = useRef(onSearchSummaryChange);
  onSearchSummaryChangeRef.current = onSearchSummaryChange;
  const searchQueryRef = useRef<SearchQueryState>(
    searchQuery ?? { query: "", caseSensitive: false }
  );
  searchQueryRef.current = searchQuery ?? { query: "", caseSensitive: false };
  const searchMatchesRef = useRef<TextMatchRange[]>([]);
  const searchActiveIndexRef = useRef<number>(-1);

  const syncSearchMatches = (
    view: EditorView,
    options: { preferCursor?: boolean; nextActiveIndex?: number; scrollIntoView?: boolean } = {}
  ) => {
    const { query, caseSensitive } = searchQueryRef.current;
    const matches = findStringRanges(view.state.doc.toString(), query, caseSensitive);
    searchMatchesRef.current = matches;

    let activeIndex = -1;
    if (matches.length > 0) {
      if (options.nextActiveIndex !== undefined) {
        activeIndex = ((options.nextActiveIndex % matches.length) + matches.length) % matches.length;
      } else if (options.preferCursor) {
        const cursor = view.state.selection.main.from;
        const forward = matches.findIndex((item) => item.from >= cursor);
        activeIndex = forward >= 0 ? forward : 0;
      } else {
        const prev = searchActiveIndexRef.current >= 0 ? searchActiveIndexRef.current : 0;
        activeIndex = Math.min(prev, matches.length - 1);
      }
    }
    searchActiveIndexRef.current = activeIndex;
    onSearchSummaryChangeRef.current?.({ total: matches.length, activeIndex });

    const decos =
      matches.length === 0
        ? Decoration.none
        : Decoration.set(
            matches.map((match, idx) =>
              Decoration.mark({
                class:
                  idx === activeIndex
                    ? "arolia-search-match arolia-search-match-active"
                    : "arolia-search-match",
              }).range(match.from, match.to)
            )
          );

    const activeMatch = activeIndex >= 0 ? matches[activeIndex] : undefined;
    view.dispatch({
      effects: [
        setSearchDecorationsEffect.of(decos),
        ...(options.scrollIntoView && activeMatch
          ? [EditorView.scrollIntoView(activeMatch.from, { y: "center" })]
          : []),
      ],
    });
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    let pendingChangeTimer: number | null = null;
    let hasPendingChange = false;
    let restoreRafId = 0;

    const state = EditorState.create({
      doc: initialContent,
      extensions: [
        lineNumberCompartmentRef.current.of(showLineNumbers ? lineNumbers() : []),
        ...(readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
        history(),
        drawSelection(),
        highlightActiveLine(),
        EditorView.lineWrapping,
        searchDecorationsField,
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        syntaxHighlighting(aroliaHighlight),
        aroliaTheme,
        keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && searchQueryRef.current.query) {
            window.queueMicrotask(() => {
              if (viewRef.current === update.view) {
                syncSearchMatches(update.view);
              }
            });
          }
          if (!readOnlyRef.current && update.docChanged) {
            hasPendingChange = true;
            if (pendingChangeTimer !== null) {
              window.clearTimeout(pendingChangeTimer);
            }
            const nextDoc = update.state.doc;
            pendingChangeTimer = window.setTimeout(() => {
              pendingChangeTimer = null;
              hasPendingChange = false;
              onChangeRef.current(nextDoc.toString());
            }, SOURCE_CHANGE_DEBOUNCE_MS);
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    if (autoFocus && !readOnly) {
      view.focus();
    }
    syncSearchMatches(view, { preferCursor: true, scrollIntoView: false });

    const handleScroll = () => {
      if (!isActiveRef.current) {
        return;
      }
      lastKnownScrollTopRef.current = view.scrollDOM.scrollTop;
      onScrollChangeRef.current(view.scrollDOM.scrollTop > 4);
      if (restoredInitialScrollRef.current) {
        const maxScroll = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight;
        const ratio =
          maxScroll > 1 ? Math.max(0, Math.min(1, view.scrollDOM.scrollTop / maxScroll)) : 0;
        onScrollRatioChangeRef.current?.(ratio);
      }
      const items = outlineItemsRef.current;
      if (items.length === 0) {
        onActiveHeadingChangeRef.current(null);
        return;
      }
      const block = view.lineBlockAtHeight(view.scrollDOM.scrollTop + 48);
      const currentLine = view.state.doc.lineAt(block.from).number;
      let activeIndex = items[0].headingIndex;
      for (const item of items) {
        if (item.lineNumber <= currentLine) {
          activeIndex = item.headingIndex;
        } else {
          break;
        }
      }
      onActiveHeadingChangeRef.current(activeIndex);
    };
    handleScrollRef.current = handleScroll;
    handleScroll();
    view.scrollDOM.addEventListener("scroll", handleScroll, { passive: true });
    if (initialScrollRatio > 0 && isActiveRef.current) {
      restoreRafId = window.requestAnimationFrame(() => {
        restoreRafId = 0;
        const maxScroll = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight;
        if (maxScroll > 1) {
          const targetTop = Math.round(maxScroll * Math.min(1, initialScrollRatio));
          view.scrollDOM.scrollTop = targetTop;
          lastKnownScrollTopRef.current = targetTop;
        }
        restoredInitialScrollRef.current = true;
        handleScroll();
      });
    }

    return () => {
      handleScrollRef.current = null;
      if (restoreRafId !== 0) {
        window.cancelAnimationFrame(restoreRafId);
      }
      if (pendingChangeTimer !== null) {
        window.clearTimeout(pendingChangeTimer);
        pendingChangeTimer = null;
      }
      if (hasPendingChange && !readOnlyRef.current) {
        hasPendingChange = false;
        onChangeRef.current(view.state.doc.toString());
      }
      view.scrollDOM.removeEventListener("scroll", handleScroll);
      if (searchHandleRef) {
        searchHandleRef.current = null;
      }
      view.destroy();
      viewRef.current = null;
    };
    // initialContent 仅在组件按标签 key 挂载时消费一次，避免输入回环重建编辑器
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 动态响应设置里的行号开关，不丢失当前光标和撤销栈
  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: lineNumberCompartmentRef.current.reconfigure(showLineNumbers ? lineNumbers() : []),
    });
  }, [showLineNumbers]);

  // 多标签保活切换：恢复展示后刷新 CodeMirror 行测量与滚动定位
  useEffect(() => {
    if (!isActive) {
      // 保活隐藏时主动失焦，避免隐藏的编辑器继续接收 ⌘Z 等键盘命令
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement && hostRef.current?.contains(activeEl)) {
        activeEl.blur();
      }
      return;
    }
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.requestMeasure();
    const rafId = window.requestAnimationFrame(() => {
      if (!restoredInitialScrollRef.current && initialScrollRatio > 0) {
        const maxScroll = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight;
        if (maxScroll > 1) {
          const targetTop = Math.round(maxScroll * Math.min(1, initialScrollRatio));
          view.scrollDOM.scrollTop = targetTop;
          lastKnownScrollTopRef.current = targetTop;
        }
        restoredInitialScrollRef.current = true;
      } else if (
        lastKnownScrollTopRef.current > 0 &&
        view.scrollDOM.scrollTop !== lastKnownScrollTopRef.current
      ) {
        view.scrollDOM.scrollTop = lastKnownScrollTopRef.current;
      }
      handleScrollRef.current?.();
    });
    return () => window.cancelAnimationFrame(rafId);
    // initialScrollRatio 仅作为未完成首次恢复的标签切入时的兜底初值
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  // 同步外部传入的查找关键词与大小写开关
  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    syncSearchMatches(view, { preferCursor: true, scrollIntoView: true });
    // syncSearchMatches 通过 ref 读取最新状态，仅在查询条件变化时触发跳转
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery?.query, searchQuery?.caseSensitive]);

  // 暴露上一个 / 下一个 / 单处替换 / 全部替换句柄
  useEffect(() => {
    if (!searchHandleRef) {
      return;
    }
    const stepMatch = (delta: number) => {
      const view = viewRef.current;
      if (!view || searchMatchesRef.current.length === 0) {
        return;
      }
      const base = searchActiveIndexRef.current >= 0 ? searchActiveIndexRef.current : 0;
      syncSearchMatches(view, { nextActiveIndex: base + delta, scrollIntoView: true });
    };

    const handle: EditorSearchHandle = {
      findNext: () => stepMatch(1),
      findPrev: () => stepMatch(-1),
      replaceCurrent: (replacement: string) => {
        const view = viewRef.current;
        const matches = searchMatchesRef.current;
        const activeIdx = searchActiveIndexRef.current;
        if (!view || readOnlyRef.current || matches.length === 0 || activeIdx < 0) {
          return;
        }
        const match = matches[activeIdx];
        if (!match) {
          return;
        }
        view.dispatch({
          changes: { from: match.from, to: match.to, insert: replacement },
        });
        syncSearchMatches(view, { nextActiveIndex: activeIdx, scrollIntoView: true });
      },
      replaceAll: (replacement: string) => {
        const view = viewRef.current;
        const matches = searchMatchesRef.current;
        if (!view || readOnlyRef.current || matches.length === 0) {
          return;
        }
        view.dispatch({
          changes: matches.map((match) => ({
            from: match.from,
            to: match.to,
            insert: replacement,
          })),
        });
        syncSearchMatches(view);
      },
      getSelectedText: () => {
        const view = viewRef.current;
        if (!view) {
          return "";
        }
        const { from, to, empty } = view.state.selection.main;
        return empty ? "" : view.state.sliceDoc(from, to);
      },
      focusEditor: () => {
        viewRef.current?.focus();
      },
    };
    searchHandleRef.current = handle;
    return () => {
      if (searchHandleRef.current === handle) {
        searchHandleRef.current = null;
      }
    };
  }, [searchHandleRef]);

  // 响应大纲点击跳转
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !scrollToLine) {
      return;
    }
    const clampedLine = Math.max(1, Math.min(scrollToLine.line, view.state.doc.lines));
    const lineInfo = view.state.doc.line(clampedLine);
    view.dispatch({
      selection: { anchor: lineInfo.from },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: "start", yMargin: 28 }),
    });
    view.focus();
  }, [scrollToLine]);

  return <div ref={hostRef} className="arolia-source-host" />;
}
