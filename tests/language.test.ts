import { describe, expect, it } from 'vitest'
import { fromGnaniCode, gnaniCode, hasServerVoice, isLang, latinLang, replyLanguage, scriptLang } from '../src/engine/language'

describe('scriptLang', () => {
  it.each([
    ['சுனிதா வார்டு', 'ta'],
    ['సునీత వార్డు', 'te'],
    ['ಸುನೀತಾ', 'kn'],
    ['സുനിത', 'ml'],
    ['સુનિતા', 'gu'],
    ['ਸੁਨੀਤਾ', 'pa'],
    ['ସୁନୀତା', 'or'],
    ['সুনিতা দেবী', 'bn'],
    ['নমিতা বৰুৱা', 'as'],
    ['सुनीता देवी', 'hi'],
  ])('%s is %s', (text, lang) => expect(scriptLang(text)).toBe(lang))
  it('is null for Latin text', () => expect(scriptLang('Sunita Devi')).toBeNull())
})

describe('latinLang', () => {
  it('Hindi in English letters is Hindi', () => expect(latinLang('saatwa mahina hai')).toBe('hi'))
  it('English words make it English', () => expect(latinLang('seventh month, blood pressure')).toBe('en'))
  it('a bare name and ward says nothing', () => expect(latinLang('Sunita Devi ward 4')).toBeNull())
})

describe('replyLanguage', () => {
  it('follows what the speech service or the AI reports for a real sentence', () => {
    expect(replyLanguage('hi', 'x y z', { detected: 'mr' })).toBe('mr')
    expect(replyLanguage('hi', 'x y z', { llm: 'ta' })).toBe('ta')
  })
  it('ignores a report for a single word', () => {
    expect(replyLanguage('hi', 'yes', { detected: 'en' })).toBe('hi')
  })
  it('does not flip between Hindi and Marathi on Devanagari alone', () => {
    expect(replyLanguage('mr', 'सुनीता सातवा महिना')).toBe('mr')
    expect(replyLanguage('hi', 'सुनीता सातवां महीना')).toBe('hi')
  })
  it('switches to the script of a different language', () => {
    expect(replyLanguage('hi', 'சுனிதா வார்டு 4')).toBe('ta')
    expect(replyLanguage('en', 'सुनीता')).toBe('hi')
  })
  it('keeps the current language when nothing is clear', () => {
    expect(replyLanguage('mr', '2')).toBe('mr')
    expect(replyLanguage('mr', 'Sunita Devi ward 4')).toBe('mr')
  })
})

describe('language codes', () => {
  it('maps to Gnani codes and back', () => {
    expect(gnaniCode('hi')).toBe('hi-IN')
    expect(gnaniCode('as')).toBeNull()
    expect(gnaniCode('or')).toBeNull()
    expect(fromGnaniCode('mr-IN')).toBe('mr')
    expect(fromGnaniCode('xx-IN')).toBeNull()
    expect(fromGnaniCode(null)).toBeNull()
  })
  it('knows which languages have a server voice', () => {
    expect(hasServerVoice('ta')).toBe(true)
    expect(hasServerVoice('as')).toBe(false)
  })
  it('validates language codes', () => {
    expect(isLang('ml')).toBe(true)
    expect(isLang('zz')).toBe(false)
    expect(isLang(5)).toBe(false)
  })
})
