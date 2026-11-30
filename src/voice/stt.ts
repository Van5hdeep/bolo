/**
 * Speech in: a thin adapter over the browser Web Speech API (Chrome / Edge / Android Chrome).
 * Plan 3 adds a second adapter that records audio and sends it to the server (Sarvam).
 */
import type { ExtractContext, Lang } from '../domain/types'
import { parse } from '../engine/parser'

export interface Alternative {
  text: string
  /** 0 to 1; 0 means the browser did not report one */
  confidence: number
}

export interface SpeechResult {
  text: string
  confidence: number
  alternatives: Alternative[]
  /** the language the speech service heard, when it reports one */
  language?: Lang | null
}

/** network: the browser's own speech service. server: our voice server is unreachable. service: it answered with an error. busy: rate limited. */
export type SpeechErrorKind = 'permission' | 'no-mic' | 'network' | 'server' | 'service' | 'busy' | 'other'

export interface RecognizerHandlers {
  /** live text while she speaks (finished parts plus the part in progress) */
  onInterim: (text: string) => void
  /** one call per press; text is '' when nothing was heard */
  onResult: (r: SpeechResult) => void
  onError: (kind: SpeechErrorKind) => void
  /** fires once when listening has fully stopped (for the server adapter, before onResult) */
  onEnd: () => void
  /** server adapter only: the clip is being sent for transcription */
  onTranscribing?: () => void
}

export interface Recognizer {
  start(): void
  /** stop listening and deliver what was heard */
  stop(): void
  /** stop and throw away what was heard */
  abort(): void
  /**
   * While true (hold-to-talk), a pause in speech does not end the press: the browser
   * session is restarted and the text is accumulated. Set false for tap mode so a
   * pause ends it.
   */
  setKeepAlive(keep: boolean): void
}

interface SRAlternative {
  transcript: string
  confidence: number
}
interface SRResult {
  isFinal: boolean
  length: number
  [index: number]: SRAlternative
}
interface SREvent {
  results: { length: number; [index: number]: SRResult }
}
interface SRErrorEvent {
  error: string
}
interface SRInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SREvent) => void) | null
  onerror: ((e: SRErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SRConstructor = new () => SRInstance

function getCtor(): SRConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const sttSupported = (): boolean => getCtor() !== null

const WEB_SPEECH: Record<Lang, string> = {
  hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN', pa: 'pa-Guru-IN', as: 'as-IN', or: 'or-IN',
}
export const recognitionLang = (lang: Lang): string => WEB_SPEECH[lang]

function alternativesOf(r: SRResult): Alternative[] {
  const out: Alternative[] = []
  for (let i = 0; i < r.length; i++) {
    const text = (r[i].transcript ?? '').trim()
    if (text) out.push({ text, confidence: r[i].confidence ?? 0 })
  }
  return out
}

/** Join several finished segments (from restarts during a long press) into one result. */
export function combineSegments(segments: Alternative[][]): SpeechResult {
  const nonEmpty = segments.filter((s) => s.length > 0)
  if (nonEmpty.length === 0) return { text: '', confidence: 0, alternatives: [] }
  if (nonEmpty.length === 1) {
    const alts = nonEmpty[0]
    return { text: alts[0].text, confidence: alts[0].confidence, alternatives: alts }
  }
  const text = nonEmpty.map((s) => s[0].text).join(' ')
  const known = nonEmpty.map((s) => s[0].confidence).filter((c) => c > 0)
  const confidence = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0
  return { text, confidence, alternatives: [{ text, confidence }] }
}

export function createRecognizer(lang: Lang, h: RecognizerHandlers): Recognizer | null {
  const Ctor = getCtor()
  if (!Ctor) return null

  let rec: SRInstance | null = null
  let finals: Alternative[][] = []
  let interim = ''
  let keepAlive = true
  let wantListening = false
  let aborted = false
  let stopped = false // stop() or abort() was called
  let errored = false
  let delivered = false

  const finish = () => {
    if (delivered) return
    delivered = true
    wantListening = false
    if (!aborted && !errored) {
      let result = combineSegments(finals)
      if (!result.text && interim.trim()) {
        // the browser ended without finalising; use what was on screen
        result = { text: interim.trim(), confidence: 0, alternatives: [{ text: interim.trim(), confidence: 0 }] }
      }
      h.onResult(result)
    }
    h.onEnd()
  }

  const open = () => {
    const r = new Ctor()
    r.lang = recognitionLang(lang)
    r.continuous = false
    r.interimResults = true
    r.maxAlternatives = 3
    r.onresult = (e) => {
      const nowFinals: Alternative[][] = []
      let nowInterim = ''
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) nowFinals.push(alternativesOf(res))
        else nowInterim += res[0]?.transcript ?? ''
      }
      // each browser session reports its own results; keep earlier sessions' finals
      sessionFinals = nowFinals
      interim = nowInterim
      const shown = [...finals, ...sessionFinals].map((s) => s[0]?.text ?? '').concat(interim)
      h.onInterim(shown.join(' ').replace(/\s+/g, ' ').trim())
    }
    r.onerror = (e) => {
      const err = e.error
      if (err === 'no-speech' || err === 'aborted') return // handled in onend as "nothing heard"
      errored = true
      if (err === 'not-allowed' || err === 'service-not-allowed') h.onError('permission')
      else if (err === 'audio-capture') h.onError('no-mic')
      else if (err === 'network') h.onError('network')
      else h.onError('other')
    }
    r.onend = () => {
      finals = [...finals, ...sessionFinals]
      sessionFinals = []
      if (wantListening && keepAlive && !stopped && !errored) {
        try {
          open()
          return
        } catch {
          // could not restart: fall through and deliver what we have
        }
      }
      finish()
    }
    rec = r
    r.start()
  }

  let sessionFinals: Alternative[][] = []

  return {
    start() {
      finals = []
      sessionFinals = []
      interim = ''
      aborted = stopped = errored = delivered = false
      wantListening = true
      try {
        open()
      } catch {
        errored = true
        h.onError('other')
        finish()
      }
    },
    stop() {
      stopped = true
      wantListening = false
      try {
        rec?.stop()
      } catch {
        finish()
      }
    },
    abort() {
      aborted = true
      stopped = true
      wantListening = false
      try {
        rec?.abort()
      } catch {
        finish()
      }
    },
    setKeepAlive(keep: boolean) {
      keepAlive = keep
    },
  }
}

/**
 * Of the alternatives the browser offers, pick the one the parser can extract the most
 * fields from (a mis-heard number or keyword usually drops out of the other readings).
 * Ties go to the browser's own first choice.
 */
export function pickBestAlternative(alts: Alternative[], ctx: ExtractContext): Alternative | null {
  if (alts.length === 0) return null
  let best = alts[0]
  let bestScore = -1
  for (const alt of alts) {
    const ex = parse(alt.text, { expected: ctx.expected, allowName: ctx.allowName })
    const score =
      (ex.name ? 1 : 0) +
      (ex.ward != null ? 1 : 0) +
      (ex.gestationMonth != null ? 1 : 0) +
      (ex.bpSystolic != null ? 1 : 0) +
      (ex.hbTested != null ? 1 : 0) +
      (ex.hb != null ? 1 : 0) +
      (ex.ttDoses != null ? 1 : 0) +
      (ex.ifaStatus != null ? 1 : 0) +
      (ex.weightKg != null ? 1 : 0) +
      (ex.symptoms?.length ?? 0)
    if (score > bestScore) {
      best = alt
      bestScore = score
    }
  }
  return best
}
