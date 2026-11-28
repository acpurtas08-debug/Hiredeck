import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // Ports aus der gemeinsamen .env im Repo-Root
  const env = loadEnv(mode, "..", "");
  const backendPort = env.BACKEND_PORT || "8000";
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      port: Number(env.FRONTEND_PORT || 3000),
      strictPort: true,
      proxy: { "/api": `http://127.0.0.1:${backendPort}` },
    },
  };
});
