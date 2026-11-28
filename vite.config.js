import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 5173 is already whitelisted in the backend CORS_ORIGINS.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: "127.0.0.1" },
});
