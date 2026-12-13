/**
 * Symptoms from a sentence, with negation: "no bleeding" and "bukhar nahi hai" are not symptoms.
 * Plain rules, no AI. Works on text already normalised by normalizeText (commas are their own token).
 */
import { N } from './text'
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

/** The symptoms a sentence names, in the order of the phrase table; a negated one is left out. */
export function findSymptoms(text: string, table: Array<[Symptom, string[]]>): Symptom[] {
  const tokens = text.split(' ').filter(Boolean)
  const found: Symptom[] = []
  for (const [sym, phrases] of table) {
    // "none" is itself a way of saying nothing is wrong ("koi dikkat nahi")
    const hit = phrases.some((p) => occurrences(tokens, p).some((h) => sym === 'none' || !negated(tokens, h)))
    if (hit) found.push(sym)
  }
  return found
}
