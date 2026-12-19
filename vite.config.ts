import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

// Em desenvolvimento (npm run dev) serve as funções de /api como a Vercel faz em produção.
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const m = url.pathname.match(/^\/api\/(quote|search)$/)
        if (!m) return next()
        try {
          const mod = await server.ssrLoadModule(`/api/${m[1]}.ts`)
          const query = Object.fromEntries(url.searchParams)
          const r = Object.assign(res, {
            status(c: number) { res.statusCode = c; return r },
            json(b: unknown) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)) },
          })
          await mod.default({ headers: req.headers, query }, r)
        } catch (e) {
          res.statusCode = 500
          res.end(String(e))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
  test: { include: ['tests/unit/**/*.test.ts'] },
})
