import { describe, expect, it } from 'vitest'
import { evaluateDanger } from '../src/domain/dangerRules'
import {
  emptyVisit,
  expectedDeliveryDate,
  mergeExtracted,
  validIsoDate,
  validLmp,
  validMobile,
  validNextVisit,
  weeksOfPregnancy,
} from '../src/domain/schema'
import type { Extracted, Visit } from '../src/domain/types'
import { parse } from '../src/engine/parser'

const visit = (over: Partial<Visit> = {}): Visit => ({ ...emptyVisit(), visitDate: '2026-11-30', ...over })
const ex = (over: Partial<Extracted>): Extracted => ({ confidence: {}, ...over })
const merge = (over: Partial<Extracted>, base = visit()) => mergeExtracted(base, ex(over), { channel: 'typed' }).visit

describe('dates', () => {
  it('validates real calendar dates only', () => {
    expect(validIsoDate('2026-02-28')).toBe(true)
    expect(validIsoDate('2026-02-30')).toBe(false)
    expect(validIsoDate('26-02-28')).toBe(false)
    expect(validIsoDate('not a date')).toBe(false)
  })
  it('last period must be in the past and within ten months', () => {
    expect(validLmp('2026-04-10', '2026-11-30')).toBe(true)
    expect(validLmp('2026-12-01', '2026-11-30')).toBe(false)
    expect(validLmp('2025-01-01', '2026-11-30')).toBe(false)
  })
  it('next visit must not be before this one, nor a year away', () => {
    expect(validNextVisit('2026-12-14', '2026-11-30')).toBe(true)
    expect(validNextVisit('2026-11-29', '2026-11-30')).toBe(false)
    expect(validNextVisit('2028-01-01', '2026-11-30')).toBe(false)
  })
  it('works out the delivery date and weeks from the last period, never from nothing', () => {
    expect(expectedDeliveryDate('2026-04-10')).toBe('2027-01-15')
    expect(weeksOfPregnancy('2026-04-10', '2026-11-30')).toBe(33)
  })
})

describe('mergeExtracted: new fields', () => {
  it('accepts valid values and rejects out-of-range or malformed ones', () => {
    const v = merge({ age: 24, pulse: 80, gravida: 3, para: 2, mobile: '9876543210', lmpDate: '2026-04-10', nextVisitDate: '2026-12-14' })
    expect([v.age, v.pulse, v.gravida, v.para, v.mobile, v.lmpDate, v.nextVisitDate]).toEqual([24, 80, 3, 2, '9876543210', '2026-04-10', '2026-12-14'])

    const bad = merge({ age: 5, pulse: 300, gravida: 0, para: 99, mobile: '12345', lmpDate: '2027-01-01', nextVisitDate: '2020-01-01', weightKg: 130 })
    expect([bad.age, bad.pulse, bad.gravida, bad.para, bad.mobile, bad.lmpDate, bad.nextVisitDate, bad.weightKg]).toEqual([null, null, null, null, null, null, null, null])
  })

  it('rejects values outside the allowed lists', () => {
    const v = merge({ urineTest: 'weird' as never, fetalMovement: 'x' as never, placeOfDelivery: 'moon' as never, referredTo: 'y' as never, counselling: ['rest', 'nonsense' as never] })
    expect([v.urineTest, v.fetalMovement, v.placeOfDelivery, v.referredTo]).toEqual([null, null, null, null])
    expect(v.counselling).toEqual(['rest'])
  })

  it('keeps yes/no answers as real booleans only', () => {
    const v = merge({ transportArranged: true, benefitRegistered: false, calciumGiven: 'yes' as never, previousCaesarean: true })
    expect([v.transportArranged, v.benefitRegistered, v.calciumGiven, v.previousCaesarean]).toEqual([true, false, null, true])
  })

  it('only touches what was mentioned and records how each value arrived', () => {
    const base = visit({ age: 24, source: {} })
    const r = mergeExtracted(base, ex({ pulse: 80 }), { channel: 'speech', speechConfidence: 0.9 })
    expect(r.visit.age).toBe(24)
    expect(r.visit.pulse).toBe(80)
    expect(r.changed).toEqual(['pulse'])
    expect(r.visit.source.pulse?.source).toBe('speech')
    expect(mergeExtracted(base, ex({ pulse: 80, from: 'llm' }), { channel: 'typed' }).visit.source.pulse?.source).toBe('llm')
  })

  it('a husband’s name is stored as given, trimmed, and not when absurdly long', () => {
    expect(merge({ husbandName: '  Ramesh Yadav ' }).husbandName).toBe('Ramesh Yadav')
    expect(merge({ husbandName: 'x'.repeat(80) }).husbandName).toBeNull()
  })
})

