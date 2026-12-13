import { describe, expect, it } from 'vitest'
import { compareVisits, worstSeverity } from '../src/domain/compare'

const v = (over: Record<string, unknown>) => ({ visitDate: '2026-12-01', ashaId: '1101', ...over })

describe('comparing a visit with the one before', () => {
  it('finds nothing when the visits fit together', () => {
    const f = compareVisits(v({ gestationMonth: 6, ttDoses: '1', weightKg: 55, hb: 10, heightCm: 152 }), v({ visitDate: '2026-12-29', gestationMonth: 7, ttDoses: '2', weightKg: 57, hb: 10.5, heightCm: 153 }))
    expect(f).toEqual([])
    expect(worstSeverity(f)).toBeNull()
  })

  it('a month that goes backwards and fewer TT doses are conflicts', () => {
    const f = compareVisits(v({ gestationMonth: 8, ttDoses: '2' }), v({ visitDate: '2026-12-02', gestationMonth: 2, ttDoses: '1' }))
    expect(f.map((x) => [x.field, x.severity])).toEqual([
      ['gestationMonth', 'conflict'],
      ['ttDoses', 'conflict'],
    ])
    expect(worstSeverity(f)).toBe('conflict')
  })

  it('facts that do not change: height, age, husband, last period', () => {
    const f = compareVisits(
      v({ heightCm: 150, age: 24, husbandName: 'Ramesh', lmpDate: '2026-05-01' }),
      v({ heightCm: 160, age: 31, husbandName: 'Suresh', lmpDate: '2026-08-15' }),
    )
    expect(f.map((x) => x.field).sort()).toEqual(['age', 'heightCm', 'husbandName', 'lmpDate'])
    expect(f.every((x) => x.severity === 'conflict')).toBe(true)
  })

  it('big jumps in weight or Hb for the time between visits are worth a check', () => {
    const f = compareVisits(v({ weightKg: 55, hb: 7 }), v({ visitDate: '2026-12-08', weightKg: 96, hb: 12 }))
    expect(f.map((x) => [x.field, x.severity])).toEqual([
      ['weightKg', 'check'],
      ['hb', 'check'],
    ])
  })

  it('two different ASHAs within two weeks is a check; a month later it is not', () => {
    expect(compareVisits(v({}), v({ visitDate: '2026-12-05', ashaId: '1102' })).map((x) => x.field)).toEqual(['asha'])
    expect(compareVisits(v({}), v({ visitDate: '2027-01-10', ashaId: '1102' }))).toEqual([])
  })

  it('a month far from what the dates predict is a check', () => {
    const f = compareVisits(v({ gestationMonth: 3 }), v({ visitDate: '2026-12-10', gestationMonth: 7 }))
    expect(f.map((x) => [x.field, x.severity])).toEqual([['gestationMonth', 'check']])
  })
})
