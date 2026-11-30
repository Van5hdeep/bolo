/**
 * Speech out: the browser's speechSynthesis with the best Hindi (or Indian English) voice.
 * If the device has no matching voice, nothing is spoken and the caller shows a small notice;
 * every reply is always shown as text anyway.
 */
import type { Lang } from '../domain/types'

export const ttsSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window

const RATE = 0.95

const norm = (l: string) => l.replace('_', '-').toLowerCase()

/** Best installed voice for the language, or null. Hindi never falls back to an English voice. */
export function pickVoice(lang: Lang, voices?: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!ttsSupported()) return null
  const all = voices ?? window.speechSynthesis.getVoices()
  const want = lang === 'hi' ? 'hi-in' : 'en-in'
  const exact = all.filter((v) => norm(v.lang) === want)
  const sameLanguage = all.filter((v) => norm(v.lang).startsWith(lang))
  const pool = exact.length ? exact : sameLanguage
  if (!pool.length) return null
  // prefer network/neural voices, which sound clearer, then the browser default
  const rank = (v: SpeechSynthesisVoice) =>
    (/google|natural|neural|online/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1) + (v.default ? 0.5 : 0)
  return [...pool].sort((a, b) => rank(b) - rank(a))[0]
}

export interface Speaker {
  /** Queue a line. Returns false when there is no voice for the language (nothing is spoken). */
  speak(text: string, lang: Lang): boolean
  cancel(): void
  hasVoice(lang: Lang): boolean
}

/** `onBusy(true)` while anything is queued or playing, `onBusy(false)` when the queue is empty. */
export function createSpeaker(onBusy: (busy: boolean) => void): Speaker {
  let pending = 0
  let generation = 0

  const done = (gen: number) => {
    if (gen !== generation) return // cancelled lines report late; ignore them
    pending = Math.max(0, pending - 1)
    if (pending === 0) onBusy(false)
  }

  return {
    speak(text, lang) {
      if (!ttsSupported() || !text.trim()) return false
      const voice = pickVoice(lang)
      if (!voice) return false
      const u = new SpeechSynthesisUtterance(text)
      u.voice = voice
      u.lang = voice.lang
      u.rate = RATE
      const gen = generation
      u.onend = () => done(gen)
      u.onerror = () => done(gen)
      pending += 1
      if (pending === 1) onBusy(true)
      window.speechSynthesis.speak(u)
      return true
    },
    cancel() {
      if (!ttsSupported()) return
      generation += 1
      pending = 0
      window.speechSynthesis.cancel()
      onBusy(false)
    },
    hasVoice(lang) {
      return pickVoice(lang) !== null
    },
  }
}
