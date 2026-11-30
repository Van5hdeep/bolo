import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keyterms, resetGnaniState } from '../server/gnani.ts'
import { MAX_AUDIO_BYTES, MAX_TEXT_CHARS, handleApi } from '../server/handlers.ts'
import type { ApiRequest } from '../server/handlers.ts'
import { resetGeminiState, sanitize } from '../server/gemini.ts'
import type { GeminiEnv } from '../server/gemini.ts'

const KEY = 'test-key-123'
const GEM = 'gem-key-456'
const env: GeminiEnv = { GNANI_API_KEY: KEY, GEMINI_API_KEY: GEM }
const enc = new TextEncoder()

const req = (over: Partial<ApiRequest> & { path: string }): ApiRequest => ({
  method: 'GET',
  query: new URLSearchParams(),
  headers: {},
  body: new Uint8Array(),
  ...over,
})
const post = (path: string, body: unknown, extra: Partial<ApiRequest> = {}) =>
  req({ path, method: 'POST', body: enc.encode(JSON.stringify(body)), ...extra })
const tts = (body: unknown, extra: Partial<ApiRequest> = {}) => post('/api/tts', body, extra)
const stt = (over: Partial<ApiRequest> = {}) =>
  req({ path: '/api/stt', method: 'POST', headers: { 'content-type': 'audio/wav' }, body: new Uint8Array([1, 2, 3, 4]), ...over })

