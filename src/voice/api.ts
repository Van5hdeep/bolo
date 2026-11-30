/** Calls to the app's own server (/api). The Gnani key lives there; the browser never sees it. */
import type { Lang } from '../domain/types'

export interface Health {
  stt: boolean
  tts: boolean
  /** Gemini is configured: any language can be understood */
  llm: boolean
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function fetchHealth(): Promise<Health> {
  try {
    const res = await fetch('/api/health')
    if (!res.ok) return { stt: false, tts: false, llm: false }
    const j = (await res.json()) as Partial<Health>
    return { stt: !!j.stt, tts: !!j.tts, llm: !!j.llm }
  } catch {
    return { stt: false, tts: false, llm: false }
  }
}

async function failure(res: Response): Promise<ApiError> {
  let message = `HTTP ${res.status}`
  try {
    const j = (await res.json()) as { message?: string; error?: string }
    message = j.message ?? j.error ?? message
  } catch {
    // keep the status text
  }
  return new ApiError(res.status, message)
}

/** Spoken audio (MP3) for a reply. */
export async function serverTts(text: string, lang: Lang, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang }),
    signal,
  })
  if (!res.ok) throw await failure(res)
  return res.blob()
}

export interface Transcript {
  text: string
  /** the language Gnani heard, when it can tell */
  language: Lang | null
}

/** Transcript of a WAV clip. `lang` may be 'auto' to detect the language; `hints` are names from her register. */
export async function serverStt(wav: Uint8Array, lang: Lang | 'auto', hints: string[] = []): Promise<Transcript> {
  const hintParam = hints.length ? `&hints=${encodeURIComponent(JSON.stringify(hints.slice(0, 40)))}` : ''
  const res = await fetch(`/api/stt?lang=${lang}${hintParam}`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: wav as BlobPart,
  })
  if (!res.ok) throw await failure(res)
  const j = (await res.json()) as { text?: string; language?: Lang | null }
  return { text: (j.text ?? '').trim(), language: j.language ?? null }
}
