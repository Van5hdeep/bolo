import { describe, expect, it } from 'vitest'
import { buildRegister, carryOver, womanIdFor } from '../src/domain/register'
import { emptyVisit } from '../src/domain/schema'
import { computeStats } from '../src/domain/stats'
import type { StatVisit } from '../src/domain/stats'
import type { Visit } from '../src/domain/types'

const visit = (over: Partial<Visit>): Visit => ({ ...emptyVisit(), ...over })

describe('womanIdFor', () => {
  it('is stable for the same name and ward, and case-insensitive', () => {
    expect(womanIdFor('Sunita Devi', 4)).toBe('w:sunita-devi:4')
    expect(womanIdFor('SUNITA  DEVI', 4)).toBe('w:sunita-devi:4')
    expect(womanIdFor('Sunita Devi', null)).toBe('w:sunita-devi:')
  })
  it('keeps names in other scripts', () => {
    expect(womanIdFor('சுனிதா', 4)).toBe('w:சுனிதா:4')
  })
})

describe('buildRegister', () => {
  it('starts empty and only contains women with a saved visit', () => {
    expect(buildRegister([])).toEqual([])
    expect(buildRegister([visit({ beneficiaryId: null, spokenName: 'Nobody' })])).toEqual([])
  })

  it('takes the latest value she gave for each detail, and counts visits', () => {
    const id = 'w:sunita-devi:4'
    const reg = buildRegister([
      { ...visit({ beneficiaryId: id, spokenName: 'Sunita Devi', spokenWard: 4, age: 24, husbandName: 'Ramesh', visitDate: '2026-09-01' }), savedAt: '2026-09-01T10:00:00Z' },
      { ...visit({ beneficiaryId: id, spokenName: 'Sunita Devi', spokenWard: 4, age: 25, gravida: 2, visitDate: '2026-10-01' }), savedAt: '2026-10-01T10:00:00Z' },
    ])
    expect(reg).toHaveLength(1)
    expect(reg[0]).toMatchObject({ id, name: 'Sunita Devi', ward: 4, age: 25, husbandName: 'Ramesh', gravida: 2, visitCount: 2, lastVisitDate: '2026-10-01' })
    // nothing she never gave is invented
    expect(reg[0].mobile).toBeNull()
    expect(reg[0].lmpDate).toBeNull()
    expect(reg[0].para).toBeNull()
  })
})

describe('RCH ID', () => {
  const id = 'w:sunita-devi:4'
  it('the register keeps the latest RCH ID she was given, and the next visit carries it over', () => {
    const reg = buildRegister([
      { ...visit({ beneficiaryId: id, spokenName: 'Sunita Devi', spokenWard: 4, rchId: '123456789012', visitDate: '2026-09-01' }), savedAt: '2026-09-01T10:00:00Z' },
      { ...visit({ beneficiaryId: id, spokenName: 'Sunita Devi', spokenWard: 4, visitDate: '2026-10-01' }), savedAt: '2026-10-01T10:00:00Z' },
    ])
    expect(reg[0].rchId).toBe('123456789012')
    const next = carryOver(visit({ visitDate: '2026-11-30' }), reg[0])
    expect(next.rchId).toBe('123456789012')
    expect(next.source.rchId).toEqual({ source: 'record', confidence: 1 })
  })
  it('a woman with no RCH ID gets none', () => {
    const reg = buildRegister([{ ...visit({ beneficiaryId: id, spokenName: 'Sunita Devi', visitDate: '2026-09-01' }), savedAt: '2026-09-01T10:00:00Z' }])
    expect(reg[0].rchId).toBeNull()
    expect(carryOver(visit({ visitDate: '2026-11-30' }), reg[0]).rchId ?? null).toBeNull()
  })
})

