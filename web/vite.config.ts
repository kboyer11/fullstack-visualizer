import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    watch: process.env.VITE_POLLING ? { usePolling: true, interval: 300 } : undefined,
    // The browser calls /api/seats; Vite forwards it to the API as /seats.
    proxy: {
      "/api": {
        target: process.env.API_URL ?? "http://localhost:3000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      // The architecture tour: through the load balancer, or straight to one server.
      "/tour": {
        target: process.env.TOUR_URL ?? "http://localhost:8080",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/tour/, ""),
      },
      "/one-server": {
        target: process.env.ONE_SERVER_URL ?? "http://localhost:3001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/one-server/, ""),
      },
    },
  },
});
