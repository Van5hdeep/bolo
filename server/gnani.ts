/**
 * Gnani Vachana client (speech to text and text to speech). Server side only: the API key
 * comes from the environment and is never sent to the browser.
 * Docs: https://docs.gnani.ai/api/TTS/tts-inference and https://docs.gnani.ai/api/STT/speech-to-text
 */
export interface Env {
  GNANI_API_KEY?: string
  GNANI_TTS_MODEL?: string
  GNANI_TTS_VOICE?: string
  GNANI_STT_MODEL?: string
}

export type Lang = 'hi' | 'en' | 'mr' | 'bn' | 'gu' | 'ta' | 'te' | 'kn' | 'ml' | 'pa' | 'as' | 'or'

/** Languages Gnani can listen to and speak (Assamese and Odia are not covered). */
const GNANI: Partial<Record<Lang, string>> = {
  hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', pa: 'pa-IN', ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN',
}
export const gnaniCode = (l: Lang): string | null => GNANI[l] ?? null
export const LANGS = ['hi', 'en', 'mr', 'bn', 'gu', 'ta', 'te', 'kn', 'ml', 'pa', 'as', 'or']
export const asLang = (v: unknown): Lang | null => (typeof v === 'string' && LANGS.includes(v) ? (v as Lang) : null)
/** Map a Gnani language code (hi-IN) back to ours (hi). */
export const fromGnani = (code: string | null | undefined): Lang | null => asLang((code ?? '').split('-')[0].toLowerCase())

const BASE = 'https://api.vachana.ai'

export const isConfigured = (env: Env): boolean => !!env.GNANI_API_KEY?.trim()

export type Result<T> = { ok: true; value: T } | { ok: false; status: number; message: string }

/** Timbre v3.0 voices speak every Indian language, so one female voice covers Hindi and English. */
const DEFAULT_MODEL = 'timbre-v3.0'
const DEFAULT_VOICE = 'Priyasharm'
/** Used if the account cannot use the v3.0 voice: one per language from the v2.5 catalog. */
const FALLBACK = {
  model: 'timbre-v2.5',
  voice: { hi: 'Nalini', en: 'Kaveri', mr: 'Zahira', bn: 'Kirra', gu: 'Falak', pa: 'Mehuli', ta: 'Asmita', te: 'Suhana', kn: 'Saanvi', ml: 'Reshma' } as Partial<Record<Lang, string>>,
}

// ---------------------------------------------------------------- shared

/** The API allows one active request at a time per key, so calls are run one after another. */
let tail: Promise<unknown> = Promise.resolve()
export function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job)
  tail = run.catch(() => undefined)
  return run
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function errorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text()
    const j = JSON.parse(text) as {
      message?: string
      error?: { message?: string } | string
      detail?: { message?: string } | unknown[]
    }
    if (typeof j.message === 'string') return j.message
    if (typeof j.error === 'object' && j.error?.message) return j.error.message
    if (typeof j.error === 'string') return j.error
    if (j.detail && !Array.isArray(j.detail) && typeof j.detail === 'object' && 'message' in j.detail) {
      return String(j.detail.message)
    }
    return text.slice(0, 200)
  } catch {
    return `HTTP ${res.status}`
  }
}

/** fetch with one retry when the API says another request is still active (429). */
async function call(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init)
  if (res.status !== 429) return res
  await sleep(800)
  return fetch(url, init)
}

// ---------------------------------------------------------------- text to speech

export interface Speech {
  audio: Uint8Array
  contentType: string
}

let useFallbackVoice = false
/** Set when Gnani says this key has no text-to-speech access, so we stop asking. */
let ttsDenied = false
export const isTtsAllowed = (env: Env): boolean => isConfigured(env) && !ttsDenied

async function tts(env: Env, text: string, lang: Lang, model: string, voice: string): Promise<Response> {
  const code = gnaniCode(lang) ?? 'en-IN'
  return call(`${BASE}/api/v1/tts/inference`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key-ID': env.GNANI_API_KEY ?? '' },
    body: JSON.stringify({
      text,
      model,
      voice,
      // Hindi replies mix Devanagari with a few Latin words; "auto" reads that as Hinglish.
      language: lang === 'hi' ? 'auto' : code,
      speed: 1.0,
      audio_config: { sample_rate: 24000, num_channels: 1, sample_width: 2, container: 'mp3', bitrate: '64k' },
    }),
  })
}

