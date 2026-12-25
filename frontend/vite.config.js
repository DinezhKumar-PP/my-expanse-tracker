import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    // The browser only talks to this server, which passes /api calls on to Spring Boot.
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
})
