import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 配置 React 页面开发服务器；浏览器预览和桌面窗口共用这个页面。
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
