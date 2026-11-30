/**
 * Which language is she speaking? The speech service or the LLM tell us when they can;
 * otherwise the script of what she typed does (Tamil letters mean Tamil, and so on).
 */
import type { Lang } from '../domain/types'
import { normalizeText } from './text'

export const LANGUAGES: Array<{ code: Lang; native: string; english: string; voice: boolean }> = [
  { code: 'hi', native: 'हिन्दी', english: 'Hindi', voice: true },
  { code: 'en', native: 'English', english: 'English', voice: true },
  { code: 'mr', native: 'मराठी', english: 'Marathi', voice: true },
  { code: 'bn', native: 'বাংলা', english: 'Bengali', voice: true },
  { code: 'as', native: 'অসমীয়া', english: 'Assamese', voice: false },
  { code: 'or', native: 'ଓଡ଼ିଆ', english: 'Odia', voice: false },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', voice: true },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi', voice: true },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil', voice: true },
  { code: 'te', native: 'తెలుగు', english: 'Telugu', voice: true },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', voice: true },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam', voice: true },
]

export const LANG_CODES = LANGUAGES.map((l) => l.code)
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANG_CODES as string[]).includes(v)

/** Gnani's language codes ('as' and 'or' are not covered by Gnani). */
const GNANI: Partial<Record<Lang, string>> = {
  hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', pa: 'pa-IN', ta: 'ta-IN', te: 'te-IN', kn: 'kn-IN', ml: 'ml-IN',
}
export const gnaniCode = (l: Lang): string | null => GNANI[l] ?? null
export const fromGnaniCode = (code: string | null | undefined): Lang | null => {
  const base = (code ?? '').split('-')[0].toLowerCase()
  return isLang(base) ? base : null
}
export const hasServerVoice = (l: Lang): boolean => gnaniCode(l) !== null

/** Common romanized Hindi words: Latin text containing them is Hinglish, answered in Hindi. */
const ROMAN_HINDI = new Set(
  normalizeText(
    'hai hain nahi nahin haan mahina mahine ka ki ke ko mein aur tha thi hui hua gaya gayi lag rahi raha khatam goli dono tika ' +
      'bahut kam zyada jyada paanch saat aath nau das bata bataiye jaanch hui sir dard khoon sujan pet pati umra',
  ).split(' '),
)

const RANGES: Array<[number, number, Lang]> = [
  [0x0900, 0x097f, 'hi'], // Devanagari (Hindi, Marathi)
  [0x0980, 0x09ff, 'bn'], // Bengali script (Bengali, Assamese)
  [0x0a00, 0x0a7f, 'pa'],
  [0x0a80, 0x0aff, 'gu'],
  [0x0b00, 0x0b7f, 'or'],
  [0x0b80, 0x0bff, 'ta'],
  [0x0c00, 0x0c7f, 'te'],
  [0x0c80, 0x0cff, 'kn'],
  [0x0d00, 0x0d7f, 'ml'],
]

/** The script she wrote in, as its most likely language, or null for Latin or unclear text. */
export function scriptLang(text: string): Lang | null {
  const counts = new Map<Lang, number>()
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0
    for (const [lo, hi, lang] of RANGES) if (c >= lo && c <= hi) counts.set(lang, (counts.get(lang) ?? 0) + 1)
  }
  let best: Lang | null = null
  let n = 0
  for (const [lang, k] of counts) if (k > n) ((best = lang), (n = k))
  if (best === 'bn' && /[ৰৱ]/.test(text)) return 'as' // Assamese letters ৰ and ৱ
  return best
}

/** English words that a Hindi speaker typing in Latin letters would not normally use. */
const ENGLISH = new Set(
  normalizeText(
    'the is was has have had pressure blood month pregnant pregnancy weight tablets doses given done not she her and with ' +
      'seventh eighth ninth sixth fifth fourth third second first headache swelling bleeding visit delivery hospital ' +
      'normal high low pulse urine test sugar protein movement moving referred next ' +
      'a an are were be been am i you he him his they them we our my me it its this that these those of in on at to for from by ' +
      'or but no yes also very more less than then so as if when while after before about into out up down over under again ' +
      'still just only some any all each every both one two three four five six seven eight nine ten twenty thirty forty fifty ' +
      'kilos kilo kg years year old age husband wife mother father family home house village health worker nurse doctor ' +
      'iron calcium tablet tablets finished taken ate eating drinking water food rest tired weak feeling feels felt ' +
      'pain swelling feet legs face fever cough vomiting dizzy dizziness bleeding fits baby babys child children born ' +
      'pregnancy period last date today tomorrow week weeks days day morning evening night went came reached told said ' +
      'plans plan going will would should can could must need needs needed has have does did done good well fine better ' +
      'counselled counseled nutrition danger signs transport arranged registered district hospital phc chc anm referral ' +
      'notes note please check soon again here there where which what who how why because with without give gave given',
  ).split(' '),
)

