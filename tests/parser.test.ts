import { describe, expect, it } from 'vitest'
import { parse } from '../src/engine/parser'
import { DEVANAGARI, ROMAN } from './fixtures'

function expectTestSentence(text: string, name: string) {
  const r = parse(text, { allowName: true })
  expect(r.name).toBe(name)
  expect(r.ward).toBe(4)
  expect(r.gestationMonth).toBe(7)
  expect(r.bpSystolic).toBe(130)
  expect(r.bpDiastolic).toBe(90)
  expect(r.ttDoses).toBe('2')
  expect(r.ifaStatus).toBe('finished')
  expect(r.symptoms).toEqual(['looks_anaemic'])
  expect(r.hb ?? null).toBeNull()
  expect(r.hbTested ?? null).toBeNull()
}

describe('parser: test sentence', () => {
  it('romanized', () => expectTestSentence(ROMAN, 'Sunita Devi'))
  it('Devanagari', () => expectTestSentence(DEVANAGARI, 'सुनीता देवी'))
})

describe('parser: BP', () => {
  it.each([
    ['130/90', 130, 90],
    ['BP 130 over 90', 130, 90],
    ['bp 120 by 80', 120, 80],
    ['one hundred twenty over eighty', 120, 80],
    ['ek sau tees by nabbe', 130, 90],
    ['एक सौ तीस बटा नब्बे', 130, 90],
    ['बीपी 140 बाय 100', 140, 100],
    ['BP 110 70', 110, 70],
  ])('%s', (text, sys, dia) => {
    const r = parse(text)
    expect([r.bpSystolic, r.bpDiastolic]).toEqual([sys, dia])
  })
  it('rejects out-of-range values', () => {
    expect(parse('BP 300 by 90').bpSystolic).toBeUndefined()
  })
  it('rejects diastolic above systolic', () => {
    expect(parse('bp 80 by 120').bpSystolic).toBeUndefined()
  })
})

describe('parser: month', () => {
  it.each([
    ['7 mahina', 7],
    ['seventh month', 7],
    ['saatwa mahina', 7],
    ['aathva mahina chal raha hai', 8],
    ['पांचवां महीना', 5],
    ['month 3', 3],
  ])('%s', (text, n) => expect(parse(text).gestationMonth).toBe(n))
  it('a bare number answers the month question', () => {
    expect(parse('6', { expected: 'gestationMonth' }).gestationMonth).toBe(6)
    expect(parse('chhatha', { expected: 'gestationMonth' }).gestationMonth).toBe(6)
  })
  it('does not guess a month without a month word', () => {
    expect(parse('first dose lag gaya, TT 1').gestationMonth).toBeUndefined()
  })
})

describe('parser: Hb', () => {
  it('Hb with a number', () => {
    const r = parse('Hb 9.5')
    expect(r.hb).toBe(9.5)
    expect(r.hbTested).toBe(true)
  })
  it('Hb with Hindi number words', () => expect(parse('hemoglobin nau').hb).toBe(9))
  it('"saadhe nau"', () => expect(parse('hb saadhe nau').hb).toBe(9.5))
  it('not done', () => {
    expect(parse('Hb nahi hua').hbTested).toBe(false)
    expect(parse('khoon ki jaanch nahi hui').hbTested).toBe(false)
  })
  it('bare answers while Hb is asked', () => {
    expect(parse('nahi hui', { expected: 'hb' }).hbTested).toBe(false)
    expect(parse('10.5', { expected: 'hb' }).hb).toBe(10.5)
    expect(parse('haan hui', { expected: 'hb' }).hbTested).toBe(true)
  })
  it('an out-of-range Hb is dropped but the test is kept', () => {
    const r = parse('Hb 95')
    expect(r.hb).toBeNull()
    expect(r.hbTested).toBe(true)
  })
  it('"khoon ki kami" is a symptom, not an Hb test', () => {
    const r = parse('khoon ki kami hai')
    expect(r.hbTested).toBeUndefined()
    expect(r.symptoms).toEqual(['looks_anaemic'])
  })
})

