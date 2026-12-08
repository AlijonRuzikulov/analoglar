import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.{crt,pem}",
        "**/.git/**",
        "**/.data/**",
        "**/server/**",
        "**/db/**",
      ],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
          maps: ["leaflet"],
          auth: ["@supabase/supabase-js"],
        },
      },
    },
  },
});