/**
 * Latin-script text: Hindi spelled in English letters (Hinglish), English, or neither. A bare
 * name and ward ("Sunita Devi ward 4") says nothing about language, so it never switches.
 */
export function latinLang(text: string): Lang | null {
  if (!/[a-z]/i.test(text)) return null
  const tokens = normalizeText(text).split(' ')
  if (tokens.some((t) => ROMAN_HINDI.has(t))) return 'hi'
  return tokens.some((t) => ENGLISH.has(t)) ? 'en' : null
}

const sameScriptFamily = (a: Lang, b: Lang) =>
  (a === 'hi' || a === 'mr') && (b === 'hi' || b === 'mr') ? true : (a === 'bn' || a === 'as') && (b === 'bn' || b === 'as')

type Bucket = Lang | 'dev' | 'ben'

/** The bucket a word's script belongs to ('dev' is Hindi or Marathi, 'ben' is Bengali or Assamese), or null for Latin. */
function scriptBucket(word: string): Bucket | null {
  for (const ch of word) {
    const c = ch.codePointAt(0) ?? 0
    for (const [lo, hi, lang] of RANGES) {
      if (c >= lo && c <= hi) return lang === 'hi' ? 'dev' : lang === 'bn' ? 'ben' : lang
    }
  }
  return null
}

/**
 * How many words of each language a sentence has, for sentences that mix languages. Words in
 * another script count for that script's language; Latin words count as Hindi (Hinglish) or
 * English only when they are known words, so names, numbers and abbreviations (BP, Hb, TT) count for nothing.
 */
export function languageMix(text: string): Map<Bucket, number> {
  const mix = new Map<Bucket, number>()
  const add = (b: Bucket) => mix.set(b, (mix.get(b) ?? 0) + 1)
  for (const raw of text.split(/[\s,.;:!?।|()"“”]+/)) {
    const word = raw.replace(/[^\p{L}\p{M}\p{N}'-]/gu, '')
    if (!/\p{L}/u.test(word)) continue
    const bucket = scriptBucket(word)
    if (bucket) {
      add(bucket)
      continue
    }
    const latin = normalizeText(word)
    if (ROMAN_HINDI.has(latin)) add('hi')
    else if (ENGLISH.has(latin)) add('en')
  }
  return mix
}

export interface LangHints {
  /** reported by speech recognition (Gnani) */
  detected?: Lang | null
  /** reported by the LLM */
  llm?: Lang | null
}

/**
 * The language to reply in after this utterance, or the current one if it should not change.
 * A single word ("yes", "2") never switches the language; a clear sentence does.
 */
export function replyLanguage(current: Lang, text: string, hints: LangHints = {}): Lang {
  const words = normalizeText(text).split(' ').filter(Boolean).length
  const reported = hints.detected ?? hints.llm ?? null

  // A sentence in more than one language is answered in the one she used most.
  const ranked = [...languageMix(text)].sort((a, b) => b[1] - a[1])
  if (ranked.length >= 2) {
    const resolve = (b: Bucket): Lang => {
      if (b === 'dev') return reported === 'hi' || reported === 'mr' ? reported : current === 'hi' || current === 'mr' ? current : 'hi'
      if (b === 'ben') {
        if (/[ৰৱ]/.test(text)) return 'as'
        return reported === 'bn' || reported === 'as' ? reported : current === 'bn' || current === 'as' ? current : 'bn'
      }
      return b
    }
    const top = ranked[0][1]
    const tied = ranked.filter(([, n]) => n === top).map(([b]) => resolve(b))
    // a tie goes to what the speech service or the AI heard, then to the language already in use
    return tied.length === 1 ? tied[0] : ([reported, current].find((l) => l && tied.includes(l)) ?? tied[0])
  }

  if (reported && words >= 2) return reported
  const script = scriptLang(text)
  if (script) {
    // the same script can be two languages (Devanagari: Hindi or Marathi): do not flip between them
    if (sameScriptFamily(current, script)) return current
    return script
  }
  if (words >= 3) {
    const latin = latinLang(text)
    if (latin) return latin
  }
  return current
}

/** BCP-47 tag for dates and numbers in a language. */
export const localeOf = (l: Lang): string => `${l}-IN`
