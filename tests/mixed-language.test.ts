import { describe, expect, it } from 'vitest'
import { languageMix, replyLanguage } from '../src/engine/language'

describe('a sentence in more than one language is answered in the one used most', () => {
  it('mostly English with a Hindi name', () => {
    const text = 'सुनीता देवी, ward 4, seventh month, blood pressure 130 by 90, haemoglobin 9.5, TT both doses given'
    expect(replyLanguage('hi', text)).toBe('en')
  })

  it('mostly Hindi with English medical terms', () => {
    const text = 'सुनीता देवी, वार्ड 4, सातवां महीना, BP 130 by 90, Hb 9.5, TT दोनों लग चुके हैं, आयरन की गोली खत्म हो गई'
    expect(replyLanguage('en', text)).toBe('hi')
  })

  it('Hinglish in Latin letters, Hindi words in the majority', () => {
    expect(replyLanguage('en', 'sunita devi ward 4, saatwa mahina hai, goli khatam ho gayi, sir dard hai, tablet taken')).toBe('hi')
  })

  it('Marathi in Devanagari mixed with English stays Marathi, not Hindi', () => {
    expect(replyLanguage('mr', 'सुनीता, सातवा महिना, पाय सुजले आहेत, BP is high, headache आहे')).toBe('mr')
  })

  it('a tie goes to what the speech service heard, then to the language in use', () => {
    expect(replyLanguage('hi', 'सातवां महीना seventh month', { detected: 'en' })).toBe('en')
    expect(replyLanguage('en', 'सातवां महीना seventh month')).toBe('en')
  })

  it('names, numbers and abbreviations do not count for any language', () => {
    expect(languageMix('Sunita Devi ward 4 BP 130 Hb 9.5').size).toBe(0)
  })

  it('a pure sentence is unchanged by this', () => {
    expect(replyLanguage('en', 'சுனிதா வார்டு 4')).toBe('ta')
    expect(replyLanguage('hi', 'she has a headache and swelling in her feet')).toBe('en')
  })
})
