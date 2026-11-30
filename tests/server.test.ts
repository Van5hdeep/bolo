import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keyterms, resetGnaniState } from '../server/gnani.ts'
import type { Env } from '../server/gnani.ts'
import { MAX_AUDIO_BYTES, MAX_TEXT_CHARS, handleApi } from '../server/handlers.ts'
import type { ApiRequest } from '../server/handlers.ts'

const KEY = 'test-key-123'
const env: Env = { GNANI_API_KEY: KEY }
const enc = new TextEncoder()

const req = (over: Partial<ApiRequest> & { path: string }): ApiRequest => ({
  method: 'GET',
  query: new URLSearchParams(),
  headers: {},
  body: new Uint8Array(),
  ...over,
})
const tts = (body: unknown, extra: Partial<ApiRequest> = {}) =>
  req({ path: '/api/tts', method: 'POST', body: enc.encode(JSON.stringify(body)), ...extra })
const stt = (over: Partial<ApiRequest> = {}) =>
  req({ path: '/api/stt', method: 'POST', headers: { 'content-type': 'audio/wav' }, body: new Uint8Array([1, 2, 3, 4]), ...over })

const mp3 = (bytes = 4) => new Response(new Uint8Array(bytes).fill(7), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
const jsonRes = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const bodyOf = (r: { body: Uint8Array | string }) => (typeof r.body === 'string' ? r.body : new TextDecoder().decode(r.body))

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  resetGnaniState()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('GET /api/health', () => {
  it('reports configured services and never the key', async () => {
    const r = await handleApi(req({ path: '/api/health' }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r))).toEqual({ stt: true, tts: true, provider: 'gnani' })
    expect(bodyOf(r)).not.toContain(KEY)
  })
  it('reports nothing when there is no key', async () => {
    const r = await handleApi(req({ path: '/api/health' }), {})
    expect(JSON.parse(bodyOf(r))).toEqual({ stt: false, tts: false, provider: null })
  })
})

describe('POST /api/tts', () => {
  it('asks Gnani for the v3.0 female voice and returns the audio', async () => {
    fetchMock.mockResolvedValueOnce(mp3(6))
    const r = await handleApi(tts({ text: 'BP 130', lang: 'hi' }), env)
    expect(r.status).toBe(200)
    expect(r.headers['Content-Type']).toBe('audio/mpeg')
    expect((r.body as Uint8Array).length).toBe(6)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.vachana.ai/api/v1/tts/inference')
    expect((init.headers as Record<string, string>)['X-API-Key-ID']).toBe(KEY)
    const sent = JSON.parse(init.body as string)
    expect(sent).toMatchObject({ model: 'timbre-v3.0', voice: 'Priyasharm', language: 'auto', speed: 1 })
    expect(sent.audio_config).toMatchObject({ container: 'mp3', sample_rate: 24000 })
  })

  it('uses en-IN for English', async () => {
    fetchMock.mockResolvedValueOnce(mp3())
    await handleApi(tts({ text: 'Hello', lang: 'en' }), env)
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string).language).toBe('en-IN')
  })

  it('falls back to a v2.5 voice when v3.0 is rejected, and remembers it', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonRes(400, { message: 'bad voice' }))
      .mockResolvedValueOnce(mp3())
      .mockResolvedValueOnce(mp3())
    const first = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(first.status).toBe(200)
    expect(JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string)).toMatchObject({ model: 'timbre-v2.5', voice: 'Nalini' })
    await handleApi(tts({ text: 'Hi', lang: 'en' }), env)
    expect(JSON.parse((fetchMock.mock.calls[2][1] as RequestInit).body as string)).toMatchObject({ model: 'timbre-v2.5', voice: 'Kaveri' })
  })

  it('stops asking Gnani once the key is refused for text to speech', async () => {
    fetchMock.mockResolvedValue(jsonRes(403, { detail: { error_code: 'SCOPE_NOT_ALLOWED', message: "Service 'TTS' not in allowed scopes" } }))
    const r = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(r.status).toBe(403)
    expect(JSON.parse(bodyOf(r)).error).toBe('tts-not-allowed')
    const callsSoFar = fetchMock.mock.calls.length
    const again = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(again.status).toBe(403)
    expect(fetchMock.mock.calls.length).toBe(callsSoFar) // no more upstream calls
    const health = await handleApi(req({ path: '/api/health' }), env)
    expect(JSON.parse(bodyOf(health))).toMatchObject({ stt: true, tts: false })
  })

  it('validates the request', async () => {
    expect((await handleApi(tts({ text: '  ' }), env)).status).toBe(400)
    expect((await handleApi(tts({ text: 'x'.repeat(MAX_TEXT_CHARS + 1) }), env)).status).toBe(413)
    expect((await handleApi(req({ path: '/api/tts', method: 'POST', body: enc.encode('nope') }), env)).status).toBe(400)
    expect((await handleApi(req({ path: '/api/tts', method: 'GET' }), env)).status).toBe(405)
    expect((await handleApi(tts({ text: 'Hi' }), {})).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not leak the key in an upstream error', async () => {
    fetchMock.mockResolvedValue(jsonRes(500, { message: 'We are facing technical difficulties.' }))
    const r = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(r.status).toBe(502)
    expect(bodyOf(r)).not.toContain(KEY)
  })

  it('refuses a request from another site', async () => {
    const r = await handleApi(tts({ text: 'Hi' }, { headers: { origin: 'https://evil.example', host: 'bolo.example' } }), env)
    expect(r.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
    const ok = await handleApi(tts({ text: 'Hi' }, { headers: { origin: 'https://bolo.example', host: 'bolo.example' } }), env)
    expect(ok.status).not.toBe(403)
  })
})

