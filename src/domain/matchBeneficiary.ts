import beneficiariesJson from '../data/beneficiaries.json'
import { normalizeText } from '../engine/text'
import type { Beneficiary } from './types'

export const BENEFICIARIES: Beneficiary[] = beneficiariesJson as Beneficiary[]

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h',
}
const VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri',
}
const MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri',
}

/** Rough Devanagari to Latin, good enough to compare names by sound. */
export function translit(s: string): string {
  let out = ''
  const chars = [...s]
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (CONSONANTS[c]) {
      out += CONSONANTS[c]
      const next = chars[i + 1]
      if (next === '्') i++
      else if (next && MATRAS[next]) {
        out += MATRAS[next]
        i++
      } else out += 'a'
    } else if (VOWELS[c]) out += VOWELS[c]
    else if (c === 'ं') out += 'n'
    else if (/[ऀ-ॿ]/.test(c)) continue
    else out += c
  }
  return out
}

/** Phonetic key that merges common Indian spelling variants (v/w, sh/s, ee/i, aa/a, trailing a/h). */
export function phoneticKey(token: string): string {
  let k = translit(token).toLowerCase().replace(/[^a-z]/g, '')
  k = k
    .replace(/w/g, 'v')
    .replace(/sh|ss|z/g, 's')
    .replace(/ph/g, 'f')
    .replace(/ee|ii|ie|ey/g, 'i')
    .replace(/oo|uu/g, 'u')
    .replace(/[ah]/g, '')
  return k.replace(/(.)\1+/g, '$1')
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return dp[a.length][b.length]
}

export function similarity(a: string, b: string): number {
  if (a === b) return 1
  const m = Math.max(a.length, b.length)
  if (m === 0) return 1
  return 1 - levenshtein(a, b) / m
}

const SKIP_TOKENS = new Set(['ji', 'jee', 'जी', 'ward', 'vard', 'वार्ड'])

function nameKeys(name: string): string[] {
  return normalizeText(name)
    .split(' ')
    .filter((t) => t && !/\d/.test(t) && !SKIP_TOKENS.has(t))
    .map(phoneticKey)
    .filter(Boolean)
}

export const MATCH_THRESHOLD = 0.8
/** More candidates than this and she is asked for the full name instead. */
export const MAX_CANDIDATES = 4

export interface MatchResult {
  status: 'one' | 'many' | 'none'
  candidates: Beneficiary[]
}

/** Score of a spoken name against one woman's name: mean best-token similarity. */
export function nameScore(spoken: string, b: Beneficiary): number {
  const q = nameKeys(spoken)
  const bk = nameKeys(b.name)
  if (!q.length || !bk.length) return 0
  const total = q.reduce((sum, qt) => sum + Math.max(...bk.map((t) => similarity(qt, t))), 0)
  return total / q.length
}

export function matchBeneficiary(
  name: string,
  ward: number | null | undefined,
  list: Beneficiary[] = BENEFICIARIES,
): MatchResult {
  let scored = list
    .map((b) => ({ b, score: nameScore(name, b) }))
    .filter((x) => x.score >= MATCH_THRESHOLD)
    .sort((x, y) => y.score - x.score)
  if (!scored.length) return { status: 'none', candidates: [] }

  const top = scored[0].score
  scored = scored.filter((x) => x.score >= top - 0.08)

  if (ward != null) {
    const sameWard = scored.filter((x) => x.b.ward === ward)
    if (sameWard.length) scored = sameWard
  }
  if (scored.length === 1) return { status: 'one', candidates: [scored[0].b] }
  if (scored.length > MAX_CANDIDATES) return { status: 'none', candidates: [] }
  return { status: 'many', candidates: scored.map((x) => x.b) }
}
