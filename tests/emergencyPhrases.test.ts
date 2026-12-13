import { describe, expect, it } from 'vitest'
import { parse } from '../src/engine/parser'

const syms = (text: string) => parse(text, { allowName: false }).symptoms ?? []

describe('a negated symptom does not count', () => {
  it('no bleeding', () => expect(syms('no bleeding')).toEqual([]))
  it('bukhar nahi hai', () => expect(syms('bukhar nahi hai')).toEqual([]))
  it('khoon nahi aaya, bukhar hai: only the fever', () => expect(syms('khoon nahi aaya, bukhar hai')).toEqual(['fever']))
  it('koi dikkat nahi is "none"', () => expect(syms('koi dikkat nahi')).toEqual(['none']))
  it('she has no fever', () => expect(syms('she has no fever')).toEqual([]))
  it('a negation does not reach across a comma or "aur"', () => {
    expect(syms('no bleeding, fever')).toEqual(['fever'])
    expect(syms('bleeding nahi aur bukhar hai')).toEqual(['fever'])
  })
})

describe('a negation inside the phrase is part of it', () => {
  it('baby not moving', () => expect(syms('baby not moving')).toEqual(['reduced_fetal_movement']))
  it('bachcha hilta nahi', () => expect(syms('bachcha hilta nahi')).toContain('reduced_fetal_movement'))
  it('hilta nahi', () => expect(syms('hilta nahi')).toEqual(['reduced_fetal_movement']))
})

describe('still happening is not cancelled', () => {
  it('bleeding is not stopping', () => expect(syms('bleeding is not stopping')).toEqual(['bleeding']))
  it('khoon aa raha hai, ruk nahi raha', () => expect(syms('khoon aa raha hai ruk nahi raha')).toEqual(['bleeding']))
})
