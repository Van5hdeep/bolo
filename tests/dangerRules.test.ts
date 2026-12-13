import { describe, expect, it } from 'vitest'
import { evaluateDanger } from '../src/domain/dangerRules'
import { emptyVisit } from '../src/domain/schema'

const visit = (patch: Partial<ReturnType<typeof emptyVisit>>) => ({ ...emptyVisit(), ...patch })

describe('danger rules', () => {
  it('130/90 fires High BP (diastolic 90)', () => {
    const r = evaluateDanger(visit({ bpSystolic: 130, bpDiastolic: 90 }))
    expect(r.referral.needed).toBe(true)
    expect(r.referral.reasons).toEqual(['bp_high'])
  })
  it('120/80 fires nothing', () => {
    const r = evaluateDanger(visit({ bpSystolic: 120, bpDiastolic: 80 }))
    expect(r.referral).toEqual({ needed: false, reasons: [] })
  })
  it('160/100 is very high, not also high', () => {
    expect(evaluateDanger(visit({ bpSystolic: 160, bpDiastolic: 100 })).referral.reasons).toEqual(['bp_very_high'])
    expect(evaluateDanger(visit({ bpSystolic: 130, bpDiastolic: 110 })).referral.reasons).toEqual(['bp_very_high'])
  })
  it('Hb 6.5 fires severe anaemia', () => {
    const r = evaluateDanger(visit({ hbTested: true, hb: 6.5 }))
    expect(r.referral.reasons).toEqual(['hb_severe'])
  })
  it('Hb 9 is information only, no referral', () => {
    const r = evaluateDanger(visit({ hbTested: true, hb: 9 }))
    expect(r.referral.needed).toBe(false)
    expect(r.info).toEqual(['anaemia'])
  })
  it('an untested Hb never fires', () => {
    expect(evaluateDanger(visit({ hbTested: false, hb: null })).referral.needed).toBe(false)
  })
  it('danger symptoms refer, others do not', () => {
    expect(evaluateDanger(visit({ symptoms: ['bleeding'] })).referral.reasons).toEqual(['bleeding'])
    // looks anaemic is only information; fever, swelling and the like now mean "see the PHC today" (12:30 plan)
    expect(evaluateDanger(visit({ symptoms: ['looks_anaemic'] })).referral.needed).toBe(false)
    expect(evaluateDanger(visit({ symptoms: ['swelling', 'fever'] })).referral.reasons).toEqual(['fever', 'swelling'])
  })
})
