/**
 * Strings for the screens added for the finale. Hindi and English are hand-written in
 * ./extraSource.ts; the other languages come from the machine translations in ./translations
 * (same files as the main strings, `npm run translate`) and fall back to English.
 */
import type { Lang } from '../domain/types'
import { en, hi } from './extraSource'
import type { ExtraKey } from './extraSource'
import { translations } from './translations'

export type { ExtraKey }

export function tx(lang: Lang, k: ExtraKey, vars: Record<string, string | number> = {}): string {
  const table = translations[lang] as Partial<Record<string, string>> | undefined
  const template: string = (lang === 'hi' ? hi[k] : table?.[k]) ?? en[k]
  return template.replace(/\{(\w+)\}/g, (_, v: string) => String(vars[v] ?? ''))
}