describe('parser: TT, IFA, symptoms, other', () => {
  it('TT variants', () => {
    expect(parse('TT dono').ttDoses).toBe('2')
    expect(parse('both TT done').ttDoses).toBe('2')
    expect(parse('tika ek lag gaya').ttDoses).toBe('1')
    expect(parse('TT booster').ttDoses).toBe('booster')
    expect(parse('TT nahi laga').ttDoses).toBe('0')
    expect(parse('dono', { expected: 'ttDoses' }).ttDoses).toBe('2')
  })
  it('Td (the new name for TT) is read too', () => {
    expect(parse('Td dono lag gaye').ttDoses).toBe('2')
    expect(parse('td booster').ttDoses).toBe('booster')
    expect(parse('Td nahi laga').ttDoses).toBe('0')
  })
  it('ward number is not read as a TT dose', () => {
    expect(parse('TT lag gaye ward 2').ttDoses).toBeUndefined()
  })
  it('IFA variants', () => {
    expect(parse('IFA khatam').ifaStatus).toBe('finished')
    expect(parse('iron ki goli hai').ifaStatus).toBe('has_tablets')
    expect(parse('goli nahi mili').ifaStatus).toBe('not_given')
    expect(parse('आयरन की गोली खत्म').ifaStatus).toBe('finished')
    expect(parse('khatam', { expected: 'ifaStatus' }).ifaStatus).toBe('finished')
  })
  it('danger symptoms', () => {
    expect(parse('khoon aa raha hai').symptoms).toEqual(['bleeding'])
    expect(parse('pairon mein sujan').symptoms).toEqual(['swelling'])
    expect(parse('bahut sir dard hai aur dhundhla dikh raha').symptoms).toEqual(['severe_headache', 'blurred_vision'])
    expect(parse('bachcha kam hil raha hai').symptoms).toEqual(['reduced_fetal_movement'])
    expect(parse('koi dikkat nahi').symptoms).toEqual(['none'])
  })
  it('weight', () => {
    expect(parse('weight 58 kg').weightKg).toBe(58)
    expect(parse('55 kilo').weightKg).toBe(55)
  })
  it('height, in cm or feet and inches, without disturbing weight or BP', () => {
    expect(parse('height 152 cm').heightCm).toBe(152)
    expect(parse('lambai 150').heightCm).toBe(150)
    expect(parse('5 feet 2 inches').heightCm).toBe(157)
    expect(parse('5 foot').heightCm).toBe(152)
    const r = parse('BP 118 over 72, weight 96 kg, height 160 cm')
    expect([r.bpSystolic, r.bpDiastolic, r.weightKg, r.heightCm]).toEqual([118, 72, 96, 160])
    expect(parse('height 90 cm').heightCm).toBeUndefined()
    expect(parse("5'2").heightCm).toBe(157)
    expect(parse('5’4"').heightCm).toBe(163)
  })
  it('a lone number is the answer to the question asked only when nothing else is said', () => {
    expect(parse('10.5', { expected: 'hb' }).hb).toBe(10.5)
    const r = parse("her height was 5'2 and weight was 98kg", { expected: 'hb' })
    expect(r.hb).toBeUndefined()
    expect([r.heightCm, r.weightKg]).toEqual([157, 98])
    expect(parse('weight 60 and 7', { expected: 'hb' }).hb).toBeUndefined()
    expect(parse('7', { expected: 'gestationMonth' }).gestationMonth).toBe(7)
  })
  it('never invents a field', () => {
    const r = parse('theek hai')
    expect(r.gestationMonth).toBeUndefined()
    expect(r.bpSystolic).toBeUndefined()
    expect(r.ttDoses).toBeUndefined()
    expect(r.ifaStatus).toBeUndefined()
    expect(r.symptoms).toBeUndefined()
  })
})

describe('parser: name', () => {
  it('only reads a name when asked to', () => {
    expect(parse('nahi hui').name).toBeUndefined()
    expect(parse('Sunita Devi').name).toBeUndefined()
    expect(parse('Sunita Devi', { allowName: true }).name).toBe('Sunita Devi')
  })
  it('stops at ward, keywords and "ki"', () => {
    expect(parse('Sunita Devi ward 4 saatwa mahina', { allowName: true }).name).toBe('Sunita Devi')
    expect(parse('Geeta devi ki jaanch', { allowName: true }).name).toBe('Geeta Devi')
    expect(parse('namaste, Rekha Kumari, ward 3', { allowName: true }).name).toBe('Rekha Kumari')
  })
  it('does not take answers or symptoms for a name', () => {
    expect(parse('haan', { allowName: true }).name).toBeUndefined()
    expect(parse('nahi hui', { allowName: true }).name).toBeUndefined()
    expect(parse('khoon ki kami hai', { allowName: true }).name).toBeUndefined()
  })
})

describe('a name introduced by the word for "name"', () => {
  it.each([
    ['patient ka naam Sita Devi hai ward 4', 'Sita Devi'],
    ['yeh toh patient ka naam Anita hai', 'Anita'],
    ['the patient name is Rekha Kumari, ward 2', 'Rekha Kumari'],
    ['mera naam Sunita hai', 'Sunita'],
    ['मरीज़ का नाम गीता देवी है', 'गीता देवी'],
  ])('%s', (text, name) => {
    expect(parse(text, { expected: 'name', allowName: true }).name).toBe(name)
  })

  it.each(['patient name ward 4', 'yeh toh patient hai', 'patient name', 'the woman'])('"%s" gives no name', (text) => {
    expect(parse(text, { expected: 'name', allowName: true }).name).toBeUndefined()
  })
})

describe('the name stops where the next field starts', () => {
  it.each([
    ['Sunita Yadav mobile number 9876543210', 'Sunita Yadav'],
    ['Sunita Yadav. Mobile number is 9876543210.', 'Sunita Yadav'],
    ['Sunita Yadav mobile number 9876543210 ward 4', 'Sunita Yadav'],
    ['Her name is Sunita Yadav and her mobile number is 9876543210', 'Sunita Yadav'],
    ['Sunita Yadav age 24', 'Sunita Yadav'],
    ['Sunita Yadav husband Ramesh Yadav', 'Sunita Yadav'],
    ['सुनीता यादव मोबाइल नंबर 9876543210', 'सुनीता यादव'],
    ['सुनीता यादव उम्र 24 साल', 'सुनीता यादव'],
    ['Sunita Yadav phone 9876543210', 'Sunita Yadav'],
  ])('%s', (text, name) => {
    const ex = parse(text, { expected: 'name', allowName: true })
    expect(ex.name).toBe(name)
  })

  it('still reads the mobile number and age', () => {
    expect(parse('Sunita Yadav mobile number 9876543210', { expected: 'name', allowName: true }).mobile).toBe('9876543210')
    expect(parse('Sunita Yadav age 24', { expected: 'name', allowName: true }).age).toBe(24)
  })
})