export function synthesize(env: Env, text: string, lang: Lang): Promise<Result<Speech>> {
  return serial(async () => {
    if (!isConfigured(env)) return { ok: false, status: 503, message: 'Gnani is not configured' }
    if (!gnaniCode(lang)) return { ok: false, status: 422, message: 'No Gnani voice for this language' }
    if (ttsDenied) return { ok: false, status: 403, message: 'Text-to-speech is not enabled for this API key' }
    const model = env.GNANI_TTS_MODEL?.trim() || DEFAULT_MODEL
    const voice = env.GNANI_TTS_VOICE?.trim() || DEFAULT_VOICE
    try {
      let res: Response
      if (useFallbackVoice) {
        res = await tts(env, text, lang, FALLBACK.model, FALLBACK.voice[lang] ?? 'Nalini')
      } else {
        res = await tts(env, text, lang, model, voice)
        // a rejected model/voice (400) or scope (403): fall back to the v2.5 catalog and remember it
        if ((res.status === 400 || res.status === 403) && model !== FALLBACK.model) {
          const retry = await tts(env, text, lang, FALLBACK.model, FALLBACK.voice[lang] ?? 'Nalini')
          if (retry.ok) {
            useFallbackVoice = true
            res = retry
          }
        }
      }
      if (!res.ok) {
        if (res.status === 403) ttsDenied = true
        return { ok: false, status: res.status, message: await errorMessage(res) }
      }
      const audio = new Uint8Array(await res.arrayBuffer())
      return { ok: true, value: { audio, contentType: res.headers.get('content-type') ?? 'audio/mpeg' } }
    } catch (e) {
      return { ok: false, status: 502, message: e instanceof Error ? e.message : 'network error' }
    }
  })
}

// ---------------------------------------------------------------- speech to text

/**
 * Words Prisma should expect: the medical terms the worker uses plus the names of women she
 * has already recorded (sent by the app from her own register; never a built-in list).
 */
export function keyterms(names: string[] = []): string[] {
  const terms = ['BP', 'Hb', 'TT', 'IFA', 'PHC', 'ward', 'ASHA', 'ANC', 'booster', 'hemoglobin']
  const clean = names.map((n) => n.trim()).filter((n) => n && n.length <= 60)
  return [...new Set([...clean, ...terms])].slice(0, 200)
}

const TOPIC =
  'Antenatal care home visit recorded by an ASHA worker in India. She says the woman’s name and ward, ' +
  'month of pregnancy, blood pressure like 130 by 90, haemoglobin, TT doses, iron tablets and symptoms, ' +
  'in an Indian language, often mixed with English.'

const EXTENSIONS: Record<string, string> = {
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'audio/aac': 'aac',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
}

export const supportedAudio = (contentType: string): string | null =>
  EXTENSIONS[contentType.split(';')[0].trim().toLowerCase()] ?? null

export interface Transcript {
  text: string
  language: Lang | null
}

/** What Gnani should listen for: her chosen language plus English, or let it detect. */
function languageCodes(lang: Lang | 'auto'): string {
  if (lang === 'auto' || !gnaniCode(lang)) return 'indic-auto'
  if (lang === 'en') return 'en-IN'
  return `${gnaniCode(lang)},en-IN`
}

async function stt(env: Env, audio: Uint8Array, contentType: string, lang: Lang | 'auto', hints: string[], withContext: boolean): Promise<Response> {
  const ext = supportedAudio(contentType) ?? 'wav'
  const form = new FormData()
  form.set('audio_file', new Blob([audio as BlobPart], { type: contentType }), `speech.${ext}`)
  form.set('model', env.GNANI_STT_MODEL?.trim() || 'prisma-v3.0')
  form.set('language_code', languageCodes(lang))
  // keep English words (BP, TT) in Latin letters inside Indian-language text
  form.set('format', lang === 'en' ? 'transcribe' : 'codemix')
  if (withContext) {
    form.set('keyterms', JSON.stringify(keyterms(hints)))
    form.set('topic', TOPIC)
  }
  return call(`${BASE}/stt/v3`, { method: 'POST', headers: { 'X-API-Key-ID': env.GNANI_API_KEY ?? '' }, body: form })
}

export function transcribe(
  env: Env,
  audio: Uint8Array,
  contentType: string,
  lang: Lang | 'auto',
  hints: string[] = [],
): Promise<Result<Transcript>> {
  return serial(async () => {
    if (!isConfigured(env)) return { ok: false, status: 503, message: 'Gnani is not configured' }
    try {
      let res = await stt(env, audio, contentType, lang, hints, true)
      // if the extra context is rejected, try again with the audio alone
      if (res.status === 400) res = await stt(env, audio, contentType, lang, hints, false)
      if (!res.ok) return { ok: false, status: res.status, message: await errorMessage(res) }
      const j = (await res.json()) as { transcript?: string; detected_language_code?: string }
      return { ok: true, value: { text: (j.transcript ?? '').trim(), language: fromGnani(j.detected_language_code) } }
    } catch (e) {
      return { ok: false, status: 502, message: e instanceof Error ? e.message : 'network error' }
    }
  })
}

/** Test hook: forget a remembered fallback voice. */
export function resetGnaniState(): void {
  useFallbackVoice = false
  ttsDenied = false
}
