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

/** Phones offer to install a file only if the server says that it is an app. */
const sayWhatIsAnApp = ({ middlewares }) => {
  middlewares.use((request, response, next) => {
    if (/\.apk(\?|$)/.test(request.url)) response.setHeader('Content-Type', 'application/vnd.android.package-archive')
    next()
  })
}
const androidApps = { name: 'android-apps', configureServer: sayWhatIsAnApp, configurePreviewServer: sayWhatIsAnApp }

export default defineConfig({
  plugins: [react(), onlyHttps, androidApps],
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
