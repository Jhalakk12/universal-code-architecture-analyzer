import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api/chat": {
        target: "http://localhost:8080",
        rewrite: (path) => path.replace(/^\/api\/chat/, "/chat"),
      },
      "/api": "http://localhost:3000",
    },
  },
})
