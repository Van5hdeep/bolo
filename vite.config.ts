import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import { serveApi } from './server/nodeAdapter.ts'
import type { GeminiEnv } from './server/gemini.ts'

/** Serves /api/* (health, stt, tts) in `npm run dev` and `npm run preview`, with keys read from .env. */
function apiPlugin(env: GeminiEnv): Plugin {
  type Server = { middlewares: { use: (path: string, fn: (req: never, res: never) => void) => void } }
  const attach = (server: Server) => {
    server.middlewares.use('/api', (req, res) => {
      const r = req as Parameters<typeof serveApi>[0]
      const path = `/api${(r.url ?? '').split('?')[0]}`
      serveApi(r, res as Parameters<typeof serveApi>[1], env, path).catch(() => {
        const s = res as Parameters<typeof serveApi>[1]
        s.statusCode = 500
        s.end('{"error":"server error"}')
      })
    })
  }
  return {
    name: 'bolo-api',
    configureServer: (server) => attach(server as unknown as Server),
    configurePreviewServer: (server) => attach(server as unknown as Server),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') as GeminiEnv
  return {
    plugins: [react(), apiPlugin(env)],
    // allowedHosts: true lets the container answer on any host name or IP (Docker, a server, a tunnel).
    preview: { host: true, port: 3000, allowedHosts: true },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