const mp3 = (bytes = 4) => new Response(new Uint8Array(bytes).fill(7), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
const jsonRes = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const bodyOf = (r: { body: Uint8Array | string }) => (typeof r.body === 'string' ? r.body : new TextDecoder().decode(r.body))
const sentJson = (call: number) => JSON.parse((fetchMock.mock.calls[call][1] as RequestInit).body as string)
const sentForm = (call: number) => (fetchMock.mock.calls[call][1] as RequestInit).body as FormData

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  resetGnaniState()
  resetGeminiState()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('GET /api/health', () => {
  it('reports configured services and never a key', async () => {
    const r = await handleApi(req({ path: '/api/health' }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r))).toEqual({ stt: true, tts: true, llm: true, provider: 'gnani' })
    expect(bodyOf(r)).not.toContain(KEY)
    expect(bodyOf(r)).not.toContain(GEM)
  })
  it('reports nothing when there are no keys', async () => {
    const r = await handleApi(req({ path: '/api/health' }), {})
    expect(JSON.parse(bodyOf(r))).toEqual({ stt: false, tts: false, llm: false, provider: null })
  })
  it('reports speech without the LLM when only the Gnani key is set', async () => {
    const r = await handleApi(req({ path: '/api/health' }), { GNANI_API_KEY: KEY })
    expect(JSON.parse(bodyOf(r))).toMatchObject({ stt: true, llm: false })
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
    expect(sentJson(0)).toMatchObject({ model: 'timbre-v3.0', voice: 'Priyasharm', language: 'auto', speed: 1 })
    expect(sentJson(0).audio_config).toMatchObject({ container: 'mp3', sample_rate: 24000 })
  })

  it('speaks English and the other Indian languages Gnani covers', async () => {
    fetchMock.mockResolvedValue(mp3())
    await handleApi(tts({ text: 'Hello', lang: 'en' }), env)
    await handleApi(tts({ text: 'नमस्कार', lang: 'mr' }), env)
    await handleApi(tts({ text: 'வணக்கம்', lang: 'ta' }), env)
    expect([0, 1, 2].map((i) => sentJson(i).language)).toEqual(['en-IN', 'mr-IN', 'ta-IN'])
  })

  it('says so for a language Gnani has no voice for (Assamese, Odia)', async () => {
    const r = await handleApi(tts({ text: 'নমস্কাৰ', lang: 'as' }), env)
    expect(r.status).toBe(422)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('falls back to a v2.5 voice when v3.0 is rejected, and remembers it', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(400, { message: 'bad voice' })).mockResolvedValueOnce(mp3()).mockResolvedValueOnce(mp3())
    const first = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(first.status).toBe(200)
    expect(sentJson(1)).toMatchObject({ model: 'timbre-v2.5', voice: 'Nalini' })
    await handleApi(tts({ text: 'Hi', lang: 'en' }), env)
    expect(sentJson(2)).toMatchObject({ model: 'timbre-v2.5', voice: 'Kaveri' })
  })

  it('stops asking Gnani once the key is refused for text to speech', async () => {
    fetchMock.mockResolvedValue(jsonRes(403, { detail: { error_code: 'SCOPE_NOT_ALLOWED', message: "Service 'TTS' not in allowed scopes" } }))
    const r = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(r.status).toBe(403)
    expect(JSON.parse(bodyOf(r)).error).toBe('tts-not-allowed')
    const callsSoFar = fetchMock.mock.calls.length
    const again = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(again.status).toBe(403)
    expect(fetchMock.mock.calls.length).toBe(callsSoFar)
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

  it('does not leak a key in an upstream error', async () => {
    fetchMock.mockResolvedValue(jsonRes(500, { message: 'We are facing technical difficulties.' }))
    const r = await handleApi(tts({ text: 'Hi', lang: 'hi' }), env)
    expect(r.status).toBe(502)
    expect(bodyOf(r)).not.toContain(KEY)
  })

  it('refuses a request from another site', async () => {
    const r = await handleApi(tts({ text: 'Hi' }, { headers: { origin: 'https://evil.example', host: 'bolo.example' } }), env)
    expect(r.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(mp3())
    const ok = await handleApi(tts({ text: 'Hi' }, { headers: { origin: 'https://bolo.example', host: 'bolo.example' } }), env)
    expect(ok.status).toBe(200)
  })
})

describe('POST /api/stt', () => {
  it('sends a Hindi clip as Hindi plus English, keeping English words in Latin letters', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { success: true, transcript: ' Sunita Devi, BP 130/90 ', detected_language_code: 'hi-IN' }))
    const r = await handleApi(stt({ query: new URLSearchParams('lang=hi') }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r))).toEqual({ text: 'Sunita Devi, BP 130/90', language: 'hi' })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.vachana.ai/stt/v3')
    expect((init.headers as Record<string, string>)['X-API-Key-ID']).toBe(KEY)
    const form = sentForm(0)
    expect(form.get('language_code')).toBe('hi-IN,en-IN')
    expect(form.get('format')).toBe('codemix')
    expect(form.get('model')).toBe('prisma-v3.0')
    expect((form.get('audio_file') as File).name).toBe('speech.wav')
  })

  it('detects the language when asked to ("auto"), and reports it', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { transcript: 'सुनीता, सातवां महीना', detected_language_code: 'mr-IN' }))
    const r = await handleApi(stt({ query: new URLSearchParams('lang=auto') }), env)
    expect(sentForm(0).get('language_code')).toBe('indic-auto')
    expect(JSON.parse(bodyOf(r)).language).toBe('mr')
  })

  it('listens for her language plus English, and plain English for English', async () => {
    fetchMock.mockResolvedValue(jsonRes(200, { transcript: 'ok' }))
    await handleApi(stt({ query: new URLSearchParams('lang=ta') }), env)
    await handleApi(stt({ query: new URLSearchParams('lang=en') }), env)
    expect(sentForm(0).get('language_code')).toBe('ta-IN,en-IN')
    expect(sentForm(1).get('language_code')).toBe('en-IN')
    expect(sentForm(1).get('format')).toBe('transcribe')
  })

  it('passes only names from her own register as hints, never a built-in list', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(200, { transcript: 'ok' })).mockResolvedValueOnce(jsonRes(200, { transcript: 'ok' }))
    await handleApi(stt(), env)
    let terms = JSON.parse(sentForm(0).get('keyterms') as string) as string[]
    expect(terms).toContain('PHC')
    expect(terms).not.toContain('Sunita Devi')
    await handleApi(stt({ query: new URLSearchParams({ hints: JSON.stringify(['Rekha Kumari', 'सुनीता देवी']) }) }), env)
    terms = JSON.parse(sentForm(1).get('keyterms') as string) as string[]
    expect(terms).toEqual(expect.arrayContaining(['Rekha Kumari', 'सुनीता देवी', 'PHC']))
  })

  it('retries without the extra hints if they are rejected', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(400, { error: { type: 'INVALID_CONTEXT', message: 'bad' } })).mockResolvedValueOnce(jsonRes(200, { transcript: 'ok' }))
    const r = await handleApi(stt(), env)
    expect(JSON.parse(bodyOf(r)).text).toBe('ok')
    expect(sentForm(1).get('keyterms')).toBeNull()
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

