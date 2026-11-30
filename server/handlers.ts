/**
 * The app's three server routes, written once as plain functions so the same code runs in the
 * Vite dev server, `vite preview` and the Vercel functions in /api.
 *
 *   GET  /api/health   which optional services are configured (booleans only, never a key)
 *   POST /api/stt      raw audio body (wav, mp3, ogg, flac, aac, m4a), ?lang=hi|en  ->  { text }
 *   POST /api/tts      { text, lang }                                              ->  audio/mpeg
 */
import { isConfigured, isTtsAllowed, supportedAudio, synthesize, transcribe } from './gnani.ts'
import type { Env, Lang } from './gnani.ts'

export interface ApiRequest {
  method: string
  /** path without the query, e.g. /api/tts */
  path: string
  query: URLSearchParams
  headers: Record<string, string | undefined>
  body: Uint8Array
}

export interface ApiResponse {
  status: number
  headers: Record<string, string>
  body: Uint8Array | string
}

export const MAX_AUDIO_BYTES = 2_000_000
export const MAX_TEXT_CHARS = 700

const json = (status: number, data: unknown): ApiResponse => ({
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(data),
})

const asLang = (v: unknown): Lang => (v === 'en' ? 'en' : 'hi')

/** Browsers always send Origin on cross-site fetches; refuse any that is not this site. */
function sameOrigin(req: ApiRequest): boolean {
  const origin = req.headers.origin
  const host = req.headers.host
  if (!origin || !host) return true
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export async function handleApi(req: ApiRequest, env: Env): Promise<ApiResponse> {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' })

  if (req.path === '/api/health') {
    if (req.method !== 'GET') return json(405, { error: 'method not allowed' })
    const ready = isConfigured(env)
    return json(200, { stt: ready, tts: isTtsAllowed(env), provider: ready ? 'gnani' : null })
  }

  if (req.path === '/api/tts') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    if (!isConfigured(env)) return json(503, { error: 'not-configured' })
    let data: { text?: unknown; lang?: unknown }
    try {
      data = JSON.parse(new TextDecoder().decode(req.body)) as typeof data
    } catch {
      return json(400, { error: 'bad-request', message: 'body must be JSON' })
    }
    const text = typeof data.text === 'string' ? data.text.trim() : ''
    if (!text) return json(400, { error: 'bad-request', message: 'text is required' })
    if (text.length > MAX_TEXT_CHARS) return json(413, { error: 'too-long' })
    const r = await synthesize(env, text, asLang(data.lang))
    if (!r.ok) {
      if (r.status === 403) return json(403, { error: 'tts-not-allowed', message: r.message })
      return json(r.status === 429 ? 429 : 502, { error: 'upstream', message: r.message })
    }
    return {
      status: 200,
      headers: { 'Content-Type': r.value.contentType, 'Cache-Control': 'private, max-age=3600' },
      body: r.value.audio,
    }
  }

  if (req.path === '/api/stt') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    if (!isConfigured(env)) return json(503, { error: 'not-configured' })
    const contentType = req.headers['content-type'] ?? ''
    if (!supportedAudio(contentType)) {
      return json(415, { error: 'unsupported-audio', message: 'send wav, mp3, ogg, flac, aac or m4a' })
    }
    if (req.body.length === 0) return json(400, { error: 'bad-request', message: 'empty audio' })
    if (req.body.length > MAX_AUDIO_BYTES) return json(413, { error: 'too-large' })
    const r = await transcribe(env, req.body, contentType, asLang(req.query.get('lang')))
    if (!r.ok) return json(r.status === 429 ? 429 : 502, { error: 'upstream', message: r.message })
    return json(200, { text: r.value.text, language: r.value.language ?? null })
  }

  return json(404, { error: 'not found' })
}
