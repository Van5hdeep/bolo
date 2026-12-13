import { describe, expect, it } from 'vitest'
import { daysSince, filterCounts, filterRows, logbookRows, timelineFor } from '../src/domain/logbook'
import type { Woman } from '../src/domain/types'
import type { AnmNote } from '../src/store/shared'
import type { SosEvent } from '../src/store/sos'

const NOW = new Date(2026, 11, 13, 9, 0, 0) // 13 Dec 2026, local time

const woman = (id: string, over: Partial<Woman> = {}): Woman => ({
  id,
  name: id,
  ward: 1,
  age: 24,
  husbandName: null,
  mobile: null,
  lmpDate: null,
  gravida: null,
  para: null,
  previousCaesarean: null,
  heightCm: null,
  visitCount: 1,
  lastVisitDate: '2026-12-03',
  lastVisit: { visitDate: '2026-12-03', gestationMonth: 5, highRisk: false } as Woman['lastVisit'],
  mine: true,
  ...over,
})

const sos = (over: Partial<SosEvent>): SosEvent =>
  ({
    id: 's1',
    ashaId: '1101',
    beneficiaryId: 'p',
    visitId: null,
    womanName: 'p',
    ward: 1,
    gestationMonth: 7,
    bp: null,
    hb: null,
    signs: [],
    level: 'now',
    createdAt: '2026-12-12T08:00:00Z',
    steps: {},
    called: null,
    facility: null,
    outcome: null,
    closedAt: null,
    ackAt: null,
    ackBy: null,
    updatedAt: '2026-12-12T08:00:00Z',
    syncState: 'synced',
    ...over,
  }) as SosEvent

const note = (over: Partial<AnmNote>): AnmNote => ({
  id: 'n1',
  text: 'check',
  beneficiaryId: 'p',
  womanName: 'p',
  visitId: null,
  findings: [],
  fromId: '2001',
  createdAt: '2026-12-12T09:00:00Z',
  reply: null,
  readAt: null,
  ...over,
})

describe('daysSince', () => {
  it('counts local calendar days', () => {
    expect(daysSince('2026-12-13', NOW)).toBe(0)
    expect(daysSince('2026-12-12', NOW)).toBe(1)
    expect(daysSince('2026-11-23', NOW)).toBe(20)
    expect(daysSince(null, NOW)).toBeNull()
  })
  it('does not shift a day late in the evening', () => {
    expect(daysSince('2026-12-12', new Date(2026, 11, 13, 23, 59))).toBe(1)
  })
})

