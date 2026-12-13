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
import { emptyVisit, mergeExtracted, SYMPTOM_VALUES } from '../src/domain/schema'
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

// ---------------------------------------------------------------- step 3: a vague worry asks one question

import { quickReplies } from '../src/engine/quickReplies'
import { sosStepFromSpeech } from '../src/domain/sosVoice'

describe('the parser flags a vague worry, and only a worry', () => {
  it.each(['tabiyat kharab hai', 'bimar hai', 'unwell', 'not feeling well', 'theek nahi lag raha', 'sab theek nahi hai', 'तबीयत खराब है', 'बीमार', 'बरं नाही', 'आजारी आहे'])('%s', (text) => {
    const r = parse(text, { allowName: false })
    expect(r.concern).toBe(true)
    expect(r.symptoms ?? []).toEqual([])
  })
  it('"sab theek nahi" is not "no complaints"; "sab theek hai" still is', () => {
    expect(parse('sab theek nahi hai', { allowName: false }).symptoms ?? []).toEqual([])
    expect(parse('sab theek hai', { allowName: false }).symptoms).toEqual(['none'])
    expect(parse('sab theek hai', { allowName: false }).concern).toBeUndefined()
  })
  it('it is not taken for her name', () => {
    expect(parse('tabiyat kharab hai', { allowName: true }).name).toBeUndefined()
    expect(parse('bimar hai', { allowName: true }).name).toBeUndefined()
  })
  it('a sign named in the same breath is not a vague worry to ask about', () => {
    expect(parse('tabiyat kharab hai, khoon aa raha hai', { allowName: false }).symptoms).toEqual(['bleeding'])
  })
})

describe('the conversation asks what is happening', () => {
  const visitAt = () => {
    let r = step(initialState('en', false), { type: 'NEW_VISIT' }, [])
    r = step(r.state, { type: 'UTTERANCE', text: 'Sunita Devi ward 4 seventh month', channel: 'typed' }, [])
    return r
  }
  const say = (r: ReturnType<typeof visitAt>, text: string) => step(r.state, { type: 'UTTERANCE', text, channel: 'typed' }, [])

  it('tabiyat kharab hai: the question, the chips, the old question afterwards, and no emergency', () => {
    const before = visitAt()
    const r = say(before, 'tabiyat kharab hai')
    expect(r.say).toContain('What is happening to her?')
    expect(r.say).toContain('BP') // the question she was on is asked again
    expect(r.state.asking).toBe(before.state.asking)
    expect(r.state.triage).toBe(true)
    expect(r.state.visit.referral.needed).toBe(false)
    expect(quickReplies(r.state).map((c) => c.label)).toEqual(['Bleeding', 'Fits', 'Fever', 'Fainted', 'Severe pain', 'Breathing trouble', 'Baby not moving', 'Water leaking'])
  })

  it('tapping Fainted raises the emergency', () => {
    const r1 = say(visitAt(), 'tabiyat kharab hai')
    const chip = quickReplies(r1.state).find((c) => c.label === 'Fainted')
    const r2 = say(r1, chip?.text ?? '')
    expect(r2.state.triage).toBeUndefined()
    expect(emergencyLevel(r2.state.visit.referral.reasons)).toBe('now')
  })

  it.each(['Bleeding', 'Fits', 'Fever', 'Severe pain', 'Breathing trouble', 'Baby not moving', 'Water leaking'])('the %s chip is a sign the rules read', (label) => {
    const r1 = say(visitAt(), 'tabiyat kharab hai')
    const chip = quickReplies(r1.state).find((c) => c.label === label)
    const r2 = say(r1, chip?.text ?? '')
    expect(r2.state.visit.referral.needed, label).toBe(true)
  })

  it('a sign said together with the worry goes straight to the emergency, without the question', () => {
    const r = say(visitAt(), 'tabiyat kharab hai, khoon aa raha hai')
    expect(r.say).not.toContain('What is happening to her?')
    expect(emergencyLevel(r.state.visit.referral.reasons)).toBe('now')
    expect(r.state.triage).toBeUndefined()
  })

  it('answering normally afterwards drops the chips', () => {
    const r2 = say(say(visitAt(), 'tabiyat kharab hai'), 'BP 110 by 70')
    expect(r2.state.triage).toBeUndefined()
    expect(quickReplies(r2.state).some((c) => c.label === 'Bleeding')).toBe(false)
  })

  it('at the name question it asks too, and the name stays empty', () => {
    const start = step(initialState('en', false), { type: 'NEW_VISIT' }, [])
    const r = say(start, 'bimar hai')
    expect(r.say).toContain('What is happening to her?')
    expect(r.state.visit.spokenName).toBeNull()
  })
})

