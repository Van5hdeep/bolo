import { describe, expect, it } from 'vitest'
import { wordsToDigits } from '../src/data/numbers'
import { normalizeText } from '../src/engine/text'

const conv = (s: string) => wordsToDigits(normalizeText(s))

describe('number words', () => {
  it('composes "ek sau tees" as 130', () => expect(conv('ek sau tees')).toBe('130'))
  it('reads Devanagari "नब्बे" as 90', () => expect(conv('नब्बे')).toBe('90'))
  it('keeps digits as they are', () => expect(conv('130')).toBe('130'))
  it('converts Devanagari digits', () => expect(conv('१३०')).toBe('130'))
  it('composes a whole Devanagari BP', () => expect(conv('एक सौ तीस बटा नब्बे')).toBe('130 बटा 90'))
  it('composes English "hundred and twenty"', () => expect(conv('hundred and twenty over eighty')).toBe('120 over 80'))
  it('composes English "twenty one"', () => expect(conv('twenty one')).toBe('21'))
  it('does not glue separate numbers', () => expect(conv('saat do')).toBe('7 2'))
  it('handles "sau paanch"', () => expect(conv('sau paanch')).toBe('105'))
})
