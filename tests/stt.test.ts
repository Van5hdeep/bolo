import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { combineSegments, createRecognizer, pickBestAlternative, recognitionLang, sttSupported } from '../src/voice/stt'
import type { SpeechResult } from '../src/voice/stt'
import { pickVoice } from '../src/voice/tts'

describe('pickBestAlternative', () => {
  const ctx = { expected: 'bp' as const, allowName: false, lang: 'hi' as const, langAuto: false }

  it('prefers the reading the parser can use', () => {
    const best = pickBestAlternative(
      [
        { text: 'bp one thirty bye nine', confidence: 0.8 },
        { text: 'BP 130 by 90', confidence: 0.4 },
      ],
      ctx,
    )
    expect(best?.text).toBe('BP 130 by 90')
  })

  it('keeps the browser first choice on a tie', () => {
    const best = pickBestAlternative(
      [
        { text: 'hello', confidence: 0.9 },
        { text: 'hallo', confidence: 0.3 },
      ],
      ctx,
    )
    expect(best?.text).toBe('hello')
  })

  it('returns null for no alternatives', () => {
    expect(pickBestAlternative([], ctx)).toBeNull()
  })
})

describe('combineSegments', () => {
  it('keeps alternatives of a single segment', () => {
    const r = combineSegments([[{ text: 'a', confidence: 0.9 }, { text: 'b', confidence: 0.1 }]])
    expect(r.text).toBe('a')
    expect(r.alternatives).toHaveLength(2)
  })
  it('joins several segments and averages known confidences', () => {
    const r = combineSegments([[{ text: 'sunita devi', confidence: 0.8 }], [{ text: 'ward 4', confidence: 0 }], [{ text: 'bp 120 by 80', confidence: 0.6 }]])
    expect(r.text).toBe('sunita devi ward 4 bp 120 by 80')
    expect(r.confidence).toBeCloseTo(0.7)
  })
  it('is empty when nothing was heard', () => {
    expect(combineSegments([[], []])).toEqual({ text: '', confidence: 0, alternatives: [] })
  })
})

describe('language codes', () => {
  it('uses hi-IN and en-IN', () => {
    expect(recognitionLang('hi')).toBe('hi-IN')
    expect(recognitionLang('en')).toBe('en-IN')
  })
})

// ---- a fake browser recognizer, to test press handling without a microphone
type Handler = ((e: unknown) => void) | null
class FakeRecognition {
  static instances: FakeRecognition[] = []
  lang = ''
  continuous = true
  interimResults = false
  maxAlternatives = 1
  onresult: Handler = null
  onerror: Handler = null
  onend: (() => void) | null = null
  started = false
  constructor() {
    FakeRecognition.instances.push(this)
  }
  start() {
    this.started = true
  }
  stop() {
    this.started = false
    this.onend?.()
  }
  abort() {
    this.started = false
    this.onend?.()
  }
  /** emit results: each item is [isFinal, alternatives] */
  say(items: Array<[boolean, Array<[string, number]>]>) {
    const results = items.map(([isFinal, alts]) => {
      const r: Record<number, { transcript: string; confidence: number }> & { isFinal: boolean; length: number } = {
        isFinal,
        length: alts.length,
      }
      alts.forEach(([transcript, confidence], i) => (r[i] = { transcript, confidence }))
      return r
    })
    this.onresult?.({ results: Object.assign(results, { length: results.length }) })
  }
}

function setup() {
  const results: SpeechResult[] = []
  const interims: string[] = []
  const errors: string[] = []
  let ended = 0
  const rec = createRecognizer('hi', {
    onInterim: (t) => interims.push(t),
    onResult: (r) => results.push(r),
    onError: (k) => errors.push(k),
    onEnd: () => ended++,
  })!
  return { rec, results, interims, errors, ended: () => ended }
}