describe('an open emergency: "nothing is fine" is not "it is over"', () => {
  it('sab theek nahi hai', () => expect(sosStepFromSpeech('sab theek nahi hai')).toBeNull())
  it('bleeding has not stopped', () => expect(sosStepFromSpeech('bleeding has not stopped')).toBeNull())
  it('sab theek hai is still over', () => expect(sosStepFromSpeech('sab theek hai')).toEqual({ over: true }))
})

// ---------------------------------------------------------------- step 4: Marathi

describe('Marathi phrases', () => {
  const MR: Array<[Symptom, string[]]> = [
    ['bleeding', ['रक्तस्राव', 'रक्त जात आहे']],
    ['convulsions', ['झटके', 'फिट']],
    ['fever', ['ताप आहे']],
    ['high_fever', ['खूप ताप', 'तिला खूप ताप आहे']],
    ['abdominal_pain_mild', ['पोटात दुखते', 'पोट दुखते']],
    ['abdominal_pain', ['पोटात खूप दुखते']],
    ['fainting', ['बेशुद्ध झाली']],
    ['vomiting', ['उलटी झाली', 'उलट्या होत आहेत']],
    ['severe_vomiting', ['सतत उलट्या']],
    ['breathlessness', ['धाप लागते', 'श्वास घेता येत नाही']],
    ['leaking_fluid', ['पाणी जात आहे', 'पिशवी फुटली']],
    ['fall_injury', ['ती पडली']],
    ['reduced_fetal_movement', ['बाळ हलत नाही', 'बाळ हालचाल कमी']],
    ['chest_pain', ['छातीत दुखते']],
    ['dizziness', ['चक्कर येते']],
    ['jaundice', ['कावीळ']],
    ['severe_headache', ['डोके खूप दुखते']],
    ['blurred_vision', ['अंधुक दिसते']],
  ]
  for (const [sym, phrases] of MR) {
    for (const p of phrases) it(`${p} → ${sym}`, () => expect(syms(p)).toEqual([sym]))
  }

  it('a Marathi negation cancels', () => {
    expect(syms('ताप नाही')).toEqual([])
    expect(syms('रक्तस्राव नाही')).toEqual([])
    expect(syms('काही त्रास नाही')).toEqual(['none'])
  })

  it('with the form language on Marathi, "तिला खूप ताप आहे" is an emergency, in Marathi', () => {
    let r = step(initialState('mr', false), { type: 'NEW_VISIT' }, [])
    r = step(r.state, { type: 'UTTERANCE', text: 'Sunita Devi ward 4', channel: 'typed' }, [])
    const text = 'तिला खूप ताप आहे'
    r = step(r.state, { type: 'UTTERANCE', text, channel: 'typed', extracted: parse(text, extractContext(r.state)) }, [])
    expect(emergencyLevel(r.state.visit.referral.reasons)).toBe('now')
    expect(r.say).toContain('खूप ताप')
    expect(r.say).toContain('आणीबाणी'.slice(0, 3)) // the Marathi word for emergency is in the line, not the English one
    expect(r.say).not.toContain('emergency')
  })
})

describe('adding symptom phrases never changes the Td answers', () => {
  it.each(['सर्व ठीक', 'काही त्रास नाही', 'sab theek hai'])('%s is not a Td dose count', (text) => {
    expect(parse(text, { expected: 'ttDoses', allowName: false }).ttDoses).toBeUndefined()
  })
  it('the Td answers still read as before', () => {
    expect(parse('dono', { expected: 'ttDoses' }).ttDoses).toBe('2')
    expect(parse('booster', { expected: 'ttDoses' }).ttDoses).toBe('booster')
  })
})

// ---------------------------------------------------------------- step 5: asking for the SOS directly

import { SOS_WORDS } from '../src/domain/emergency'