describe('mobile numbers', () => {
  it('must be ten digits starting 6 to 9', () => {
    expect(validMobile('9876543210')).toBe(true)
    expect(validMobile('5876543210')).toBe(false)
    expect(validMobile('98765')).toBe(false)
  })
})

describe('danger and high-risk rules (new)', () => {
  const d = (over: Partial<Visit>) => evaluateDanger(visit(over))

  it('high BP with protein in the urine is flagged as pre-eclampsia', () => {
    expect(d({ bpSystolic: 150, bpDiastolic: 95, urineTest: 'albumin' }).referral.reasons).toEqual(['bp_high', 'preeclampsia'])
    expect(d({ bpSystolic: 120, bpDiastolic: 80, urineTest: 'albumin' }).referral.needed).toBe(false)
  })
  it('new danger symptoms refer', () => {
    for (const s of ['abdominal_pain', 'leaking_fluid', 'breathlessness'] as const) {
      expect(d({ symptoms: [s] }).referral.reasons).toEqual([s])
    }
  })
  it('reduced or absent baby movement refers once', () => {
    expect(d({ fetalMovement: 'reduced' }).referral.reasons).toEqual(['reduced_fetal_movement'])
    expect(d({ fetalMovement: 'reduced', symptoms: ['reduced_fetal_movement'] }).referral.reasons).toEqual(['reduced_fetal_movement'])
    expect(d({ fetalMovement: 'felt' }).referral.needed).toBe(false)
  })
  it('age, previous caesarean and anaemia mark a high-risk pregnancy without a same-day referral', () => {
    const r = d({ age: 17, previousCaesarean: true, hbTested: true, hb: 9 })
    expect(r.referral.needed).toBe(false)
    expect(r.highRisk).toBe(true)
    expect(r.riskFactors).toEqual(['anaemia', 'age_under_18', 'previous_caesarean'])
    expect(d({ age: 36 }).riskFactors).toEqual(['age_over_35'])
    expect(d({ age: 24 }).highRisk).toBe(false)
  })
  it('a referral makes the pregnancy high-risk', () => {
    expect(d({ symptoms: ['bleeding'] }).highRisk).toBe(true)
  })
})

describe('parser: the extra fields', () => {
  it('age and mobile', () => {
    expect(parse('umra 24 saal').age).toBe(24)
    expect(parse('24 years old').age).toBe(24)
    expect(parse('mobile 98765 43210').mobile).toBe('9876543210')
    expect(parse('9876543210').mobile).toBe('9876543210')
    expect(parse('hello').age).toBeUndefined()
  })
  it('urine test', () => {
    expect(parse('urine me albumin hai').urineTest).toBe('albumin')
    expect(parse('urine test normal').urineTest).toBe('normal')
    expect(parse('urine sugar aur albumin').urineTest).toBe('both')
    expect(parse('peshab ki jaanch nahi hui').urineTest).toBe('not_done')
  })
  it('calcium, fetal movement and delivery place', () => {
    expect(parse('calcium mil gaya').calciumGiven).toBe(true)
    expect(parse('calcium nahi mila').calciumGiven).toBe(false)
    expect(parse('bachcha hil raha hai').fetalMovement).toBe('felt')
    expect(parse('bachcha kam hil raha hai').fetalMovement).toBe('reduced')
    expect(parse('delivery sarkari aspatal me hogi').placeOfDelivery).toBe('govt_hospital')
    expect(parse('prasav ghar par hoga').placeOfDelivery).toBe('home')
    expect(parse('delivery phc me').placeOfDelivery).toBe('phc_chc')
  })
  it('does not set a delivery place without a delivery word', () => {
    expect(parse('private').placeOfDelivery).toBeUndefined()
  })
})

describe('height', () => {
  it('is kept in whole centimetres', () => {
    expect(merge({ heightCm: 157.48 }).heightCm).toBe(157)
  })
})
