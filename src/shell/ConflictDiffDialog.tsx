// ===============================================================================================
// 外部改动冲突差异预览弹窗 (shell/ConflictDiffDialog)
// ===============================================================================================
// 职责：展示当前未保存内容与磁盘最新版本的差异区块，提供「另存当前副本 / 保留当前 / 载入磁盘版」决策出口。
// 边界：只负责差异展示与触发回调，不直接读写磁盘。

import { useMemo } from "react";
import { X } from "lucide-react";
import { computeConflictDiff } from "../editor/conflictDiff";
import type { Messages } from "../localization/locale";
import { getMotionDurationMs, useAnimatedPresence, type ResolvedMotion } from "../visual/motion";

export interface ConflictDiffDialogProps {
  open: boolean;
  fileName: string;
  currentContent: string;
  diskContent: string;
  resolvedMotion: ResolvedMotion;
  messages: Messages;
  onSaveCopy: () => void;
  onKeepCurrent: () => void;
  onLoadDisk: () => void;
  onClose: () => void;
}

export function ConflictDiffDialog({
  open,
  fileName,
  currentContent,
  diskContent,
  resolvedMotion,
  messages,
  onSaveCopy,
  onKeepCurrent,
  onLoadDisk,
  onClose,
}: ConflictDiffDialogProps) {
  const panelDurationMs = getMotionDurationMs(resolvedMotion, "panel");
  const { mounted, closing } = useAnimatedPresence(open, panelDurationMs);

  const diff = useMemo(
    () => (mounted ? computeConflictDiff(currentContent, diskContent, 2) : null),
    [mounted, currentContent, diskContent]
  );

  if (!mounted || !diff) {
    return null;
  }

  const handleClose = () => {
    if (!closing) {
      onClose();
    }
  };

  return (
    <div
      className="arolia-modal-backdrop"
      data-closing={closing || undefined}
      onClick={handleClose}
    >
      <div
        className="arolia-diff-modal"
        role="dialog"
        aria-modal="true"
        aria-label={messages.conflictDiffTitle(fileName)}
        data-closing={closing || undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="arolia-diff-header">
          <div className="arolia-diff-title-group">
            <h2 className="arolia-diff-title">{messages.conflictDiffTitle(fileName)}</h2>
            <div className="arolia-diff-legend">
              <span className="arolia-diff-legend-item" data-kind="removed">
                − {messages.conflictLegendCurrent}
              </span>
              <span className="arolia-diff-legend-item" data-kind="added">
                + {messages.conflictLegendDisk}
              </span>
              <span className="arolia-diff-stats">
                {messages.conflictStatsLabel(diff.removedCount, diff.addedCount)}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="arolia-icon-btn"
            aria-label={messages.closeLabel}
            onClick={handleClose}
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        <div className="arolia-diff-body">
          {diff.hunks.length === 0 ? (
            <div className="arolia-diff-empty">{messages.conflictNoVisibleDiff}</div>
          ) : (
            diff.hunks.map((hunk, hunkIdx) => (
              <div key={`${hunk.currentStart}-${hunk.diskStart}-${hunkIdx}`} className="arolia-diff-hunk">
                <div className="arolia-diff-hunk-head">
                  @@ L{hunk.currentStart} → L{hunk.diskStart} @@
                </div>
                {hunk.lines.map((line, lineIdx) => (
                  <div
                    key={`${hunkIdx}-${lineIdx}`}
                    className="arolia-diff-line"
                    data-kind={line.kind}
                  >
                    <span className="arolia-diff-gutter">
                      {line.kind === "removed" ? "−" : line.kind === "added" ? "+" : " "}
                    </span>
                    <span className="arolia-diff-text">{line.text || " "}</span>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="arolia-diff-actions">
          <button type="button" className="arolia-btn" onClick={onSaveCopy}>
            {messages.conflictSaveCopyBtn}
          </button>
          <div className="arolia-diff-actions-right">
            <button type="button" className="arolia-btn" onClick={onKeepCurrent}>
              {messages.externalKeepCurrentBtn}
            </button>
            <button
              type="button"
              className="arolia-btn arolia-btn-primary"
              onClick={onLoadDisk}
            >
              {messages.conflictLoadDiskBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
