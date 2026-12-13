import { describe, expect, it } from 'vitest'
import { bandOf, bmiOf } from '../src/domain/bmi'

describe('BMI', () => {
  it('uses the Asian Indian cut-offs', () => {
    expect(bandOf(18.4)).toBe('under')
    expect(bandOf(18.5)).toBe('normal')
    expect(bandOf(22.9)).toBe('normal')
    expect(bandOf(23)).toBe('over')
    expect(bandOf(24.9)).toBe('over')
    expect(bandOf(25)).toBe('obese')
  })
  it('works out the value to one decimal', () => {
    expect(bmiOf(96, 160)).toEqual({ value: 37.5, band: 'obese' })
    expect(bmiOf(54, 155)).toEqual({ value: 22.5, band: 'normal' })
  })
  it('needs both measurements in range', () => {
    expect(bmiOf(96, null)).toBeNull()
    expect(bmiOf(null, 160)).toBeNull()
    expect(bmiOf(96, 90)).toBeNull()
  })
})
