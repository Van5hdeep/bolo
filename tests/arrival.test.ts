import { describe, expect, it } from 'vitest'
import { arrivalTone, minutesBetween } from '../src/domain/emergency'

describe('minutesBetween', () => {
  it('whole minutes, rounded down', () => {
    expect(minutesBetween('2026-12-13T10:00:00Z', '2026-12-13T10:12:59Z')).toBe(12)
    expect(minutesBetween('2026-12-13T10:00:00Z', '2026-12-13T10:00:30Z')).toBe(0)
  })
  it('never negative, and null when a time is missing or not a time', () => {
    expect(minutesBetween('2026-12-13T10:30:00Z', '2026-12-13T10:00:00Z')).toBe(0)
    expect(minutesBetween(undefined, '2026-12-13T10:00:00Z')).toBeNull()
    expect(minutesBetween('2026-12-13T10:00:00Z', null)).toBeNull()
    expect(minutesBetween('later', '2026-12-13T10:00:00Z')).toBeNull()
  })
})

describe('arrivalTone', () => {
  it('green within 20, amber 21 to 30, red above 30', () => {
    expect(arrivalTone(0)).toBe('ok')
    expect(arrivalTone(20)).toBe('ok')
    expect(arrivalTone(21)).toBe('slow')
    expect(arrivalTone(30)).toBe('slow')
    expect(arrivalTone(31)).toBe('late')
  })
})
