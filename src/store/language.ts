/** The language she picked in the top bar, kept on this device so it is still there tomorrow. */
import type { Lang } from '../domain/types'
import { isLang } from '../engine/language'

const KEY = 'bolo.language'

export interface LanguageChoice {
  lang: Lang
  /** true: replies follow whichever language she speaks */
  auto: boolean
}

/** English, replying in whatever language she speaks, until she chooses otherwise. */
export const DEFAULT_LANGUAGE: LanguageChoice = { lang: 'en', auto: true }

export function savedLanguage(): LanguageChoice {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_LANGUAGE
    const j = JSON.parse(raw) as Partial<LanguageChoice>
    return isLang(j.lang) ? { lang: j.lang, auto: j.auto !== false } : DEFAULT_LANGUAGE
  } catch {
    return DEFAULT_LANGUAGE
  }
}

export function rememberLanguage(choice: LanguageChoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice))
  } catch {
    // storage may be blocked: the choice then lasts only until she reloads
  }
}
