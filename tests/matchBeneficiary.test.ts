import { describe, expect, it } from 'vitest'
import { matchBeneficiary, phoneticKey } from '../src/domain/matchBeneficiary'

describe('matchBeneficiary', () => {
  it('"sunita devi ward 4" picks the ward 4 Sunita', () => {
    const r = matchBeneficiary('sunita devi', 4)
    expect(r.status).toBe('one')
    expect(r.candidates[0].id).toBe('b01')
  })
  it('"sunita" alone returns two candidates', () => {
    const r = matchBeneficiary('sunita', null)
    expect(r.status).toBe('many')
    expect(r.candidates.map((c) => c.name).sort()).toEqual(['Sunita Devi', 'Sunita Kumari'])
  })
  it('ward breaks the tie for a first name', () => {
    const r = matchBeneficiary('sunita', 2)
    expect(r.status).toBe('one')
    expect(r.candidates[0].name).toBe('Sunita Kumari')
  })
  it('matches a Devanagari name', () => {
    const r = matchBeneficiary('सुनीता देवी', null)
    expect(r.status).toBe('one')
    expect(r.candidates[0].id).toBe('b01')
  })
  it('merges spelling variants', () => {
    expect(matchBeneficiary('suneeta dewi', null).candidates[0]?.id).toBe('b01')
    expect(phoneticKey('Sunita')).toBe(phoneticKey('सुनीता'))
  })
  it('returns none for an unknown name', () => {
    expect(matchBeneficiary('zzz qqq', null).status).toBe('none')
  })
})
