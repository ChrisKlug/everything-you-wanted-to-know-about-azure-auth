import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Runs as its own Aspire resource, as a dev server. The browser never talks to it directly: the backend
// (https://localhost:7110) proxies every page request here, so the page, /bff and the sign-in share one origin and
// one cookie. Hot reload goes through that proxy too, so the browser opens it on the backend's port.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.PORT ?? 5173),
    strictPort: true,
    hmr: { clientPort: Number(process.env.HMR_CLIENT_PORT ?? 7110), protocol: "wss" },
  },
});
