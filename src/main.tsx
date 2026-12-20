// ===============================================================================================
// 页面启动入口 (main)
// ===============================================================================================
// 职责：加载全局外观和 Markdown 样式，再把 App 页面放进 index.html 的 root 容器。
// 边界：这里只负责启动页面，不处理文档和设置。

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./visual/tokens.css";
import "./visual/layout.css";
import "./visual/prose.css";
import "./visual/overlays.css";
import { detectDesktopPlatform } from "./bridge/platform";
import { App } from "./App";

// 首帧挂载前先标记运行平台，避免 Windows / Linux 闪出 macOS 左侧交通灯留白
document.documentElement.dataset.platform = detectDesktopPlatform();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
