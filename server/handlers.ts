/**
 * The app's three server routes, written once as plain functions so the same code runs in the
 * Vite dev server, `vite preview` and the Vercel functions in /api.
 *
 *   GET  /api/health   which optional services are configured (booleans only, never a key)
 *   POST /api/stt      raw audio body (wav, mp3, ogg, flac, aac, m4a), ?lang=hi|en  ->  { text }
 *   POST /api/tts      { text, lang }                                              ->  audio/mpeg
 *   POST /api/sync, GET /api/registry, POST /api/sos/ack: the ANM register (./registryRoutes.ts)
 */
import { asLang, isConfigured, isTtsAllowed, supportedAudio, synthesize, transcribe } from './gnani.ts'
import { extractWithGemini, isLlmConfigured, translateWithGemini } from './gemini.ts'
import type { GeminiEnv } from './gemini.ts'
import { handleRegistry } from './registryRoutes.ts'
import type { RegistryEnv } from './registry.ts'

export type ServerEnv = GeminiEnv & RegistryEnv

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
export const MAX_TEXT_CHARS = 4000

const json = (status: number, data: unknown): ApiResponse => ({
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(data),
})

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

export async function handleApi(req: ApiRequest, env: ServerEnv): Promise<ApiResponse> {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' })

  const registryReply = await handleRegistry(req, env)
  if (registryReply) return registryReply

  if (req.path === '/api/health') {
    if (req.method !== 'GET') return json(405, { error: 'method not allowed' })
    const ready = isConfigured(env)
    return json(200, { stt: ready, tts: isTtsAllowed(env), llm: isLlmConfigured(env), provider: ready ? 'gnani' : null })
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
    const lang = asLang(data.lang) ?? 'hi'
    const r = await synthesize(env, text, lang)
    if (!r.ok) {
      if (r.status === 403) return json(403, { error: 'tts-not-allowed', message: r.message })
      if (r.status === 422) return json(422, { error: 'unsupported-language', message: r.message })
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
    const langParam = req.query.get('lang')
    const lang = langParam === 'auto' ? 'auto' : (asLang(langParam) ?? 'hi')
    const r = await transcribe(env, req.body, contentType, lang, hintsFrom(req.query.get('hints')))
    if (!r.ok) return json(r.status === 429 ? 429 : 502, { error: 'upstream', message: r.message })
    return json(200, { text: r.value.text, language: r.value.language })
  }

  if (req.path === '/api/extract') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    if (!isLlmConfigured(env)) return json(503, { error: 'not-configured' })
    let data: { text?: unknown; expected?: unknown; lang?: unknown; today?: unknown }
    try {
      data = JSON.parse(new TextDecoder().decode(req.body)) as typeof data
    } catch {
      return json(400, { error: 'bad-request', message: 'body must be JSON' })
    }
    const text = typeof data.text === 'string' ? data.text.trim() : ''
    if (!text) return json(400, { error: 'bad-request', message: 'text is required' })
    if (text.length > MAX_TEXT_CHARS) return json(413, { error: 'too-long' })
    const today = typeof data.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.today) ? data.today : new Date().toISOString().slice(0, 10)
    const r = await extractWithGemini(env, {
      text,
      expected: typeof data.expected === 'string' ? data.expected.slice(0, 30) : null,
      lang: asLang(data.lang) ?? 'hi',
      today,
    })
    if (!r.ok) return json(r.status === 429 ? 429 : 502, { error: 'upstream', message: r.message })
    return json(200, { fields: r.value })
  }

  if (req.path === '/api/translate') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    if (!isLlmConfigured(env)) return json(503, { error: 'not-configured' })
    let data: { text?: unknown }
    try {
      data = JSON.parse(new TextDecoder().decode(req.body)) as typeof data
    } catch {
      return json(400, { error: 'bad-request', message: 'body must be JSON' })
    }
    const text = typeof data.text === 'string' ? data.text.trim() : ''
    if (!text) return json(400, { error: 'bad-request', message: 'text is required' })
    if (text.length > MAX_TEXT_CHARS) return json(413, { error: 'too-long' })
    const r = await translateWithGemini(env, text)
    if (!r.ok) return json(r.status === 429 ? 429 : 502, { error: 'upstream', message: r.message })
    return json(200, { text: r.value })
  }

  return json(404, { error: 'not found' })
}

/** Names of women already in the worker's register, sent as speech hints: a JSON array, at most 40. */
function hintsFrom(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : []
  } catch {
    return []
  }
}
