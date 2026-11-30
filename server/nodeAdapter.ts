/** Connects the plain handlers to Node's request/response objects (Vite and Vercel both use them). */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { MAX_AUDIO_BYTES, handleApi } from './handlers.ts'
import type { GeminiEnv } from './gemini.ts'

async function readBody(req: IncomingMessage, limit: number): Promise<Uint8Array | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = chunk as Buffer
    size += buf.length
    if (size > limit) return null
    chunks.push(buf)
  }
  return new Uint8Array(Buffer.concat(chunks))
}

export async function serveApi(req: IncomingMessage, res: ServerResponse, env: GeminiEnv, pathOverride?: string): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const body = req.method === 'GET' ? new Uint8Array() : await readBody(req, MAX_AUDIO_BYTES + 1024)
  if (body === null) {
    res.statusCode = 413
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'too-large' }))
    return
  }
  const headers: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(', ') : v
  const out = await handleApi(
    { method: req.method ?? 'GET', path: pathOverride ?? url.pathname, query: url.searchParams, headers, body },
    env,
  )
  res.statusCode = out.status
  for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v)
  res.end(typeof out.body === 'string' ? out.body : Buffer.from(out.body))
}
