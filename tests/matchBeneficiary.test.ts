import { describe, expect, it } from 'vitest'
import { matchWomen, phoneticKey } from '../src/domain/matchBeneficiary'
import { REGISTRY } from './fixtures'

describe('matchWomen', () => {
  it('"sunita devi ward 4" picks the ward 4 Sunita', () => {
    const r = matchWomen('sunita devi', 4, REGISTRY)
    expect(r.status).toBe('one')
    expect(r.candidates[0].id).toBe('w:sunita-devi:4')
  })
  it('"sunita" alone returns two candidates', () => {
    const r = matchWomen('sunita', null, REGISTRY)
    expect(r.status).toBe('many')
    expect(r.candidates.map((c) => c.name).sort()).toEqual(['Sunita Devi', 'Sunita Kumari'])
  })
  it('ward breaks the tie for a first name', () => {
    const r = matchWomen('sunita', 2, REGISTRY)
    expect(r.status).toBe('one')
    expect(r.candidates[0].name).toBe('Sunita Kumari')
  })
  it('matches a Devanagari spelling of a Latin name', () => {
    const r = matchWomen('सुनीता देवी', null, REGISTRY)
    expect(r.status).toBe('one')
    expect(r.candidates[0].id).toBe('w:sunita-devi:4')
  })
  it('merges spelling variants', () => {
    expect(matchWomen('suneeta dewi', null, REGISTRY).candidates[0]?.id).toBe('w:sunita-devi:4')
    expect(phoneticKey('Sunita')).toBe(phoneticKey('सुनीता'))
  })
  it('returns none for a name that is not in the register', () => {
    expect(matchWomen('zzz qqq', null, REGISTRY).status).toBe('none')
  })
  it('an empty register never matches anyone', () => {
    expect(matchWomen('Sunita Devi', 4, [])).toEqual({ status: 'none', candidates: [] })
  })
  it('a name in another script matches the same name written the same way', () => {
    const tamil = [{ ...REGISTRY[0], id: 'w:x:1', name: 'சுனிதா தேவி' }]
    expect(matchWomen('சுனிதா தேவி', null, tamil).status).toBe('one')
    expect(matchWomen('கீதா தேவி', null, tamil).status).toBe('none')
  })
})