describe('POST /api/extract', () => {
  const gemini = (fields: unknown) =>
    jsonRes(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(fields) }] } }] })

  it('asks Gemini with a strict schema and returns only known fields', async () => {
    fetchMock.mockResolvedValueOnce(gemini({ name: 'सुनीता देवी', ward: 4, gestationMonth: 7, language: 'mr', hb: null, evil: 'x', symptoms: ['swelling'] }))
    const r = await handleApi(post('/api/extract', { text: 'सुनीता देवी वॉर्ड 4 सातवा महिना', expected: 'name', lang: 'hi', today: '2026-11-30' }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r)).fields).toEqual({ name: 'सुनीता देवी', ward: 4, gestationMonth: 7, language: 'mr', symptoms: ['swelling'] })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('/models/gemini-3.1-flash-lite:generateContent')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(GEM)
    const sent = sentJson(0)
    expect(sent.generationConfig.responseMimeType).toBe('application/json')
    expect(sent.generationConfig.temperature).toBe(0)
    expect(sent.systemInstruction.parts[0].text).toMatch(/never guess/i)
    expect(JSON.parse(sent.contents[0].parts[0].text)).toMatchObject({ expected: 'name', today: '2026-11-30' })
    // every schema field may be null: nothing is forced to be invented
    expect(sent.generationConfig.responseSchema.properties.age.nullable).toBe(true)
  })

  it('tries the backup model when the first is busy', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(503, { error: 'busy' })).mockResolvedValueOnce(gemini({ ward: 3 }))
    const r = await handleApi(post('/api/extract', { text: 'ward 3' }), env)
    expect(JSON.parse(bodyOf(r)).fields).toEqual({ ward: 3 })
    expect((fetchMock.mock.calls[0] as [string])[0]).toContain('gemini-3.1-flash-lite')
    expect((fetchMock.mock.calls[1] as [string])[0]).toContain('gemini-3.7-flash')
  })

  it('skips a model that ran out of quota until it may be used again', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"error":{"details":[{"retryDelay": "600s"}]}}', { status: 429 })).mockResolvedValueOnce(gemini({ ward: 3 }))
    await handleApi(post('/api/extract', { text: 'ward 3' }), env)
    fetchMock.mockClear()
    fetchMock.mockResolvedValueOnce(gemini({ ward: 4 }))
    const r = await handleApi(post('/api/extract', { text: 'ward 4' }), env)
    expect(JSON.parse(bodyOf(r)).fields).toEqual({ ward: 4 })
    // the first model is still cooling down, so the very first call goes to the second
    expect((fetchMock.mock.calls[0] as [string])[0]).toContain('gemini-3.7-flash')
  })

  it('does not try another model for a final error like a bad request', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(400, { error: 'bad schema' }))
    const r = await handleApi(post('/api/extract', { text: 'ward 3' }), env)
    expect(r.status).toBe(502)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not leak the Gemini key in a response or error', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(500, { error: 'boom' }))
    const r = await handleApi(post('/api/extract', { text: 'hello' }), env)
    expect(r.status).toBe(502)
    expect(bodyOf(r)).not.toContain(GEM)
  })

  it('validates the request and needs the key', async () => {
    expect((await handleApi(post('/api/extract', { text: '' }), env)).status).toBe(400)
    expect((await handleApi(post('/api/extract', { text: 'x'.repeat(MAX_TEXT_CHARS + 1) }), env)).status).toBe(413)
    expect((await handleApi(post('/api/extract', { text: 'hi' }), { GNANI_API_KEY: KEY })).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sanitize drops unknown keys, nulls and non-strings in lists', () => {
    expect(sanitize({ age: 24, junk: 1, name: null, counselling: ['rest', 5], notes: 'x'.repeat(500) })).toEqual({
      age: 24,
      counselling: ['rest'],
      notes: 'x'.repeat(200),
    })
    expect(sanitize('nope')).toEqual({})
  })
})

describe('misc', () => {
  it('404s unknown routes', async () => {
    expect((await handleApi(req({ path: '/api/nope' }), env)).status).toBe(404)
  })
  it('hints stay within the 200 term limit and ignore junk', () => {
    const terms = keyterms(['Rekha Kumari', '', 'x'.repeat(100), ...Array.from({ length: 300 }, (_, i) => `Woman ${i}`)])
    expect(terms.length).toBeLessThanOrEqual(200)
    expect(terms).toContain('Rekha Kumari')
    expect(terms).not.toContain('')
  })
})

describe('POST /api/translate', () => {
  const gemText = (text: string) => jsonRes(200, { candidates: [{ content: { parts: [{ text }] } }] })

  it('returns plain English from Gemini', async () => {
    fetchMock.mockResolvedValueOnce(gemText(' Sunita, ward 4, 7th month '))
    const r = await handleApi(post('/api/translate', { text: 'சுனிதா, வார்டு 4' }), env)
    expect(r.status).toBe(200)
    expect(JSON.parse(bodyOf(r))).toEqual({ text: 'Sunita, ward 4, 7th month' })
    const sent = sentJson(0)
    expect(sent.systemInstruction.parts[0].text).toMatch(/Do not add anything that was not said/)
    expect(sent.generationConfig.responseSchema).toBeUndefined()
    expect(bodyOf(r)).not.toContain(GEM)
  })

  it('validates the request and needs the key', async () => {
    expect((await handleApi(post('/api/translate', { text: ' ' }), env)).status).toBe(400)
    expect((await handleApi(post('/api/translate', { text: 'x'.repeat(MAX_TEXT_CHARS + 1) }), env)).status).toBe(413)
    expect((await handleApi(post('/api/translate', { text: 'hi' }), { GNANI_API_KEY: KEY })).status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('tries the backup model when the first is busy', async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(503, {})).mockResolvedValueOnce(gemText('ok'))
    const r = await handleApi(post('/api/translate', { text: 'हेलो' }), env)
    expect(JSON.parse(bodyOf(r)).text).toBe('ok')
  })
})