describe('SOS_WORDS: plain requests for help start the emergency', () => {
  it.each([
    'emergency', 'SOS', 'madad', 'bachao', 'आपातकाल', 'मदद', 'बचाओ', 'इमरजेंसी', 'आणीबाणी', // the ones that were already there
    'ambulance bulao', 'ambulance chahiye', 'Ambulance bula do', 'hospital le jao', 'aspatal le jao', 'jaldi aao', 'serious hai', 'gambhir',
    'एम्बुलेंस बुलाओ', 'अस्पताल ले जाओ', 'गंभीर', 'रुग्णवाहिका', 'दवाखान्यात न्या', 'she is gambhir, ambulance bulao',
  ])('%s', (text) => expect(SOS_WORDS.test(text)).toBe(true))

  it.each(['BP 120 by 80', 'naam Sunita', 'Hb 11', 'sab theek hai', 'ambulance aa gayi', 'sixth month', 'Anita Kumari ward 5', 'seriously'])('%s does not', (text) => {
    expect(SOS_WORDS.test(text)).toBe(false)
  })
})

describe('two readings of one sentence: the worse form stays (the AI helper may add the milder one)', () => {
  const merge = (have: Symptom[], incoming: Symptom[]) => mergeExtracted({ ...emptyVisit(), symptoms: have }, { symptoms: incoming, confidence: {} }, { channel: 'typed' }).visit.symptoms
  it('high fever, then fever', () => expect(merge(['high_fever'], ['fever'])).toEqual(['high_fever']))
  it('fever, then high fever', () => expect(merge(['fever'], ['high_fever'])).toEqual(['high_fever']))
  it('both at once', () => expect(merge([], ['high_fever', 'fever'])).toEqual(['high_fever']))
  it('unrelated symptoms are kept', () => expect(merge(['bleeding'], ['fever'])).toEqual(['bleeding', 'fever']))
})

// ---------------------------------------------------------------- the advisor's last checks

import { asksForHelp } from '../src/domain/emergency'

describe('asksForHelp: a request, not a mention', () => {
  it.each(['ambulance bulao', 'bachcha hilta nahi, madad karo', 'she is gambhir, ambulance bulao', 'madad karo nahi to mar jayegi', 'emergency', 'रुग्णवाहिका बोलवा', 'ambulance bulao, deri mat karo'])('%s starts it', (text) => {
    expect(asksForHelp(text)).toBe(true)
  })
  it.each(['koi gambhir baat nahi', 'गंभीर नहीं है', 'madad nahi chahiye', 'रुग्णवाहिका नको', 'emergency nahi hai', 'no emergency', 'ambulance nahi chahiye', 'BP 120 by 80', 'naam Sunita'])('%s does not', (text) => {
    expect(asksForHelp(text)).toBe(false)
  })
})

describe('labour pains versus a headache that started', () => {
  it.each(['sir dard shuru hua', 'sir mein dard shuru hua', 'sar me dard shuru ho gaya', 'dant ka dard shuru hua'])('%s is not labour', (text) => {
    expect(syms(text)).toEqual([])
  })
  it('dard shuru ho gaye is', () => expect(syms('dard shuru ho gaye')).toEqual(['preterm_labour']))
})

import { OUTCOMES } from '../src/domain/emergency'
import { tx } from '../src/data/uiExtra'

describe('every way an emergency can end has its words, in every language', () => {
  it('a label for each outcome in English, Hindi and Marathi, never the key itself', () => {
    for (const o of OUTCOMES) {
      for (const lang of ['en', 'hi', 'mr'] as const) {
        const text = tx(lang, `sos.out.${o}` as never)
        expect(text, `${lang} ${o}`).toBeTruthy()
        expect(text).not.toContain('sos.out')
      }
      expect(tx('mr', `sos.out.${o}` as never), `mr differs from en for ${o}`).not.toBe(tx('en', `sos.out.${o}` as never))
    }
  })
})

import { ERROR_NOTICE } from '../src/voice/errors'
import { t } from '../src/data/prompts'

describe('every way speech can fail says something specific, in every language', () => {
  it('each error kind has a message in English, Hindi and Marathi', () => {
    for (const kind of Object.keys(ERROR_NOTICE) as Array<keyof typeof ERROR_NOTICE>) {
      for (const lang of ['en', 'hi', 'mr'] as const) expect(t(lang, ERROR_NOTICE[kind]), `${lang} ${kind}`).toBeTruthy()
    }
    expect(ERROR_NOTICE.network).not.toBe(ERROR_NOTICE.other)
  })
})
