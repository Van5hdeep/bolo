import { describe, expect, it } from 'vitest'
import { isRatableCase, ratingSummary, starsText } from '../src/domain/rating'
import type { RatedNote } from '../src/domain/rating'

const rated = (stars: number, createdAt: string, comment: string | null = null, womanName = 'Sunita Devi'): RatedNote => ({
  rating: { stars, sosId: 's' + createdAt, comment, lang: 'en' },
  womanName,
  createdAt,
})

describe('ratingSummary', () => {
  it('no notes: nothing to show', () => {
    expect(ratingSummary([])).toEqual({ count: 0, average: null, latest: null })
  })

  it('only ordinary notes: nothing to show', () => {
    expect(ratingSummary([{ createdAt: '2026-12-10T10:00:00Z' }, { rating: null, createdAt: '2026-12-11T10:00:00Z' }])).toEqual({ count: 0, average: null, latest: null })
  })

  it('three ratings: the average to one decimal, and the newest one', () => {
    const s = ratingSummary([
      rated(5, '2026-12-10T10:00:00Z', 'Came at once.', 'Kamla Devi'),
      rated(4, '2026-12-12T10:00:00Z', 'Stayed with me.', 'Pooja Kumari'),
      rated(4, '2026-12-11T10:00:00Z', null, 'Anita Kumari'),
      { createdAt: '2026-12-13T10:00:00Z' }, // an ordinary note is left out
    ])
    expect(s.count).toBe(3)
    expect(s.average).toBe(4.3)
    expect(s.latest).toEqual({ stars: 4, comment: 'Stayed with me.', womanName: 'Pooja Kumari', at: '2026-12-12T10:00:00Z' })
  })

  it('a rating with no words: the newest has no comment', () => {
    const s = ratingSummary([rated(3, '2026-12-10T10:00:00Z', 'Fine.'), rated(5, '2026-12-12T10:00:00Z', '   ')])
    expect(s.latest).toMatchObject({ stars: 5, comment: null })
    expect(s.average).toBe(4)
  })

  it('one rating', () => {
    expect(ratingSummary([rated(5, '2026-12-10T10:00:00Z', 'Thank you')])).toMatchObject({ count: 1, average: 5 })
  })
})

describe('starsText', () => {
  it('filled and empty stars', () => {
    expect(starsText(4)).toBe('★★★★☆')
    expect(starsText(5)).toBe('★★★★★')
    expect(starsText(1)).toBe('★☆☆☆☆')
  })
  it('stays within 0 to 5', () => {
    expect(starsText(9)).toBe('★★★★★')
    expect(starsText(-2)).toBe('☆☆☆☆☆')
  })
})

describe('isRatableCase: only a closed emergency where the woman was cared for, with an ASHA', () => {
  it('yes', () => {
    for (const outcome of ['admitted', 'delivered', 'referred_higher', 'sent_home']) expect(isRatableCase({ closedAt: '2026-12-10T10:00:00Z', outcome }, '1101'), outcome).toBe(true)
  })
  it('no: open, false alarm, no outcome, no ASHA', () => {
    expect(isRatableCase({ closedAt: null, outcome: 'admitted' }, '1101')).toBe(false)
    expect(isRatableCase({ closedAt: '2026-12-10T10:00:00Z', outcome: 'false_alarm' }, '1101')).toBe(false)
    expect(isRatableCase({ closedAt: '2026-12-10T10:00:00Z', outcome: null }, '1101')).toBe(false)
    expect(isRatableCase({ closedAt: '2026-12-10T10:00:00Z', outcome: 'admitted' }, null)).toBe(false)
  })
})
