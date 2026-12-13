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

describe('sosStepFromSpeech: the emergency is over', () => {
  it('discharged is an outcome (the case that was missed)', () => {
    expect(step('bleeding has been contained and she if discharged')).toEqual({ outcome: 'sent_home' })
    expect(step('she is discharged')).toEqual({ outcome: 'sent_home' })
    expect(step('डिस्चार्ज हो गया')).toEqual({ outcome: 'sent_home' })
    expect(step('घरी सोडले')).toEqual({ outcome: 'sent_home' })
  })
  it('over, with no outcome said', () => {
    expect(step('bleeding has been contained')).toEqual({ over: true })
    expect(step('she is stable now')).toEqual({ over: true })
    expect(step('emergency over')).toEqual({ over: true })
    expect(step('sab theek hai')).toEqual({ over: true })
    expect(step('आपातकाल ख़त्म हो गया')).toEqual({ over: true })
    expect(step('आणीबाणी संपली')).toEqual({ over: true })
  })
  it('a step named in the same line wins', () => {
    expect(step('stable, PHC pahunch gaye')).toEqual({ step: 'reached', facility: 'phc' })
    expect(step('doctor ne dekha, she is stable')).toEqual({ step: 'seen' })
  })
})

describe('sosStepFromSpeech: an ordinary answer is not "the emergency is over"', () => {
  it.each(['theek hai', 'haan theek hai', 'BP 120 by 80 stable', 'Hb 9 stable', 'ठीक है'])('%s', (x) => {
    expect(step(x)).toBeNull()
  })
})

describe('sosStepFromSpeech: said the way the ASHA said it (13:03)', () => {
  it('"released by the doctor … out of danger" is an outcome, not a visit answer', () => {
    expect(step('Ok, the patient has been released by the doctor and he says that she is now out of danger')).toEqual({ outcome: 'sent_home' })
    expect(step('she was released')).toEqual({ outcome: 'sent_home' })
    expect(step('hospital ne chhod diya')).toEqual({ outcome: 'sent_home' })
  })
  it('out of danger, with no outcome said, asks how it ended', () => {
    for (const x of ['she is out of danger', 'now she is out of danger', 'no danger now', 'danger se bahar hai', 'khatre se bahar', 'खतरे से बाहर है', 'धोक्याबाहेर आहे', 'धोका टळला'])
      expect(step(x), x).toEqual({ over: true })
  })
  it('the doctor checked her is a step', () => {
    for (const x of ['doctor checked her', 'the doctor has examined her', 'doctor ne check kiya', 'डॉक्टर ने जाँच की']) expect(step(x), x).toEqual({ step: 'seen' })
  })
  it('still not over: she is in danger, BP answers', () => {
    for (const x of ['she is in danger', 'danger hai', 'BP 120 by 80 no danger', 'she is not out of danger']) expect(step(x), x).toBeNull()
  })
})

describe('sosStepFromSpeech: everything else is left for the visit', () => {
  it.each(['BP 140 by 90', 'aaj aayi thi', 'Hb 8.9', 'sixth month', 'Td 2 doses', 'planned place of delivery PHC', 'kal ambulance ka number', 'left leg swelling', 'normal', ''])('%s', (t) => {
    expect(step(t)).toBeNull()
  })
})

describe('sosStepFromSpeech: raised by mistake', () => {
  it.each(['false alarm', 'it was raised by mistake', 'galti se ho gaya', 'not an emergency', 'गलती से', 'चुकीचा अलार्म'])('%s', (t) => {
    expect(step(t)).toEqual({ outcome: 'false_alarm' })
  })
})
