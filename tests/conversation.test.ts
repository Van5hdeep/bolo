import { describe, expect, it } from 'vitest'
import { extractContext, initialState, step } from '../src/engine/conversation'
import { parse } from '../src/engine/parser'
import type { EngineState, StepResult } from '../src/domain/types'
import { DEVANAGARI, ROMAN } from './fixtures'

function say(r: StepResult, text: string, extra: object = {}): StepResult {
  return step(r.state, { type: 'UTTERANCE', text, channel: 'typed', ...extra })
}
const start = (lang: 'hi' | 'en' = 'hi'): StepResult =>
  step(initialState(lang), { type: 'NEW_VISIT' })

describe('conversation: the full test flow', () => {
  it('test sentence, Hb question, read-back, correction, yes, saved', () => {
    let r = start()
    expect(r.state.asking).toBe('name')
    expect(r.say).toContain('नमस्ते')

    // 1. test sentence fills everything except Hb, fires the BP warning, asks Hb
    r = say(r, ROMAN)
    expect(r.state.visit.beneficiaryId).toBe('b01')
    expect(r.state.visit.gestationMonth).toBe(7)
    expect([r.state.visit.bpSystolic, r.state.visit.bpDiastolic]).toEqual([130, 90])
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.ifaStatus).toBe('finished')
    expect(r.state.visit.symptoms).toEqual(['looks_anaemic'])
    expect(r.state.visit.referral).toEqual({ needed: true, reasons: ['bp_high'] })
    expect(r.say).toContain('BP ज़्यादा है')
    expect(r.state.asking).toBe('hb')
    expect(r.say).toContain('Hb')

    // 2. "nahi hui" -> Hb not tested -> read-back
    r = say(r, 'nahi hui')
    expect(r.state.visit.hbTested).toBe(false)
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.state.asking).toBe('confirm')
    expect(r.say).toContain('130 बटा 90')
    expect(r.say).toContain('सुनीता देवी')

    // 3. spoken correction: only BP changes, danger clears, read back again
    r = say(r, 'nahi, BP 120 by 80')
    expect([r.state.visit.bpSystolic, r.state.visit.bpDiastolic]).toEqual([120, 80])
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.referral).toEqual({ needed: false, reasons: [] })
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.say).toContain('120 बटा 80')
    expect(r.say).not.toContain('रेफ़रल')

    // 4. yes -> saved
    r = say(r, 'haan')
    expect(r.state.phase).toBe('SAVED')
    expect(r.ui.savedVisit).toBeDefined()
    expect(r.ui.savedVisit?.beneficiaryId).toBe('b01')
    expect(r.ui.savedVisit?.bpSystolic).toBe(120)
    expect(r.say).toContain('सेव हो गया')
  })

  it('works with the Devanagari test sentence', () => {
    let r = start()
    r = say(r, DEVANAGARI)
    expect(r.state.visit.beneficiaryId).toBe('b01')
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.asking).toBe('hb')
    r = say(r, '10.5')
    expect(r.state.visit.hb).toBe(10.5)
    expect(r.state.phase).toBe('CONFIRMING')
    r = say(r, 'हाँ')
    expect(r.state.phase).toBe('SAVED')
  })

  it('English replies when the language is English', () => {
    let r = start('en')
    expect(r.say).toContain('Hello')
    r = say(r, ROMAN)
    expect(r.say).toContain('BP is high')
    expect(r.say).toContain('Send her to the PHC today')
    r = say(r, 'not done')
    expect(r.say).toContain('Is this correct?')
    expect(r.say).toContain('BP 130 over 90')
  })

  it('warns about a danger sign once, not on every turn', () => {
    let r = start()
    r = say(r, ROMAN)
    expect(r.say).toContain('BP ज़्यादा है')
    r = say(r, 'nahi hui')
    expect(r.say).not.toContain('आज ही PHC भेजिए')
    expect(r.state.visit.referral.needed).toBe(true)
  })
})

describe('conversation: asking one field at a time', () => {
  it('asks month, BP, Hb, TT, IFA in that order', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    expect(r.state.visit.beneficiaryId).toBe('b01')
    expect(r.state.asking).toBe('gestationMonth')
    r = say(r, 'saatwa')
    expect(r.state.asking).toBe('bp')
    r = say(r, '120 by 80')
    expect(r.state.asking).toBe('hb')
    r = say(r, '9')
    expect(r.state.visit.hb).toBe(9)
    expect(r.state.asking).toBe('ttDoses')
    r = say(r, 'dono')
    expect(r.state.asking).toBe('ifaStatus')
    r = say(r, 'khatam')
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.state.visit.referral.needed).toBe(false)
  })

  it('"Hb hui" without a number asks for the value', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, tt dono, iron khatam')
    expect(r.state.asking).toBe('hb')
    r = say(r, 'haan hui')
    expect(r.state.visit.hbTested).toBe(true)
    expect(r.state.asking).toBe('hbValue')
    r = say(r, '6.5')
    expect(r.state.visit.referral.reasons).toEqual(['hb_severe'])
    expect(r.say).toContain('Hb बहुत कम है')
  })

  it('rejects out-of-range numbers and asks again', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 300 by 90')
    expect(r.state.visit.bpSystolic).toBeNull()
    expect(r.state.asking).toBe('bp')
  })

  it('"no" without a correction asks what to change', () => {
    let r = start()
    r = say(r, ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nahi')
    expect(r.state.asking).toBe('change')
    r = say(r, 'TT ek')
    expect(r.state.visit.ttDoses).toBe('1')
    expect(r.state.asking).toBe('confirm')
  })

  it('a correction can add a symptom and trigger a new warning', () => {
    let r = start()
    r = say(r, ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nahi, khoon aa raha hai')
    expect(r.state.visit.symptoms).toContain('bleeding')
    expect(r.state.visit.referral.reasons).toEqual(['bp_high', 'bleeding'])
    expect(r.say).toContain('खून आ रहा है')
  })
})

