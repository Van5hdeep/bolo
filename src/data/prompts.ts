/**
 * Everything the app says or labels. Hindi and English are written by hand here; the other
 * languages live in ./translations (machine translated from these, to be checked by native
 * speakers) and fall back to English for any string they lack.
 * Numbers are written as digits so text-to-speech reads them clearly.
 */
import type { Counselling, DeliveryPlace, FetalMovement, IfaStatus, Lang, ReferredTo, Symptom, TTDoses, UrineTest } from '../domain/types'
import { en, hi } from './source'
import type { PromptKey } from './source'
import { translations } from './translations'

export type { PromptKey }

type Vars = Record<string, string | number>






/** The hand-written source strings. The translation script reads these. */
export const SOURCE_TEXT = { hi: hi as Record<PromptKey, string>, en }

const tables: Record<Lang, Partial<Record<PromptKey, string>>> = {
  hi,
  en,
  mr: {},
  bn: {},
  gu: {},
  ta: {},
  te: {},
  kn: {},
  ml: {},
  pa: {},
  as: {},
  or: {},
  ...translations,
}

/** Text in a language, falling back to English for anything not translated. */
export function t(lang: Lang, key: PromptKey, vars: Vars = {}): string {
  const template: string = tables[lang]?.[key] ?? en[key]
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}

export const reasonText = (lang: Lang, code: string): string => t(lang, `reason.${code}` as PromptKey)
export const riskText = (lang: Lang, code: string): string => t(lang, `risk.${code}` as PromptKey)
export const ttText = (lang: Lang, v: TTDoses): string => t(lang, `tt.${v}` as PromptKey)
export const ifaText = (lang: Lang, v: IfaStatus): string => t(lang, `ifa.${v}` as PromptKey)
export const symptomText = (lang: Lang, v: Symptom): string => t(lang, `sym.${v}` as PromptKey)
export const urineText = (lang: Lang, v: UrineTest): string => t(lang, `urine.${v}` as PromptKey)
export const fetalText = (lang: Lang, v: FetalMovement): string => t(lang, `fetal.${v}` as PromptKey)
export const deliveryText = (lang: Lang, v: DeliveryPlace): string => t(lang, `delivery.${v}` as PromptKey)
export const referredText = (lang: Lang, v: ReferredTo): string => t(lang, `referred.${v}` as PromptKey)
export const counselText = (lang: Lang, v: Counselling): string => t(lang, `counsel.${v}` as PromptKey)
