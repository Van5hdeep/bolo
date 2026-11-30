/** Calls to the app's own server (/api). The Gnani key lives there; the browser never sees it. */
import type { Lang } from '../domain/types'

export interface Health {
  stt: boolean
  tts: boolean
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
    if (!res.ok) return { stt: false, tts: false }
    const j = (await res.json()) as Partial<Health>
    return { stt: !!j.stt, tts: !!j.tts }
  } catch {
    return { stt: false, tts: false }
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

/** Transcript of a WAV clip. */
export async function serverStt(wav: Uint8Array, lang: Lang): Promise<string> {
  const res = await fetch(`/api/stt?lang=${lang}`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: wav as BlobPart,
  })
  if (!res.ok) throw await failure(res)
  const j = (await res.json()) as { text?: string }
  return (j.text ?? '').trim()
}
