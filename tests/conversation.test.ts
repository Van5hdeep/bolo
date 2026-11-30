import { describe, expect, it } from 'vitest'
import { extractContext, initialState, step } from '../src/engine/conversation'
import { parse } from '../src/engine/parser'
import type { EngineEvent, EngineState, Lang, StepResult, Woman } from '../src/domain/types'
import { DEVANAGARI, REGISTRY, ROMAN } from './fixtures'

function say(r: StepResult, text: string, extra: Partial<Extract<EngineEvent, { type: 'UTTERANCE' }>> = {}, register: Woman[] = REGISTRY): StepResult {
  return step(r.state, { type: 'UTTERANCE', text, channel: 'typed', ...extra }, register)
}
const start = (lang: Lang = 'hi', auto = false, register: Woman[] = REGISTRY): StepResult =>
  step(initialState(lang, auto), { type: 'NEW_VISIT' }, register)

describe('conversation: the full flow', () => {
  it('test sentence, Hb question, anything else, read-back, correction, yes, saved', () => {
    let r = start()
    expect(r.state.asking).toBe('name')
    expect(r.say).toContain('नमस्ते')

    // 1. the test sentence fills everything except Hb, fires the BP warning, asks Hb
    r = say(r, ROMAN)
    expect(r.state.visit.beneficiaryId).toBe('w:sunita-devi:4')
    expect(r.state.visit.gestationMonth).toBe(7)
    expect([r.state.visit.bpSystolic, r.state.visit.bpDiastolic]).toEqual([130, 90])
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.ifaStatus).toBe('finished')
    expect(r.state.visit.symptoms).toEqual(['looks_anaemic'])
    expect(r.state.visit.referral).toEqual({ needed: true, reasons: ['bp_high'] })
    expect(r.state.visit.highRisk).toBe(true)
    expect(r.say).toContain('BP ज़्यादा है')
    expect(r.state.asking).toBe('hb')

    // 2. "nahi hui" -> Hb not tested -> asks if there is anything else
    r = say(r, 'nahi hui')
    expect(r.state.visit.hbTested).toBe(false)
    expect(r.state.asking).toBe('extra')
    expect(r.state.phase).toBe('ASKING')

    // 3. nothing more -> read-back
    r = say(r, 'और कुछ नहीं')
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.state.asking).toBe('confirm')
    expect(r.say).toContain('130 बटा 90')
    expect(r.say).toContain('Sunita Devi')

    // 4. spoken correction: only BP changes, danger clears, read back again
    r = say(r, 'nahi, BP 120 by 80')
    expect([r.state.visit.bpSystolic, r.state.visit.bpDiastolic]).toEqual([120, 80])
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.referral).toEqual({ needed: false, reasons: [] })
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.say).toContain('120 बटा 80')
    expect(r.say).not.toContain('रेफ़रल')

    // 5. yes does not save: it only reminds her to press Save
    r = say(r, 'haan')
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.ui.savedVisit).toBeUndefined()
    expect(r.say).toContain('सेव बटन')

    // 6. the Save button saves
    r = step(r.state, { type: 'SAVE' }, REGISTRY)
    expect(r.state.phase).toBe('SAVED')
    expect(r.ui.savedVisit?.beneficiaryId).toBe('w:sunita-devi:4')
    expect(r.ui.savedVisit?.bpSystolic).toBe(120)
    expect(r.ui.savedVisit?.ancVisitNo).toBe(3)
    expect(r.say).toContain('सेव हो गया')
  })

  it('works with the Devanagari test sentence', () => {
    let r = start()
    r = say(r, DEVANAGARI)
    expect(r.state.visit.beneficiaryId).toBe('w:sunita-devi:4')
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.asking).toBe('hb')
    r = say(r, '10.5')
    expect(r.state.visit.hb).toBe(10.5)
    expect(r.state.asking).toBe('extra')
    r = say(r, 'बस')
    expect(r.state.phase).toBe('CONFIRMING')
    r = say(r, 'हाँ')
    expect(r.state.phase).toBe('CONFIRMING')
    expect(r.ui.savedVisit).toBeUndefined()
  })

  it('English replies when the language is English', () => {
    let r = start('en')
    expect(r.say).toContain('Hello')
    r = say(r, ROMAN)
    expect(r.say).toContain('BP is high')
    expect(r.say).toContain('Send her to the PHC today')
    r = say(r, 'not done')
    expect(r.state.asking).toBe('extra')
    r = say(r, 'nothing more')
    expect(r.say).toContain('press the Save button')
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

  it('extra details said at the "anything else" question are added', () => {
    let r = say(start(), 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, hb 10, tt dono, iron khatam')
    expect(r.state.asking).toBe('extra')
    r = say(r, 'weight 58 kg, ghar par delivery hogi, calcium mil gaya')
    expect(r.state.visit.weightKg).toBe(58)
    expect(r.state.visit.placeOfDelivery).toBe('home')
    expect(r.state.visit.calciumGiven).toBe(true)
    expect(r.state.phase).toBe('CONFIRMING')
  })
})

describe('conversation: asking one field at a time', () => {
  it('asks month, BP, Hb, TT, IFA in that order, then anything else', () => {
    let r = start()
    r = say(r, 'Sunita Devi ward 4')
    expect(r.state.visit.beneficiaryId).toBe('w:sunita-devi:4')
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
    expect(r.state.asking).toBe('extra')
    expect(r.state.visit.referral.needed).toBe(false)
  })

  it('"Hb hui" without a number asks for the value', () => {
    let r = say(start(), 'Sunita Devi ward 4, 7 mahina, bp 120 by 80, tt dono, iron khatam')
    expect(r.state.asking).toBe('hb')
    r = say(r, 'haan hui')
    expect(r.state.visit.hbTested).toBe(true)
    expect(r.state.asking).toBe('hbValue')
    r = say(r, '6.5')
    expect(r.state.visit.referral.reasons).toEqual(['hb_severe'])
    expect(r.say).toContain('Hb बहुत कम है')
  })

  it('rejects out-of-range numbers and asks again', () => {
    let r = say(start(), 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 300 by 90')
    expect(r.state.visit.bpSystolic).toBeNull()
    expect(r.state.asking).toBe('bp')
  })

  it('"no" at the read-back asks what to change, and a change is merged', () => {
    let r = say(start(), ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nothing more')
    r = say(r, 'nahi')
    expect(r.state.asking).toBe('change')
    r = say(r, 'TT ek')
    expect(r.state.visit.ttDoses).toBe('1')
    expect(r.state.asking).toBe('confirm')
  })

  it('a correction can add a symptom and trigger a new warning', () => {
    let r = say(start(), ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nothing more')
    r = say(r, 'nahi, khoon aa raha hai')
    expect(r.state.visit.symptoms).toContain('bleeding')
    expect(r.state.visit.referral.reasons).toEqual(['bp_high', 'bleeding'])
    expect(r.say).toContain('खून आ रहा है')
  })
})

describe('conversation: the woman and nothing invented', () => {
  it('a woman not in the register is recorded as new, with only what was said', () => {
    let r = start('hi', false, [])
    r = say(r, 'Rekha Kumari ward 3', {}, [])
    const v = r.state.visit
    expect(v.beneficiaryId).toBe('w:rekha-kumari:3')
    expect(v.spokenName).toBe('Rekha Kumari')
    expect(v.spokenWard).toBe(3)
    expect(v.ancVisitNo).toBe(1)
    // nothing else is filled in
    expect([v.age, v.husbandName, v.mobile, v.lmpDate, v.gravida, v.para, v.previousCaesarean]).toEqual([null, null, null, null, null, null, null])
    expect(r.state.asking).toBe('gestationMonth')
  })

  it('the register starts empty: even a familiar name gets no details', () => {
    const r = say(start('hi', false, []), 'Sunita Devi ward 4', {}, [])
    expect(r.state.visit.age).toBeNull()
    expect(r.state.visit.husbandName).toBeNull()
  })

  it('a woman already in the register carries over what the worker told earlier, marked as such', () => {
    const r = say(start(), 'Sunita Devi ward 4')
    expect(r.state.visit.age).toBe(24)
    expect(r.state.visit.husbandName).toBe('Ramesh Yadav')
    expect(r.state.visit.gravida).toBe(2)
    expect(r.state.visit.source.age).toEqual({ source: 'record', confidence: 1 })
    expect(r.state.visit.ancVisitNo).toBe(3)
    // fields she never gave stay empty
    expect(r.state.visit.mobile).toBeNull()
    expect(r.state.visit.lmpDate).toBeNull()
  })

  it('asks "which one" for a shared first name, then accepts the ordinal or the ward', () => {
    let r = say(start(), 'Sunita')
    expect(r.state.asking).toBe('which')
    expect(r.state.candidates).toHaveLength(2)
    expect(r.say).toContain('वार्ड')
    r = say(r, 'doosri')
    expect(r.state.visit.beneficiaryId).not.toBeNull()
    expect(r.state.asking).toBe('gestationMonth')

    let r2 = say(start(), 'Sunita')
    r2 = say(r2, 'ward 2')
    expect(r2.state.visit.beneficiaryId).toBe('w:sunita-kumari:2')
  })

  it('change woman clears the match and asks for a name', () => {
    let r = say(start(), 'Sunita Devi ward 4')
    r = step(r.state, { type: 'CHANGE_WOMAN' }, REGISTRY)
    expect(r.state.visit.beneficiaryId).toBeNull()
    expect(r.state.asking).toBe('name')
  })

  it('the ward said later completes the id of a new woman', () => {
    let r = say(start('hi', false, []), 'Rekha Kumari', {}, [])
    expect(r.state.visit.beneficiaryId).toBe('w:rekha-kumari:')
    r = say(r, 'ward 3', {}, [])
    expect(r.state.visit.beneficiaryId).toBe('w:rekha-kumari:3')
  })
})

describe('conversation: save and commands', () => {
  it('the Save event saves once the woman and required fields are in', () => {
    let r = say(start(), ROMAN)
    // not yet: Hb is missing, so it asks instead of saving
    let attempt = step(r.state, { type: 'SAVE' }, REGISTRY)
    expect(attempt.ui.savedVisit).toBeUndefined()
    expect(attempt.state.asking).toBe('hb')
    r = say(r, 'nahi hui')
    attempt = step(r.state, { type: 'SAVE' }, REGISTRY)
    expect(attempt.state.phase).toBe('SAVED')
    expect(attempt.ui.savedVisit?.hbTested).toBe(false)
    expect(attempt.ui.savedVisit?.highRisk).toBe(true)
  })

  it('Save does nothing before a woman is chosen', () => {
    const r = step(start().state, { type: 'SAVE' }, REGISTRY)
    expect(r.ui.savedVisit).toBeUndefined()
    expect(r.state.asking).toBe('name')
  })

  it('repeat says the last line again', () => {
    let r = say(start(), 'Sunita Devi ward 4')
    const asked = r.say
    r = say(r, 'repeat')
    expect(r.say).toBe(asked)
  })

  it('cancel asks first, then discards on yes', () => {
    let r = say(start(), 'Sunita Devi ward 4')
    r = say(r, 'band karo')
    expect(r.state.asking).toBe('discard')
    r = say(r, 'haan')
    expect(r.state.phase).toBe('IDLE')
    expect(r.state.visit.beneficiaryId).toBeNull()
  })

  it('cancel then "nahi" goes back to the same question', () => {
    let r = say(start(), 'Sunita Devi ward 4')
    r = say(r, 'cancel')
    r = say(r, 'nahi')
    expect(r.state.asking).toBe('gestationMonth')
    expect(r.state.visit.beneficiaryId).toBe('w:sunita-devi:4')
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
    let r = say(start(), 'Sunita Devi ward 4')
    r = say(r, 'blah blah blah')
    expect(r.say).toContain('समझ नहीं आया')
    expect(r.state.asking).toBe('gestationMonth')
  })

  it('speaking after SAVED starts a new visit', () => {
    let r = say(start(), ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nothing more')
    r = step(r.state, { type: 'SAVE' }, REGISTRY)
    expect(r.state.phase).toBe('SAVED')
    r = say(r, 'Geeta Devi ward 1')
    expect(r.state.visit.beneficiaryId).toBe('w:geeta-devi:1')
    expect(r.state.visit.gestationMonth).toBeNull()
    expect(r.state.asking).toBe('gestationMonth')
  })
})

describe('conversation: low confidence numbers', () => {
  it('re-confirms a low-confidence BP before moving on', () => {
    let r = say(start(), 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 120 by 80', { speechConfidence: 0.7 })
    expect(r.state.asking).toBe('recheck')
    expect(r.say).toContain('120 बटा 80')
    r = say(r, 'haan')
    expect(r.state.asking).toBe('hb')
  })

  it('"no" at the re-check clears the number and asks again', () => {
    let r = say(start(), 'Sunita Devi ward 4, 7 mahina')
    r = say(r, 'bp 120 by 80', { speechConfidence: 0.7 })
    r = say(r, 'nahi')
    expect(r.state.visit.bpSystolic).toBeNull()
    expect(r.state.asking).toBe('bp')
  })

  it('a middling speech confidence (0.55) keeps ordinary fields but re-checks the BP', () => {
    let r = say(start(), ROMAN, { speechConfidence: 0.55 })
    expect(r.state.visit.gestationMonth).toBe(7)
    expect(r.state.visit.ttDoses).toBe('2')
    expect(r.state.visit.ifaStatus).toBe('finished')
    expect(r.state.asking).toBe('recheck')
    r = say(r, 'haan')
    expect(r.state.asking).toBe('hb')
  })

  it('a non-numeric field below 0.5 confidence is asked again', () => {
    const r = say(start(), 'Sunita Devi ward 4, saatwa mahina', { speechConfidence: 0.4 })
    expect(r.state.visit.gestationMonth).toBeNull()
    expect(r.state.asking).toBe('gestationMonth')
  })
})

describe('conversation: replies in the language she speaks', () => {
  it('switches to English when she speaks an English sentence', () => {
    let r = start('hi', true)
    r = say(r, 'Sunita Devi ward 4, seventh month, blood pressure 120 by 80')
    expect(r.state.lang).toBe('en')
    expect(r.say).toContain('Hb')
    expect(r.say).toMatch(/blood test/i)
  })

  it('stays on Hindi for Hinglish typed in English letters', () => {
    const r = say(start('en', true), 'Sunita Devi ward 4, saatwa mahina hai, BP 120 by 80')
    expect(r.state.lang).toBe('hi')
  })

  it('a single word never switches the language', () => {
    let r = say(start('hi', true), 'Sunita Devi ward 4')
    r = say(r, 'seven')
    expect(r.state.lang).toBe('hi')
    r = say(r, 'yes')
    expect(r.state.lang).toBe('hi')
  })

  it('follows a language reported by speech recognition or the LLM', () => {
    const r = say(start('hi', true), 'Sunita Devi ward 4, सातवां महीना', { detectedLang: 'mr' })
    expect(r.state.lang).toBe('mr')
    const r2 = say(start('hi', true), 'Sunita Devi ward 4', { extracted: { ...parse('Sunita Devi ward 4', { allowName: true }), language: 'ta' } })
    expect(r2.state.lang).toBe('ta')
  })

  it('switches by script when the text is in another script', () => {
    const r = say(start('hi', true), 'சுனிதா வார்டு 4 ஏழாவது மாதம்')
    expect(r.state.lang).toBe('ta')
  })

  it('does not switch when the language was chosen by hand', () => {
    const r = say(start('hi', false), 'Sunita Devi ward 4, seventh month, blood pressure 120 by 80')
    expect(r.state.lang).toBe('hi')
  })

  it('understands yes and no said in other languages', () => {
    let r = say(start('hi', false), ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nothing more')
    r = say(r, 'ஆமாம்')
    expect(r.say).toContain('ठीक है') // understood as yes
    expect(r.ui.savedVisit).toBeUndefined()
  })

  it('uses the LLM answer for yes/no when it is given', () => {
    let r = say(start('hi', false), ROMAN)
    r = say(r, 'nahi hui')
    r = say(r, 'nothing more')
    r = say(r, 'zzzz', { extracted: { confidence: {}, answer: 'yes' } })
    expect(r.say).toContain('ठीक है') // understood as yes
    expect(r.ui.savedVisit).toBeUndefined()
  })
})

describe('engine purity', () => {
  it('step never mutates the previous state', () => {
    const r1 = start()
    const snapshot = JSON.stringify(r1.state)
    step(r1.state, { type: 'UTTERANCE', text: ROMAN, channel: 'typed' }, REGISTRY)
    expect(JSON.stringify(r1.state)).toBe(snapshot)
  })

  it('extractContext asks for a name until the woman is matched', () => {
    const s: EngineState = start().state
    expect(extractContext(s)).toMatchObject({ expected: 'name', allowName: true })
    const r = say(start(), 'Sunita Devi ward 4')
    expect(extractContext(r.state)).toMatchObject({ expected: 'gestationMonth', allowName: false })
  })

  it('uses a pre-computed extraction when given', () => {
    const ex = parse('Geeta Devi ward 1, 5 mahina', { allowName: true })
    const r = say(start(), 'ignored text', { extracted: ex })
    expect(r.state.visit.beneficiaryId).toBe('w:geeta-devi:1')
    expect(r.state.visit.gestationMonth).toBe(5)
  })
})