describe('carryOver', () => {
  const woman = { id: 'w:a:1', name: 'A', ward: 1, age: 30, husbandName: 'H', mobile: null, lmpDate: '2026-04-10', gravida: 3, para: 2, previousCaesarean: true, heightCm: 152, visitCount: 1, lastVisitDate: '2026-10-01' }

  it('fills empty details and marks them as coming from her record', () => {
    const v = carryOver(visit({ visitDate: '2026-11-30' }), woman)
    expect(v.age).toBe(30)
    expect(v.previousCaesarean).toBe(true)
    expect(v.heightCm).toBe(152)
    expect(v.source.age).toEqual({ source: 'record', confidence: 1 })
    expect(v.mobile).toBeNull()
  })
  it('never overwrites what she said in this visit', () => {
    const v = carryOver(visit({ age: 31, visitDate: '2026-11-30' }), woman)
    expect(v.age).toBe(31)
    expect(v.source.age).toBeUndefined()
  })
  it('does not carry over a last period that is too old to be this pregnancy', () => {
    const v = carryOver(visit({ visitDate: '2027-03-01' }), woman)
    expect(v.lmpDate).toBeNull()
  })
})

describe('computeStats', () => {
  const saved = (over: Partial<StatVisit>): StatVisit => ({
    ...emptyVisit(),
    id: Math.random().toString(36),
    savedAt: '2026-11-29T08:00:00',
    status: 'saved',
    ...over,
  })
  const now = new Date('2026-11-30T12:00:00')

  it('is all zeros with no visits', () => {
    const s = computeStats([], now)
    expect(s.total).toBe(0)
    expect(s.submissionRate).toBeNull()
    expect(s.women).toBe(0)
    expect(s.last7).toHaveLength(7)
  })

  it('counts this month, submissions and referrals', () => {
    const s = computeStats(
      [
        saved({ beneficiaryId: 'w:a:1', spokenName: 'A', visitDate: '2026-11-02', status: 'submitted' }),
        saved({ beneficiaryId: 'w:b:2', spokenName: 'B', visitDate: '2026-11-10', referral: { needed: true, reasons: ['bp_high'] }, highRisk: true }),
        saved({ beneficiaryId: 'w:c:3', spokenName: 'C', visitDate: '2026-10-20' }),
      ],
      now,
    )
    expect(s.thisMonth).toEqual({ recorded: 2, submitted: 1, pending: 1, referrals: 1 })
    expect(s.submissionRate).toBe(0.5)
    expect(s.women).toBe(3)
    expect(s.highRiskWomen).toBe(1)
    expect(s.attention.map((a) => a.name)).toEqual(['B'])
    expect(s.attention[0].referral).toBe(true)
  })

  it('counts women with four or more visits and first-trimester registrations', () => {
    const four = [1, 2, 3, 4].map((n) =>
      saved({ beneficiaryId: 'w:a:1', spokenName: 'A', visitDate: `2026-0${n + 4}-01`, savedAt: `2026-0${n + 4}-01T08:00:00`, gestationMonth: n === 1 ? 3 : n + 2 }),
    )
    const s = computeStats([...four, saved({ beneficiaryId: 'w:b:2', spokenName: 'B', gestationMonth: 6 })], now)
    expect(s.fullAnc).toBe(1)
    expect(s.firstTrimester).toBe(1)
  })

  it('lists follow-ups, flags overdue ones, and uses only each woman’s latest visit', () => {
    const s = computeStats(
      [
        saved({ beneficiaryId: 'w:a:1', spokenName: 'A', savedAt: '2026-10-01T08:00:00', nextVisitDate: '2026-10-15' }),
        saved({ beneficiaryId: 'w:a:1', spokenName: 'A', savedAt: '2026-11-01T08:00:00', nextVisitDate: '2026-12-05' }),
        saved({ beneficiaryId: 'w:b:2', spokenName: 'B', nextVisitDate: '2026-11-25' }),
      ],
      now,
    )
    expect(s.followUps.map((f) => [f.name, f.daysFromToday])).toEqual([
      ['B', -5],
      ['A', 5],
    ])
  })

  it('counts visits saved on each of the last seven days', () => {
    const s = computeStats([saved({ savedAt: '2026-11-30T09:00:00' }), saved({ savedAt: '2026-11-30T10:00:00' }), saved({ savedAt: '2026-11-27T10:00:00' })], now)
    expect(s.last7.at(-1)).toEqual({ date: '2026-11-30', count: 2 })
    expect(s.last7.find((d) => d.date === '2026-11-27')?.count).toBe(1)
  })
})
