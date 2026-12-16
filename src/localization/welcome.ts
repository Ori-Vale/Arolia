// ===============================================================================================
// 欢迎引导文档 (localization/welcome)
// ===============================================================================================
// 职责：向初始欢迎标签提供中英双语 Markdown 短文，方便用户直接阅读与试写。
// 边界：保持简洁轻量，不依赖外部磁盘文件。

import type { ResolvedLocale } from "./messages";

const ZH_CN_WELCOME = `# 欢迎使用 Arolia

点击任意段落即可在**排版模式**下直接阅读与编辑，也可以点击右上角「源码」或按下 \`⌘/\` 随时切回 Markdown 原文。

- 按下 \`⌘O\` 打开磁盘上的 \`.md\` 文件，或直接把文件拖进窗口
- 按下 \`⌘S\` 保存当前文档
- 按下 \`⌘\\\` 展开或收起大纲浮层
- 按下 \`⌥⌘P\` 显示或隐藏底部路径栏
- 按住 \`⌘\` 点击链接打开网页或本地文档，也可在设置中改为直接点击
`;

const EN_WELCOME = `# Welcome to Arolia

Click anywhere to read and edit directly in **Rich** mode, or press \`⌘/\` to switch between Rich and Source editing.

- Press \`⌘O\` or drag a \`.md\` file into the window to open it
- Press \`⌘S\` to save changes
- Press \`⌘\\\` to toggle the outline popover
- Press \`⌥⌘P\` to toggle the bottom path bar
- \`⌘ + Click\` a link to open webpages or local documents, or switch to single click in Settings
`;

/// 返回与当前界面语言对应的欢迎引导文档。
export function getWelcomeMarkdown(locale: ResolvedLocale): string {
  return locale === "zh_CN" ? ZH_CN_WELCOME : EN_WELCOME;
}
