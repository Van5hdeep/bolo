/**
 * Speech out. Replies are spoken by the server voice (Gnani Timbre, a natural Indian female
 * voice) when the server has it, and by the best voice the browser has otherwise. If the
 * server voice fails, the reply falls back to the browser voice; every reply is always
 * shown as text too.
 */
import type { Lang } from '../domain/types'
import { hasServerVoice } from '../engine/language'
import { serverTts } from './api'

export const ttsSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

const RATE = 0.95

/**
 * Text as it should be said aloud: letters of medical abbreviations are spelled out, since a
 * voice would otherwise try to pronounce "Hb" or "PHC" as words.
 */
export function forSpeech(text: string, lang: Lang): string {
  const say =
    lang === 'hi'
      ? { BP: 'बी पी', Hb: 'एच बी', TT: 'टी टी', Td: 'टी डी', PHC: 'पी एच सी', IFA: 'आई एफ ए', ANC: 'ए एन सी' }
      : lang === 'en'
        ? { BP: 'B P', Hb: 'H B', TT: 'T T', Td: 'T D', PHC: 'P H C', IFA: 'I F A', ANC: 'A N C' }
        : null
  const spelled = say ? text.replace(/\b(BP|Hb|TT|Td|PHC|IFA|ANC)\b/g, (m) => say[m as keyof typeof say]) : text
  return spelled.replace(/\s+/g, ' ').trim()
}

const norm = (l: string) => l.replace('_', '-').toLowerCase()

const FEMALE = /swara|neerja|kalpana|heera|lekha|veena|aditi|priya|sapna|kajal|ananya|zira|female|हिन्दी|हिंदी/i
const MALE = /hemant|ravi\b|prabhat|rishi|madhur|sundar|david|mark\b|alex|james|male\b/i

/** Best installed browser voice for the language, or null. Hindi never falls back to an English voice. */
export function pickVoice(lang: Lang, voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!ttsSupported()) return null
  const all = voices ?? window.speechSynthesis.getVoices()
  const want = lang === 'hi' ? 'hi-in' : 'en-in'
  const exact = all.filter((v) => norm(v.lang) === want)
  const sameLanguage = all.filter((v) => norm(v.lang).startsWith(lang))
  const pool = exact.length ? exact : sameLanguage
  if (!pool.length) return null
  // natural / network voices sound clearest; prefer a female voice, then the browser default
  const rank = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online|google/i.test(v.name) ? 3 : 0) +
    (v.localService ? 0 : 1) +
    (FEMALE.test(v.name) ? 4 : 0) -
    (MALE.test(v.name) && !FEMALE.test(v.name) ? 4 : 0) +
    (v.default ? 0.5 : 0)
  return [...pool].sort((a, b) => rank(b) - rank(a))[0]
}

export interface Speaker {
  /** Queue a line. Returns false when nothing can speak it (no server voice and no browser voice). */
  speak(text: string, lang: Lang): boolean
  cancel(): void
  hasVoice(lang: Lang): boolean
}

export interface ServerVoice {
  /** true while the server voice should be tried first for this language */
  enabled(lang: Lang): boolean
  /** called when the server voice failed in a way that will keep failing (no access, not configured) */
  disable(reason: string): void
}

const CACHE_LIMIT = 40

/** `onBusy(true)` while anything is queued or playing, `onBusy(false)` when the queue is empty. */
export function createSpeaker(onBusy: (busy: boolean) => void, server?: ServerVoice): Speaker {
  let pending = 0
  let generation = 0
  let chain: Promise<void> = Promise.resolve()
  let abort: AbortController | null = null
  let audio: HTMLAudioElement | null = null
  const cache = new Map<string, Promise<string>>()

  const audioUrl = (text: string, lang: Lang, signal: AbortSignal): Promise<string> => {
    const key = `${lang}|${text}`
    const hit = cache.get(key)
    if (hit) return hit
    const p = serverTts(text, lang, signal).then((blob) => URL.createObjectURL(blob))
    cache.set(key, p)
    p.catch(() => cache.delete(key))
    if (cache.size > CACHE_LIMIT) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) {
        const url = cache.get(oldest)
        cache.delete(oldest)
        void url?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined)
      }
    }
    return p
  }

  const playUrl = (url: string): Promise<void> =>
    new Promise((resolve) => {
      const a = new Audio(url)
      audio = a
      a.onended = () => resolve()
      a.onerror = () => resolve()
      a.play().catch(() => resolve())
    })

  const speakInBrowser = (text: string, lang: Lang): Promise<void> =>
    new Promise((resolve) => {
      const voice = pickVoice(lang)
      if (!voice || !ttsSupported()) return resolve()
      const u = new SpeechSynthesisUtterance(text)
      u.voice = voice
      u.lang = voice.lang
      u.rate = RATE
      u.onend = () => resolve()
      u.onerror = () => resolve()
      window.speechSynthesis.speak(u)
    })

  const playOne = async (text: string, lang: Lang, gen: number) => {
    if (gen !== generation) return
    const spoken = forSpeech(text, lang)
    if (server?.enabled(lang) && hasServerVoice(lang)) {
      try {
        abort = new AbortController()
        const url = await audioUrl(spoken, lang, abort.signal)
        if (gen !== generation) return
        await playUrl(url)
        return
      } catch (e) {
        if (gen !== generation) return
        const status = (e as { status?: number }).status
        // no access or not configured will not fix itself: stop asking the server
        if (status === 403 || status === 503 || status === 404) server.disable(`status ${status}`)
      }
    }
    if (gen === generation) await speakInBrowser(spoken, lang)
  }

  return {
    speak(text, lang) {
      if (!text.trim()) return false
      const canServer = !!server?.enabled(lang) && hasServerVoice(lang)
      if (!canServer && !pickVoice(lang)) return false
      const gen = generation
      pending += 1
      if (pending === 1) onBusy(true)
      chain = chain
        .then(() => playOne(text, lang, gen))
        .catch(() => undefined)
        .then(() => {
          if (gen !== generation) return // cancelled lines report late; ignore them
          pending = Math.max(0, pending - 1)
          if (pending === 0) onBusy(false)
        })
      return true
    },
    cancel() {
      generation += 1
      pending = 0
      abort?.abort()
      abort = null
      if (audio) {
        audio.pause()
        audio = null
      }
      if (ttsSupported()) window.speechSynthesis.cancel()
      chain = Promise.resolve()
      onBusy(false)
    },
    hasVoice(lang) {
      return (!!server?.enabled(lang) && hasServerVoice(lang)) || pickVoice(lang) !== null
    },
  }
}
