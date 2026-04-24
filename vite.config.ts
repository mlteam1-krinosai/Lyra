import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    // Hostnames only (no https://). Leading dot allows any *.ngrok-free.dev tunnel.
    allowedHosts: [".ngrok-free.dev", ".ngrok.io"],
    // When ngrok points at this port (8080), the browser must not call FastAPI on the same
    // public host (that hits Vite). Use VITE_FASTAPI_URL=/api/rag so fetches stay same-origin
    // and forward to uvicorn on 8000.
    proxy: {
      "/api/rag": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        rewrite: (p) => {
          const stripped = p.replace(/^\/api\/rag/, "");
          return stripped.startsWith("/") ? stripped : `/${stripped}`;
        },
      },
    },
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom"],
  },
});
