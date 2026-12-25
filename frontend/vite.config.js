import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The browser only talks to these servers, which pass /api calls on to Spring Boot.
const backend = 'http://127.0.0.1:8080'

/** Nobody sends a password in the clear because the s in https was left out. */
const onlyHttps = {
  name: 'only-https',
  configurePreviewServer({ middlewares }) {
    middlewares.use((request, response, next) => {
      if (request.headers['x-forwarded-proto'] !== 'http') return next()
      response.writeHead(301, { Location: `https://${request.headers.host}${request.url}` }).end()
    })
  },
}

export default defineConfig({
  plugins: [react(), onlyHttps],
  server: {
    port: 5174,
    proxy: { '/api': backend },
  },
  // The front door for a public address (npm run share). It has only the finished build, not the project's files,
  // and it marks every request, so that the backend knows who comes from outside.
  preview: {
    port: 4174,
    strictPort: true,
    headers: { 'Strict-Transport-Security': 'max-age=31536000' },
    proxy: { '/api': { target: backend, headers: { 'x-from-outside': 'yes' } } },
  },
})