describe('createRecognizer (fake browser)', () => {
  beforeEach(() => {
    FakeRecognition.instances = []
    ;(globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRecognition }
  })
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window
  })

  it('detects support and configures the session', () => {
    expect(sttSupported()).toBe(true)
    const { rec } = setup()
    rec.start()
    const s = FakeRecognition.instances[0]
    expect(s.lang).toBe('hi-IN')
    expect(s.interimResults).toBe(true)
    expect(s.maxAlternatives).toBe(3)
  })

  it('reports no support when the API is missing', () => {
    ;(globalThis as unknown as { window: unknown }).window = {}
    expect(sttSupported()).toBe(false)
    expect(createRecognizer('hi', { onInterim() {}, onResult() {}, onError() {}, onEnd() {} })).toBeNull()
  })

  it('shows interim text and delivers the final result with alternatives on stop', () => {
    const { rec, results, interims, ended } = setup()
    rec.start()
    const s = FakeRecognition.instances[0]
    s.say([[false, [['sunita', 0]]]])
    expect(interims.at(-1)).toBe('sunita')
    s.say([[true, [['sunita devi', 0.8], ['sunita devi', 0.5], ['suneeta devi', 0.2]]]])
    rec.stop()
    expect(results).toHaveLength(1)
    expect(results[0].text).toBe('sunita devi')
    expect(results[0].confidence).toBe(0.8)
    expect(results[0].alternatives).toHaveLength(3)
    expect(ended()).toBe(1)
  })

  it('keeps listening across a pause while held, and joins the parts', () => {
    const { rec, results } = setup()
    rec.start()
    const first = FakeRecognition.instances[0]
    first.say([[true, [['sunita devi ward 4', 0.8]]]])
    first.onend?.() // browser ends the session at a pause
    expect(FakeRecognition.instances).toHaveLength(2) // restarted
    expect(results).toHaveLength(0) // not delivered yet
    const second = FakeRecognition.instances[1]
    second.say([[true, [['saatwa mahina', 0.6]]]])
    rec.stop()
    expect(results).toHaveLength(1)
    expect(results[0].text).toBe('sunita devi ward 4 saatwa mahina')
  })

  it('ends at the first pause in tap mode', () => {
    const { rec, results } = setup()
    rec.start()
    rec.setKeepAlive(false)
    const s = FakeRecognition.instances[0]
    s.say([[true, [['bp 120 by 80', 0.9]]]])
    s.onend?.()
    expect(FakeRecognition.instances).toHaveLength(1)
    expect(results[0].text).toBe('bp 120 by 80')
  })

  it('delivers an empty result when nothing was heard (tap mode, no-speech)', () => {
    const { rec, results, errors } = setup()
    rec.start()
    rec.setKeepAlive(false)
    const s = FakeRecognition.instances[0]
    s.onerror?.({ error: 'no-speech' })
    s.onend?.()
    expect(errors).toEqual([])
    expect(results).toEqual([{ text: '', confidence: 0, alternatives: [] }])
  })

  it('while held in silence it keeps listening, then delivers empty on release', () => {
    const { rec, results } = setup()
    rec.start()
    const s = FakeRecognition.instances[0]
    s.onerror?.({ error: 'no-speech' })
    s.onend?.()
    expect(FakeRecognition.instances).toHaveLength(2)
    expect(results).toHaveLength(0)
    rec.stop()
    expect(results).toEqual([{ text: '', confidence: 0, alternatives: [] }])
  })

  it('reports a blocked microphone and delivers no result', () => {
    const { rec, results, errors, ended } = setup()
    rec.start()
    const s = FakeRecognition.instances[0]
    s.onerror?.({ error: 'not-allowed' })
    s.onend?.()
    expect(errors).toEqual(['permission'])
    expect(results).toHaveLength(0)
    expect(ended()).toBe(1)
  })

  it('abort throws the speech away', () => {
    const { rec, results, ended } = setup()
    rec.start()
    FakeRecognition.instances[0].say([[true, [['hello', 0.9]]]])
    rec.abort()
    expect(results).toHaveLength(0)
    expect(ended()).toBe(1)
  })

  it('uses interim text when the browser ends without finalising', () => {
    const { rec, results } = setup()
    rec.start()
    rec.setKeepAlive(false)
    const s = FakeRecognition.instances[0]
    s.say([[false, [['tt dono', 0]]]])
    s.onend?.()
    expect(results[0].text).toBe('tt dono')
  })
})

describe('pickVoice', () => {
  const v = (lang: string, name: string, local = true, def = false) =>
    ({ lang, name, localService: local, default: def, voiceURI: name }) as SpeechSynthesisVoice
  const w = () => (globalThis as unknown as { window: Record<string, unknown> }).window

  beforeEach(() => {
    ;(globalThis as unknown as { window: unknown }).window = { speechSynthesis: {}, SpeechSynthesisUtterance: class {} }
  })
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window
  })

  it('picks a hi-IN voice, preferring the network one', () => {
    expect(w()).toBeDefined()
    const voices = [v('en-US', 'Alex'), v('hi-IN', 'Hindi Local'), v('hi-IN', 'Google हिन्दी', false)]
    expect(pickVoice('hi', voices)?.name).toBe('Google हिन्दी')
  })
  it('accepts hi_IN style codes', () => {
    expect(pickVoice('hi', [v('hi_IN', 'Lekha')])?.name).toBe('Lekha')
  })
  it('never falls back to an English voice for Hindi', () => {
    expect(pickVoice('hi', [v('en-IN', 'Rishi'), v('en-US', 'Alex')])).toBeNull()
  })
  it('English prefers en-IN, then any English', () => {
    expect(pickVoice('en', [v('en-US', 'Alex'), v('en-IN', 'Rishi')])?.name).toBe('Rishi')
    expect(pickVoice('en', [v('en-GB', 'Daniel')])?.name).toBe('Daniel')
  })
  it('returns null with no voices', () => {
    expect(pickVoice('hi', [])).toBeNull()
  })
})
