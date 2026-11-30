import { describe, expect, it } from 'vitest'
import { emptyVisit } from '../src/domain/schema'
import { initialState, step } from '../src/engine/conversation'
import { changedFields, quickReplies } from '../src/engine/quickReplies'
import type { EngineState, Lang, StepResult } from '../src/domain/types'
import { REGISTRY, ROMAN } from './fixtures'

const start = (lang: Lang = 'hi'): StepResult => step(initialState(lang, false), { type: 'NEW_VISIT' }, REGISTRY)
const say = (r: StepResult, text: string): StepResult => step(r.state, { type: 'UTTERANCE', text, channel: 'typed' }, REGISTRY)
const labels = (s: EngineState) => quickReplies(s).map((q) => q.label)

describe('quick replies', () => {
  it('offers none while the name is being asked', () => {
    expect(quickReplies(start().state)).toEqual([])
  })

  it('offers "not done" for Hb and it works through the engine', () => {
    let r = say(start(), ROMAN)
    expect(labels(r.state)).toEqual(['जाँच नहीं हुई'])
    r = say(r, quickReplies(r.state)[0].text)
    expect(r.state.visit.hbTested).toBe(false)
    expect(r.state.asking).toBe('extra')
  })

  it('offers "nothing more" and then yes/no at the read-back, and yes saves', () => {
    let r = say(start(), ROMAN)
    r = say(r, 'nahi hui')
    expect(labels(r.state)).toEqual(['और कुछ नहीं'])
    r = say(r, quickReplies(r.state)[0].text)
    expect(r.state.asking).toBe('confirm')
    expect(labels(r.state)).toEqual(['हाँ', 'नहीं'])
    r = say(r, quickReplies(r.state)[0].text)
    expect(r.state.phase).toBe('SAVED')
  })

  it('every TT and IFA button lands on the value it names, in Hindi and English', () => {
    const tt: Array<[number, string]> = [
      [0, '0'],
      [1, '1'],
      [2, '2'],
      [3, 'booster'],
    ]
    for (const [i, want] of tt) {
      for (const lang of ['hi', 'en'] as const) {
        let r = say(start(lang), 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, hb 10')
        expect(r.state.asking).toBe('ttDoses')
        r = say(r, quickReplies(r.state)[i].text)
        expect(r.state.visit.ttDoses).toBe(want)
      }
    }
    const ifa: Array<[number, string]> = [
      [0, 'has_tablets'],
      [1, 'finished'],
      [2, 'not_given'],
    ]
    for (const [i, want] of ifa) {
      for (const lang of ['hi', 'en'] as const) {
        let r = say(start(lang), 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, hb 10, tt dono')
        expect(r.state.asking).toBe('ifaStatus')
        r = say(r, quickReplies(r.state)[i].text)
        expect(r.state.visit.ifaStatus).toBe(want)
      }
    }
  })

  it('buttons in other languages still send words the engine understands', () => {
    const r0 = say(start('en'), 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, hb 10, tt dono')
    const marathi: EngineState = { ...r0.state, lang: 'mr' }
    expect(quickReplies(marathi)).toHaveLength(3)
    const r = say({ ...r0, state: marathi }, quickReplies(marathi)[1].text)
    expect(r.state.visit.ifaStatus).toBe('finished')
  })

  it('lists each candidate for "which woman" and picks the right one', () => {
    for (const lang of ['hi', 'en'] as const) {
      let r = say(start(lang), 'Sunita')
      const q = quickReplies(r.state)
      expect(q).toHaveLength(2)
      expect(q[0].label).toMatch(/Sunita/)
      r = say(r, q[1].text)
      expect(r.state.visit.beneficiaryId).not.toBeNull()
      expect(r.state.candidates).toHaveLength(0)
    }
  })
})

describe('changedFields', () => {
  it('reports only what differs', () => {
    const a = emptyVisit()
    const b = { ...a, bpSystolic: 130, bpDiastolic: 90, symptoms: ['swelling' as const], age: 24 }
    expect(changedFields(a, b).sort()).toEqual(['age', 'bp', 'symptoms'])
    expect(changedFields(b, b)).toEqual([])
  })
})