describe('conversation: matching the woman', () => {
  it('asks "which one" for a shared first name, then accepts "pehla" or the ward', () => {
    let r = start()
    r = say(r, 'Sunita')
    expect(r.state.asking).toBe('which')
    expect(r.state.candidates).toHaveLength(2)
    expect(r.say).toContain('वार्ड')
    r = say(r, 'doosri')
    expect(r.state.visit.beneficiaryId).not.toBeNull()
    expect(r.state.asking).toBe('gestationMonth')

    let r2 = start()
    r2 = say(r2, 'Sunita')
    r2 = say(r2, 'ward 2')
    expect(r2.state.visit.beneficiaryId).toBe('b02')
  })

  it('asks again for an unknown name, then offers "new woman" after two tries', () => {
    let r = start()
    r = say(r, 'Zzzq Qqqz')
    expect(r.state.asking).toBe('name')
    r = say(r, 'Zzzq Qqqz')
    expect(r.state.asking).toBe('newWoman')
    r = say(r, 'haan')
    expect(r.state.visit.beneficiaryId).toMatch(/^new:/)
    expect(r.state.visit.spokenName).toBe('Zzzq Qqqz')
    expect(r.state.asking).toBe('gestationMonth')
  })

  it('change woman clears the match and asks for a name', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    r = step(r.state, { type: 'CHANGE_WOMAN' })
    expect(r.state.visit.beneficiaryId).toBeNull()
    expect(r.state.asking).toBe('name')
  })
})

describe('conversation: global commands and noise', () => {
  it('repeat says the last line again', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    const asked = r.say
    r = say(r, 'repeat')
    expect(r.say).toBe(asked)
  })

  it('cancel asks first, then discards on yes', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    r = say(r, 'band karo')
    expect(r.state.asking).toBe('discard')
    r = say(r, 'haan')
    expect(r.state.phase).toBe('IDLE')
    expect(r.state.visit.beneficiaryId).toBeNull()
  })

  it('cancel then "nahi" goes back to the same question', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    r = say(r, 'cancel')
    r = say(r, 'nahi')
    expect(r.state.asking).toBe('gestationMonth')
    expect(r.state.visit.beneficiaryId).toBe('b01')
  })

  it('an empty or one-character result is not processed', () => {
    let r = start()
    const before = r.state.visit
    r = say(r, ' ')
    expect(r.say).toContain('सुनाई नहीं दिया')
    expect(r.state.visit).toEqual(before)
    r = say(r, 'a')
    expect(r.say).toContain('सुनाई नहीं दिया')
  })

  it('a sentence with nothing usable is not guessed at', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    r = say(r, 'blah blah blah')
    expect(r.say).toContain('समझ नहीं आया')
    expect(r.state.asking).toBe('gestationMonth')
  })

  it('speaking after SAVED starts a new visit', () => {
    let r = start()
    r = say(r, ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'haan')
    expect(r.state.phase).toBe('SAVED')
    r = say(r, 'Geeta Devi ward 1')
    expect(r.state.visit.beneficiaryId).toBe('b03')
    expect(r.state.visit.gestationMonth).toBeNull()
    expect(r.state.asking).toBe('gestationMonth')
  })
})

describe('conversation: low confidence numbers', () => {
  it('re-confirms a low-confidence BP before the read-back', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 120 by 80', { speechConfidence: 0.7 })
    expect(r.state.asking).toBe('recheck')
    expect(r.say).toContain('120 बटा 80')
    r = say(r, 'haan')
    expect(r.state.asking).toBe('hb')
  })

  it('"no" at the re-check clears the number and asks again', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 120 by 80', { speechConfidence: 0.7 })
    r = say(r, 'nahi')
    expect(r.state.visit.bpSystolic).toBeNull()
    expect(r.state.asking).toBe('bp')
  })

  it('a middling speech confidence (0.55) keeps ordinary fields but re-checks the BP', () => {
    let r = start()
    r = say(r, ROMAN, { speechConfidence: 0.55 })
    expect(r.state.visit.gestationMonth).toBe(7)
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.ifaStatus).toBe('finished')
    expect(r.state.asking).toBe('recheck')
    expect(r.say).toContain('130 बटा 90')
    r = say(r, 'haan')
    expect(r.state.asking).toBe('hb')
  })

  it('a non-numeric field below 0.5 confidence is asked again', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4, saatwa mahina', { speechConfidence: 0.4 })
    expect(r.state.visit.gestationMonth).toBeNull()
    expect(r.state.asking).toBe('gestationMonth')
  })
})

describe('engine purity', () => {
  it('step never mutates the previous state', () => {
    const r1 = start()
    const snapshot = JSON.stringify(r1.state)
    step(r1.state, { type: 'UTTERANCE', text: ROMAN, channel: 'typed' })
    expect(JSON.stringify(r1.state)).toBe(snapshot)
  })

  it('extractContext asks for a name until the woman is matched', () => {
    const s: EngineState = start().state
    expect(extractContext(s)).toMatchObject({ expected: 'name', allowName: true })
    const r = say(start(), 'Sunita Devi ward 4')
    expect(extractContext(r.state)).toMatchObject({ expected: 'gestationMonth', allowName: false })
  })

  it('uses a pre-computed extraction when given', () => {
    const r0 = start()
    const ex = parse('Geeta Devi ward 1, 5 mahina', { allowName: true })
    const r = say(r0, 'ignored text', { extracted: ex })
    expect(r.state.visit.beneficiaryId).toBe('b03')
    expect(r.state.visit.gestationMonth).toBe(5)
  })
})
