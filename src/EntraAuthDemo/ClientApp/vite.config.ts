import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Built into the backend's wwwroot, so the page and /bff share one origin and one cookie.
// "npm run dev" is only for working on the front end: it forwards /bff and the sign-in callback to the backend.
const backend = process.env.BACKEND_URL ?? "https://localhost:7110";

export default defineConfig({
  plugins: [react()],
  build: { outDir: "../wwwroot", emptyOutDir: true },
  server: {
    proxy: {
      "/bff": { target: backend, secure: false },
      "/signin-oidc": { target: backend, secure: false },
    },
  },
});
