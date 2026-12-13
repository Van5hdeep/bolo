/**
 * Symptoms from a sentence, with negation: "no bleeding" and "bukhar nahi hai" are not symptoms.
 * Plain rules, no AI. Works on text already normalised by normalizeText (commas are their own token).
 */
import { N } from './text'
import { suppressMilder } from '../domain/symptomRules'
import type { Symptom } from '../domain/types'

/** Words that say a thing is not so. A negation inside a matched phrase ("baby not moving") is part of the phrase. */
export const NEGATIONS = N(['no', 'not', 'nahi', 'nahin', 'nhi', 'never', 'without', 'none', 'नहीं', 'ना', 'नाही', 'नई'])

/** Where one clause ends and the next begins: a negation does not reach across these. */
const CLAUSE_BREAKS = new Set(N([',', 'aur', 'and', 'but', 'lekin', 'magar', 'par', 'ya', 'or', 'पण', 'और', 'लेकिन', 'मगर', 'या', 'आणि']))

/** After a negation, these mean the thing is going on ("bleeding is not stopping"), so it is not cancelled. */
const CONTINUING = ['ruk', 'stop', 'thum', 'band', 'kam', 'रुक', 'थम', 'बंद', 'थांब']

/** Small words that can sit between a symptom and the "nahi" that follows it: "bukhar hai nahi". */
const LINKS = new Set(N(['hai', 'hain', 'is', 'tha', 'thi', 'was', 'hua', 'hui', 'है', 'हैं', 'था', 'थी', 'आहे']))

interface Hit {
  start: number
  end: number
}

/** Every place the phrase occurs as whole words (a trailing * lets its last word run on). */
function occurrences(tokens: string[], phrase: string): Hit[] {
  const prefix = phrase.endsWith('*')
  const words = (prefix ? phrase.slice(0, -1) : phrase).split(' ')
  const hits: Hit[] = []
  for (let i = 0; i + words.length <= tokens.length; i++) {
    const ok = words.every((w, k) => (prefix && k === words.length - 1 ? tokens[i + k].startsWith(w) : tokens[i + k] === w))
    if (ok) hits.push({ start: i, end: i + words.length })
  }
  return hits
}

/** A negation within two words before, or right after (allowing "hai"), without crossing a clause break. */
function negated(tokens: string[], hit: Hit): boolean {
  for (let j = hit.start - 1; j >= Math.max(0, hit.start - 2); j--) {
    if (CLAUSE_BREAKS.has(tokens[j])) break
    if (NEGATIONS.includes(tokens[j])) return true
  }
  for (let j = hit.end; j < Math.min(tokens.length, hit.end + 2); j++) {
    const t = tokens[j]
    if (CLAUSE_BREAKS.has(t)) break
    if (NEGATIONS.includes(t)) {
      const next = tokens[j + 1] ?? ''
      // "bleeding is not stopping": still bleeding
      return !CONTINUING.some((c) => next.startsWith(c))
    }
    if (!LINKS.has(t)) break
  }
  return false
}

/** Words before "dard shuru" that make it some other pain starting (a headache, a toothache), not labour. */
const NOT_LABOUR_BEFORE = new Set(N(['sir', 'sar', 'head', 'dant', 'daant', 'tooth', 'kamar', 'back', 'seene', 'chhati', 'chest', 'सिर', 'सर', 'दांत', 'कमर', 'सीने', 'छाती']))

/** "in", "of": words that can sit between a body part and the pain. */
const PREPOSITIONS = new Set(N(['mein', 'me', 'ka', 'ki', 'ke', 'ko', 'par', 'pe', 'में', 'का', 'की', 'के', 'को', 'पर', 'पे']))

/**
 * A temperature said after the word for fever: 102 °F (38.9 °C) or more is a high fever, 99 to 101.9 °F
 * (37.5 to 38.8 °C) a fever. A normal reading ("bukhar 37.2") says there is no fever. Sets the symptom only;
 * the form has no temperature field.
 */
export function temperatureSymptom(text: string): 'fever' | 'high_fever' | 'normal' | null {
  const clean = text.replace(/[°º]/g, ' ')
  const m = /(?:^| )(?:bukhar|fever|temperature|temp|tapman|taap|ताप|बुखार|तापमान)(?: (?:hai|is|tha|was|of|ka|ki|ho|है|था|का|की))*(?: ,)? (\d{2,3}(?:\.\d)?)(?= |$)/.exec(clean)
  if (!m) return null
  const n = Number(m[1])
  if (n >= 102 && n <= 110) return 'high_fever'
  if (n >= 99 && n < 102) return 'fever'
  if (n >= 38.9 && n < 45) return 'high_fever'
  if (n >= 37.5 && n < 38.9) return 'fever'
  if ((n >= 35 && n < 37.5) || (n >= 95 && n < 99)) return 'normal'
  return null
}

/** The symptoms a sentence names, in the order of the phrase table; a negated one is left out. */
export function findSymptoms(text: string, table: Array<[Symptom, string[]]>): Symptom[] {
  const tokens = text.split(' ').filter(Boolean)
  const found = new Set<Symptom>()
  for (const [sym, phrases] of table) {
    // "none" is itself a way of saying nothing is wrong ("koi dikkat nahi")
    const hit = phrases.some((p) =>
      occurrences(tokens, p).some((h) => {
        // "sab theek nahi" is the opposite of "sab theek"; a phrase that already ends in the negation ("koi dikkat nahi") is not touched
        if (sym === 'none') return NEGATIONS.includes(tokens[h.end - 1]) || !NEGATIONS.includes(tokens[h.end] ?? '')
        if (sym === 'preterm_labour' && h.start > 0) {
          // "sir dard shuru" and "sir mein dard shuru": a headache, not labour
          const one = tokens[h.start - 1]
          const two = PREPOSITIONS.has(one) ? tokens[h.start - 2] : undefined
          if (NOT_LABOUR_BEFORE.has(one) || (two !== undefined && NOT_LABOUR_BEFORE.has(two))) return false
        }
        return !negated(tokens, h)
      }),
    )
    if (hit) found.add(sym)
  }
  const temp = temperatureSymptom(text)
  if (temp === 'normal') found.delete('fever')
  else if (temp) found.add(temp)
  // keep the phrase-table order (the temperature, if it was the only source, goes last)
  const order = table.map(([s]) => s)
  return suppressMilder([...found].sort((a, b) => order.indexOf(a) - order.indexOf(b)))
}
