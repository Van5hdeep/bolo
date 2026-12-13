import { describe, expect, it } from 'vitest'
import { sosStepFromSpeech } from '../src/domain/sosVoice'

const step = (t: string) => sosStepFromSpeech(t)

describe('sosStepFromSpeech: arrived', () => {
  it.each(['ambulance aa gayi', 'Gaadi aa gayi', 'gaadi aa gayi!', 'ambulance arrived', 'help arrived', 'एम्बुलेंस आ गई', 'गाड़ी आ गयी', 'रुग्णवाहिका आली', 'ambulance aali'])('%s', (t) => {
    expect(step(t)).toEqual({ step: 'arrived' })
  })
})

describe('sosStepFromSpeech: left', () => {
  it.each(['nikal gaye', 'ghar se nikal gaye', 'left for hospital', 'निकल गए', 'हम निकले', 'निघालो', 'nighalo'])('%s', (t) => {
    expect(step(t)).toEqual({ step: 'left' })
  })
})

describe('sosStepFromSpeech: reached, with or without a facility', () => {
  it('without a facility', () => {
    expect(step('reached hospital')).toEqual({ step: 'reached' })
    expect(step('hospital pahunch gaye')).toEqual({ step: 'reached' })
    expect(step('पहुँच गए')).toEqual({ step: 'reached' })
    expect(step('पोहोचलो')).toEqual({ step: 'reached' })
  })
  it('a facility word sets the facility', () => {
    expect(step('PHC pahunch gaye')).toEqual({ step: 'reached', facility: 'phc' })
    expect(step('CHC pahunch gaye')).toEqual({ step: 'reached', facility: 'chc' })
    expect(step('reached district hospital')).toEqual({ step: 'reached', facility: 'district' })
    expect(step('जिला अस्पताल पहुँच गए')).toEqual({ step: 'reached', facility: 'district' })
    expect(step('private hospital pahunch gaye')).toEqual({ step: 'reached', facility: 'private' })
  })
  it('the ambulance reaching is arrived, us reaching the PHC is reached', () => {
    expect(step('ambulance pahunch gayi')).toEqual({ step: 'arrived' })
    expect(step('ambulance PHC pahunch gayi')).toEqual({ step: 'reached', facility: 'phc' })
  })
})

describe('sosStepFromSpeech: seen', () => {
  it.each(['doctor ne dekha', 'seen by doctor', 'डॉक्टर ने देखा', 'डॉक्टरांनी पाहिले'])('%s', (t) => {
    expect(step(t)).toEqual({ step: 'seen' })
  })
})

describe('sosStepFromSpeech: outcome', () => {
  it('admitted, delivered, sent home, sent on', () => {
    expect(step('bharti ho gayi')).toEqual({ outcome: 'admitted' })
    expect(step('admitted')).toEqual({ outcome: 'admitted' })
    expect(step('भर्ती')).toEqual({ outcome: 'admitted' })
    expect(step('baby ho gaya')).toEqual({ outcome: 'delivered' })
    expect(step('प्रसव हो गया')).toEqual({ outcome: 'delivered' })
    expect(step('ghar bhej diya')).toEqual({ outcome: 'sent_home' })
    expect(step('bade hospital bheja')).toEqual({ outcome: 'referred_higher' })
  })
})

describe('sosStepFromSpeech: everything else is left for the visit', () => {
  it.each(['BP 140 by 90', 'aaj aayi thi', 'Hb 8.9', 'sixth month', 'Td 2 doses', 'planned place of delivery PHC', 'kal ambulance ka number', 'left leg swelling', 'normal', ''])('%s', (t) => {
    expect(step(t)).toBeNull()
  })
})
