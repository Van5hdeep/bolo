import { describe, expect, it } from 'vitest'
import { parse } from '../src/engine/parser'
import { nearestTerm, repairTranscript } from '../src/engine/repair'
import { normalizeText } from '../src/engine/text'

const read = (text: string) => parse(text, { expected: null, allowName: false })

describe('repairTranscript', () => {
  it.each([
    ['bee pee 140 over 90', 'bp 140 over 90'],
    ['tee tee both doses', 'tt both doses'],
    ['no previous t seron', 'no previous caesarean'],
    ['c section before', 'caesarean before'],
    ['hemo globin is 9', 'haemoglobin is 9'],
    ['one forty over ninety', '140 over ninety'],
    ['one thirty five over eighty five', '135 over eighty five'],
  ])('%s', (said, meant) => expect(repairTranscript(normalizeText(said))).toBe(meant))

  it('turns a near-miss of a long medical word into that word', () => {
    expect(nearestTerm('hemoglobine')).toBe('hemoglobin')
    expect(nearestTerm('pregnency')).toBe('pregnancy')
    expect(nearestTerm('swellin')).toBe('swelling')
    expect(nearestTerm('headach')).toBe('headache')
  })

  it('leaves names and ordinary words alone', () => {
    for (const w of ['sunita', 'yadav', 'preeti', 'priyanka', 'ramesh', 'pressing', 'hospitality']) expect(nearestTerm(w)).toBeNull()
  })
})

describe('the parser reads a whole spoken form', () => {
  it('reads a BP said as "one forty over ninety", pulse, weight and Hb in words', () => {
    const ex = read('blood pressure is one forty over ninety. Pulse eighty two per minute. Her weight is fifty eight kgs. Hemoglobine is nine point five.')
    expect([ex.bpSystolic, ex.bpDiastolic]).toEqual([140, 90])
    expect(ex.pulse).toBe(82)
    expect(ex.weightKg).toBe(58)
    expect(ex.hb).toBe(9.5)
  })

  it('reads age in words and with "is"', () => {
    expect(read('Her age is twenty four').age).toBe(24)
    expect(read('उम्र 24 साल').age).toBe(24)
  })

  it('reads a previous caesarean said, denied, or misheard', () => {
    expect(read('no previous caesarean').previousCaesarean).toBe(false)
    expect(read('no previous T-seron detected').previousCaesarean).toBe(false)
    expect(read('she had a caesarean last time').previousCaesarean).toBe(true)
  })

  it('reads how many pregnancies and children', () => {
    const ex = read('This is her second pregnancy, one child born')
    expect(ex.gravida).toBe(2)
    expect(ex.para).toBe(1)
  })

  it('a month of pregnancy is not mistaken for the number of pregnancies', () => {
    const ex = read('she is in her seventh month of pregnancy')
    expect(ex.gestationMonth).toBe(7)
    expect(ex.gravida).toBeUndefined()
  })

  it('reads the user\'s whole dictation without the AI', () => {
    const ex = read(
      'she is in her seventh month of pregnancy। blood pressure is one forty over ninety। Pulse eighty two per minute. Her weight is fifty eight kgs. Hemoglobin is nine point five. No previous T-seron detected. TT both doses are given. iron tablets are finished',
    )
    expect(ex.gestationMonth).toBe(7)
    expect([ex.bpSystolic, ex.bpDiastolic]).toEqual([140, 90])
    expect(ex.pulse).toBe(82)
    expect(ex.weightKg).toBe(58)
    expect(ex.hb).toBe(9.5)
    expect(ex.previousCaesarean).toBe(false)
    expect(ex.ttDoses).toBe('2')
    expect(ex.ifaStatus).toBe('finished')
  })
})
