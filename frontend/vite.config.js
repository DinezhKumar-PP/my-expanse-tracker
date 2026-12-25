import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The browser only talks to these servers, which pass /api calls on to Spring Boot.
const backend = 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: { '/api': backend },
  },
  // The front door for a public address (npm run share). It has only the finished build, not the project's files,
  // and it marks every request, so that the backend knows who comes from outside.
  preview: {
    port: 4174,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: { '/api': { target: backend, headers: { 'x-from-outside': 'yes' } } },
  },
})