describe('POST /api/stt', () => {
  it('sends a Hindi clip as code-mixed Hindi and English with the names as hints', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { success: true, transcript: ' Sunita Devi, BP 130/90 ', detected_language_code: 'hi-IN' }))
    const r = await handleApi(stt({ query: new URLSearchParams('lang=hi') }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r))).toEqual({ text: 'Sunita Devi, BP 130/90', language: 'hi-IN' })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.vachana.ai/stt/v3')
    expect((init.headers as Record<string, string>)['X-API-Key-ID']).toBe(KEY)
    const form = init.body as FormData
    expect(form.get('language_code')).toBe('hi-IN,en-IN')
    expect(form.get('format')).toBe('codemix')
    expect(form.get('model')).toBe('prisma-v3.0')
    const terms = JSON.parse(form.get('keyterms') as string) as string[]
    expect(terms).toContain('Sunita Devi')
    expect(terms).toContain('सुनीता देवी')
    expect(terms).toContain('PHC')
    expect((form.get('audio_file') as File).name).toBe('speech.wav')
  })

  it('uses plain English settings for English', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { transcript: 'ok' }))
    await handleApi(stt({ query: new URLSearchParams('lang=en') }), env)
    const form = (fetchMock.mock.calls[0][1] as RequestInit).body as FormData
    expect(form.get('language_code')).toBe('en-IN')
    expect(form.get('format')).toBe('transcribe')
  })

  it('retries without the extra hints if they are rejected', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(400, { error: { type: 'INVALID_CONTEXT', message: 'bad' } })).mockResolvedValueOnce(jsonRes(200, { transcript: 'ok' }))
    const r = await handleApi(stt(), env)
    expect(JSON.parse(bodyOf(r)).text).toBe('ok')
    const retryForm = (fetchMock.mock.calls[1][1] as RequestInit).body as FormData
    expect(retryForm.get('keyterms')).toBeNull()
  })

  it('returns empty text for silence', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { success: true, transcript: '' }))
    expect(JSON.parse(bodyOf(await handleApi(stt(), env))).text).toBe('')
  })

  it('rejects WebM, empty and oversized audio before calling Gnani', async () => {
    expect((await handleApi(stt({ headers: { 'content-type': 'audio/webm;codecs=opus' } }), env)).status).toBe(415)
    expect((await handleApi(stt({ body: new Uint8Array() }), env)).status).toBe(400)
    expect((await handleApi(stt({ body: new Uint8Array(MAX_AUDIO_BYTES + 1) }), env)).status).toBe(413)
    expect((await handleApi(stt(), {})).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports an upstream failure without the key', async () => {
    fetchMock.mockResolvedValue(jsonRes(401, { detail: { error_code: 'INVALID_API_KEY', message: 'Invalid API key' } }))
    const r = await handleApi(stt(), env)
    expect(r.status).toBe(502)
    expect(bodyOf(r)).not.toContain(KEY)
  })
})

describe('misc', () => {
  it('404s unknown routes', async () => {
    expect((await handleApi(req({ path: '/api/nope' }), env)).status).toBe(404)
  })
  it('hint list stays within the 200 term limit and has every woman', () => {
    const terms = keyterms()
    expect(terms.length).toBeLessThanOrEqual(200)
    expect(terms).toContain('Jyoti Kumari')
  })
})
