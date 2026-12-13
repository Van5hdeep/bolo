import { describe, expect, it } from 'vitest'
import { parse } from '../src/engine/parser'

const syms = (text: string) => parse(text, { allowName: false }).symptoms ?? []

describe('a negated symptom does not count', () => {
  it('no bleeding', () => expect(syms('no bleeding')).toEqual([]))
  it('bukhar nahi hai', () => expect(syms('bukhar nahi hai')).toEqual([]))
  it('khoon nahi aaya, bukhar hai: only the fever', () => expect(syms('khoon nahi aaya, bukhar hai')).toEqual(['fever']))
  it('koi dikkat nahi is "none"', () => expect(syms('koi dikkat nahi')).toEqual(['none']))
  it('she has no fever', () => expect(syms('she has no fever')).toEqual([]))
  it('a negation does not reach across a comma or "aur"', () => {
    expect(syms('no bleeding, fever')).toEqual(['fever'])
    expect(syms('bleeding nahi aur bukhar hai')).toEqual(['fever'])
  })
})

describe('a negation inside the phrase is part of it', () => {
  it('baby not moving', () => expect(syms('baby not moving')).toEqual(['reduced_fetal_movement']))
  it('bachcha hilta nahi', () => expect(syms('bachcha hilta nahi')).toContain('reduced_fetal_movement'))
  it('hilta nahi', () => expect(syms('hilta nahi')).toEqual(['reduced_fetal_movement']))
})

describe('still happening is not cancelled', () => {
  it('bleeding is not stopping', () => expect(syms('bleeding is not stopping')).toEqual(['bleeding']))
  it('khoon aa raha hai, ruk nahi raha', () => expect(syms('khoon aa raha hai ruk nahi raha')).toEqual(['bleeding']))
})

// ---------------------------------------------------------------- step 2: the phrases and the levels

import { evaluateDanger } from '../src/domain/dangerRules'
import { emptyVisit, SYMPTOM_VALUES } from '../src/domain/schema'
import { emergencyLevel, NOW_CODES, TODAY_CODES } from '../src/domain/emergency'
import { extractContext, initialState, step } from '../src/engine/conversation'
import { en, hi } from '../src/data/source'
import mr from '../src/data/translations/mr.json'
import type { Symptom } from '../src/domain/types'

/** Each row: what she says, and the one symptom it must give. Two or more phrases per code, English, Latin and Devanagari Hindi. */
const HEARD: Array<[Symptom, string[]]> = [
  ['abdominal_pain', ['tez pet dard', 'severe stomach pain', 'पेट में तेज दर्द', 'pet dard ruk nahi raha']],
  ['abdominal_pain_mild', ['pet dard', 'pet mein dard hai', 'stomach ache', 'पेट में दर्द']],
  ['leaking_fluid', ['paani aa raha hai', 'thaili phat gayi', 'water broke', 'पानी आ रहा है']],
  ['breathlessness', ['saans phool rahi hai', 'difficulty breathing', 'saans nahi aa rahi', 'सांस फूल रही है']],
  ['fainting', ['behosh ho gayi', 'she fainted', 'chakkar aa ke gir gayi', 'बेहोश हो गई']],
  ['high_fever', ['tez bukhar', 'high fever', 'fever with chills', 'बहुत बुखार']],
  ['fever', ['bukhar hai', 'she has fever', 'बुखार है']],
  ['severe_vomiting', ['ulti ruk nahi rahi', 'bahut ulti ho rahi hai', 'vomiting everything', 'उल्टी रुक नहीं रही']],
  ['vomiting', ['ulti hui', 'vomiting', 'उल्टी हो रही है']],
  ['fall_injury', ['gir gayi', 'she fell', 'pet par chot lagi', 'चोट लगी']],
  ['preterm_labour', ['dard shuru ho gaye', 'labour pains', 'contractions', 'प्रसव पीड़ा']],
  ['chest_pain', ['seene mein dard', 'chest pain', 'chhati mein dard', 'सीने में दर्द']],
  ['dizziness', ['chakkar aa raha hai', 'dizzy', 'चक्कर']],
  ['jaundice', ['peeliya', 'aankhen peeli', 'jaundice', 'पीलिया']],
]

describe('every new phrase gives its symptom', () => {
  for (const [sym, phrases] of HEARD) {
    for (const p of phrases) {
      it(`${p} → ${sym}`, () => expect(syms(p)).toEqual([sym]))
    }
  }
})

describe('severity: the worse form wins', () => {
  it('belly pain', () => {
    expect(syms('pet dard')).toEqual(['abdominal_pain_mild'])
    expect(syms('tez pet dard')).toEqual(['abdominal_pain'])
  })
  it('fever, by words and by number', () => {
    expect(syms('bukhar')).toEqual(['fever'])
    expect(syms('tez bukhar')).toEqual(['high_fever'])
    expect(syms('bukhar 101')).toEqual(['fever'])
    expect(syms('bukhar 103')).toEqual(['high_fever'])
    expect(syms('fever 102')).toEqual(['high_fever'])
    expect(syms('temperature 103°F')).toEqual(['high_fever'])
    expect(syms('bukhar hai 38.9')).toEqual(['high_fever'])
    expect(syms('bukhar 38')).toEqual(['fever'])
    expect(syms('bukhar 37.2')).toEqual([])
  })
  it('vomiting', () => {
    expect(syms('ulti')).toEqual(['vomiting'])
    expect(syms('ulti ruk nahi rahi')).toEqual(['severe_vomiting'])
  })
  it('a faint is not also dizziness and a fall; jaundice is not also "looks anaemic"', () => {
    expect(syms('chakkar aa ke gir gayi')).toEqual(['fainting'])
    expect(syms('aankhen peeli')).toEqual(['jaundice'])
    expect(syms('peeli ho gayi hai')).toEqual(['looks_anaemic'])
  })
})

