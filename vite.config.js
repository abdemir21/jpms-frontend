import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 5173 is already whitelisted in the backend CORS_ORIGINS.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: "127.0.0.1" },
  // Vitest: `npm test`. Tests run in a simulated browser (jsdom) and mock the API, so no backend is needed.
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
    css: false,
  },
});
