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
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