describe('a number after "bukhar" is read even when the form was asking for something else', () => {
  it.each(['bp', 'hb'] as const)('expected %s', (asking) => {
    expect(parse('bukhar 103', { expected: asking, allowName: false }).symptoms).toEqual(['high_fever'])
  })
})

describe('labour pains', () => {
  const level = (month: number | null, ...symptoms: Symptom[]) => evaluateDanger({ ...emptyVisit(), gestationMonth: month, symptoms }).referral.reasons
  it('before the 9th month, or with no month known, is a danger sign; at the 9th month it is not', () => {
    expect(level(7, 'preterm_labour')).toEqual(['preterm_labour'])
    expect(level(null, 'preterm_labour')).toEqual(['preterm_labour'])
    expect(level(8, 'preterm_labour')).toEqual(['preterm_labour'])
    expect(level(9, 'preterm_labour')).toEqual([])
  })
  it('a headache that "started" is not labour', () => {
    expect(syms('sir dard shuru hua')).toEqual([])
    expect(syms('dard shuru ho gaya')).toEqual(['preterm_labour'])
  })
})

describe('the levels', () => {
  it('now: the emergency signs', () => {
    for (const c of ['abdominal_pain', 'leaking_fluid', 'breathlessness', 'fainting', 'high_fever', 'severe_vomiting', 'fall_injury', 'preterm_labour', 'chest_pain'] as const) {
      expect(emergencyLevel(evaluateDanger({ ...emptyVisit(), symptoms: [c] }).referral.reasons), c).toBe('now')
    }
  })
  it('today: see the PHC today', () => {
    for (const c of ['abdominal_pain_mild', 'fever', 'vomiting', 'swelling', 'jaundice', 'dizziness'] as const) {
      expect(emergencyLevel(evaluateDanger({ ...emptyVisit(), symptoms: [c] }).referral.reasons), c).toBe('today')
    }
  })
  it('looks anaemic alone is neither', () => {
    expect(emergencyLevel(evaluateDanger({ ...emptyVisit(), symptoms: ['looks_anaemic'] }).referral.reasons)).toBeNull()
  })
})

describe('things that must stay quiet', () => {
  it.each(['BP 120 by 80', 'Hb 11', 'naam Sunita', 'sab theek hai', 'wajan 60 kilo', 'sixth month', 'Td 2 doses', 'IFA has tablets', 'Anita Kumari ward 5', 'sir dard shuru hua', 'bukhar nahi hai'])('%s', (text) => {
    const r = parse(text, { allowName: false })
    expect((r.symptoms ?? []).filter((s) => s !== 'none')).toEqual([])
  })
})

describe('a new code is not dropped on the way in, and reaches the referral', () => {
  const say = (text: string) => {
    let r = step(initialState('en', false), { type: 'NEW_VISIT' }, [])
    r = step(r.state, { type: 'UTTERANCE', text: 'Sunita Devi ward 4 seventh month', channel: 'typed' }, [])
    return step(r.state, { type: 'UTTERANCE', text, channel: 'typed', extracted: parse(text, { ...extractContext(r.state) }) }, [])
  }
  it('behosh ho gayi → fainting, a referral, the emergency level', () => {
    const r = say('behosh ho gayi')
    expect(r.state.visit.symptoms).toContain('fainting')
    expect(r.state.visit.referral.reasons).toContain('fainting')
    expect(emergencyLevel(r.state.visit.referral.reasons)).toBe('now')
    expect(r.say).toContain('emergency')
  })
  it('bukhar hai → fever → "see the PHC today", not an emergency', () => {
    const r = say('bukhar hai')
    expect(r.state.visit.referral.reasons).toEqual(['fever'])
    expect(emergencyLevel(r.state.visit.referral.reasons)).toBe('today')
    expect(r.say).toContain('PHC today')
  })
})

describe('every code has its words, in every language', () => {
  const sym = (t: Record<string, string>, c: string) => t[`sym.${c}`]
  const reason = (t: Record<string, string>, c: string) => t[`reason.${c}`]
  it('a sym.<code> label for every symptom the form keeps', () => {
    for (const c of SYMPTOM_VALUES) {
      expect(sym(en as Record<string, string>, c), `en sym.${c}`).toBeTruthy()
      expect(sym(hi as Record<string, string>, c), `hi sym.${c}`).toBeTruthy()
      expect(sym(mr as Record<string, string>, c), `mr sym.${c}`).toBeTruthy()
    }
  })
  it('a reason.<code> label for every level code', () => {
    for (const c of [...NOW_CODES, ...TODAY_CODES]) {
      expect(reason(en as Record<string, string>, c), `en reason.${c}`).toBeTruthy()
      expect(reason(hi as Record<string, string>, c), `hi reason.${c}`).toBeTruthy()
      expect(reason(mr as Record<string, string>, c), `mr reason.${c}`).toBeTruthy()
    }
  })
})
