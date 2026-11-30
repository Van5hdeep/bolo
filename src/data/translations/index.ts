/**
 * Machine-translated strings for the other languages, one JSON file per language code
 * (mr.json, bn.json, ...), generated from the Hindi and English source in ../prompts.ts by
 * `npm run translate`. A native-speaking health worker should review them before field use.
 * Any string missing from a file falls back to English.
 */
import type { Lang } from '../../domain/types'
import type { PromptKey } from '../prompts'

const files = import.meta.glob<Partial<Record<PromptKey, string>>>('./*.json', { eager: true, import: 'default' })

export const translations: Partial<Record<Lang, Partial<Record<PromptKey, string>>>> = {}
for (const [path, table] of Object.entries(files)) {
  const code = path.replace('./', '').replace('.json', '') as Lang
  translations[code] = table
}