describe('logbookRows', () => {
  const sunita = woman('sunita')
  const pooja = woman('pooja', { lastVisit: { visitDate: '2026-12-03', gestationMonth: 7, highRisk: true } as Woman['lastVisit'] })
  const anita = woman('anita', { lastVisitDate: null, lastVisit: null, visitCount: 0 })
  const old = woman('old', { lastVisitDate: '2026-10-01' })
  const kamla = woman('kamla', { mine: false, ashaName: 'Rekha' })
  const reg = [sunita, pooja, anita, old, kamla]

  it('flags High risk from the latest visit, like the dashboard', () => {
    const rows = logbookRows(reg, [], [], [], NOW)
    expect(rows.find((r) => r.womanId === 'pooja')?.high).toBe(true)
    expect(rows.find((r) => r.womanId === 'sunita')?.high).toBe(false)
  })

  it('a referral also makes her high risk', () => {
    const w = woman('r', { lastVisit: { visitDate: '2026-12-03', referral: { needed: true, reasons: ['bp_high'] } } as Woman['lastVisit'] })
    expect(logbookRows([w], [], [], [], NOW)[0].high).toBe(true)
  })

  it('Due: no visit in 30 days, and women never visited', () => {
    const rows = logbookRows(reg, [], [], [], NOW)
    expect(rows.find((r) => r.womanId === 'anita')?.due).toBe(true)
    expect(rows.find((r) => r.womanId === 'old')?.due).toBe(true)
    expect(rows.find((r) => r.womanId === 'sunita')?.due).toBe(false)
  })

  it('Emergency only while the SOS is open', () => {
    expect(logbookRows(reg, [], [sos({})], [], NOW).find((r) => r.womanId === 'pooja')?.emergency).toBe(false) // her id is "p"
    const open = [sos({ beneficiaryId: 'pooja' })]
    expect(logbookRows(reg, [], open, [], NOW).find((r) => r.womanId === 'pooja')?.emergency).toBe(true)
    const closed = [sos({ beneficiaryId: 'pooja', closedAt: '2026-12-12T12:00:00Z' })]
    expect(logbookRows(reg, [], closed, [], NOW).find((r) => r.womanId === 'pooja')?.emergency).toBe(false)
  })

  it('Note only while the ANM note is unread', () => {
    const unread = [note({ beneficiaryId: 'sunita' })]
    expect(logbookRows(reg, [], [], unread, NOW).find((r) => r.womanId === 'sunita')?.note).toBe(true)
    const read = [note({ beneficiaryId: 'sunita', readAt: '2026-12-12T10:00:00Z' })]
    expect(logbookRows(reg, [], [], read, NOW).find((r) => r.womanId === 'sunita')?.note).toBe(false)
  })

  it('hers first; another ASHA\'s woman appears only if she covered her', () => {
    expect(logbookRows(reg, [], [], [], NOW).some((r) => r.womanId === 'kamla')).toBe(false)
    const rows = logbookRows(reg, [{ beneficiaryId: 'kamla' }], [], [], NOW)
    expect(rows.at(-1)?.womanId).toBe('kamla')
    expect(rows.at(-1)?.mine).toBe(false)
  })

  it('reads the pregnancy month from the latest visit', () => {
    expect(logbookRows(reg, [], [], [], NOW).find((r) => r.womanId === 'pooja')?.month).toBe(7)
    expect(logbookRows(reg, [], [], [], NOW).find((r) => r.womanId === 'anita')?.month).toBeNull()
  })

  it('filter counts and filtered lists agree', () => {
    const rows = logbookRows(reg, [], [sos({ beneficiaryId: 'sunita' })], [], NOW)
    const c = filterCounts(rows)
    expect(c).toEqual({ all: 4, high: 1, emergency: 1, due: 2 })
    expect(filterRows(rows, 'due').map((r) => r.womanId).sort()).toEqual(['anita', 'old'])
    expect(filterRows(rows, 'all')).toHaveLength(4)
  })
})

describe('timelineFor', () => {
  it('mixes visits, emergencies and notes, newest first, for one woman', () => {
    const visits = [
      { beneficiaryId: 'p', savedAt: '2026-12-01T10:00:00Z', visitDate: '2026-12-01', ashaId: '1101' },
      { beneficiaryId: 'other', savedAt: '2026-12-05T10:00:00Z', visitDate: '2026-12-05', ashaId: '1101' },
    ]
    const items = timelineFor('p', '1101', visits, undefined, [sos({})], [note({})])
    expect(items.map((i) => i.type)).toEqual(['note', 'sos', 'visit'])
  })

  it('adds the latest visit by another ASHA but not a duplicate of her own', () => {
    const shared = { id: 'p', lastVisit: { visitDate: '2026-12-10', ashaId: '1102', gestationMonth: 6 } } as never
    const mine = { id: 'p', lastVisit: { visitDate: '2026-12-01', ashaId: '1101' } } as never
    const own = [{ beneficiaryId: 'p', savedAt: '2026-12-01T10:00:00Z', visitDate: '2026-12-01', ashaId: '1101' }]
    expect(timelineFor('p', '1101', own, shared, [], [])).toHaveLength(2)
    expect(timelineFor('p', '1101', own, mine, [], [])).toHaveLength(1)
  })
})
