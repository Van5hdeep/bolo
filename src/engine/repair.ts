/**
 * Speech recognition mishears medical words ("T-seron" for "caesarean", "hemoglobine" for
 * "haemoglobin", "bee pee" for "BP") and splits numbers oddly ("one forty over ninety").
 * Before the parser reads a sentence, this turns the near-misses it can be sure about into
 * the word that was meant. It works on text already put through `normalizeText`.
 *
 * It only repairs words close to a long, specific medical term, so a name is never turned
 * into one. Anything else is left for the AI to interpret.
 */

/** Long terms a misheard word is snapped to. */
const TERMS = [
  'haemoglobin', 'hemoglobin', 'pregnancy', 'pregnant', 'caesarean', 'tetanus', 'pressure', 'swelling', 'headache', 'bleeding',
  'injection', 'tablets', 'finished', 'hospital', 'vomiting', 'dizziness', 'convulsions', 'calcium', 'albumin', 'symptoms', 'delivery',
  'ultrasound', 'movement', 'previous', 'fever',
]
const TERM_SET = new Set(TERMS)

/** Phrases the recogniser produces for a term, written as it comes out of `normalizeText`. */
const PHRASES: Array<[RegExp, string]> = [
  [/(?<![a-z])(?:bee|b) (?:pee|p)(?![a-z])/g, 'bp'],
  [/(?<![a-z])(?:tee|t) (?:tee|t)(?![a-z])/g, 'tt'],
  [/(?<![a-z])h b(?![a-z])/g, 'hb'],
  [/(?<![a-z])(?:hemo|haemo|hema|heema) (?:globin|globine|globen)(?![a-z])/g, 'haemoglobin'],
  [/(?<![a-z])(?:ay|eye) (?:ron|rone)(?![a-z])/g, 'iron'],
  // "T-seron", "see section", "c section", "sea zarian" and the like
  [/(?<![a-z])(?:t|c|see|sea|cee|se|si) ?(?:seron|seran|sezaron|sizarean|section|serean|zarean|zarian|sezarian|sarean|sarian|zerian)(?![a-z])/g, 'caesarean'],
  [/(?<![a-z])(?:cesarean|cesarian|caesarian|ceasarean|ceasarian|sezarean|sezarian|sizarian|seizarean|sizerean|cesaren|ceserean)(?![a-z])/g, 'caesarean'],
]

const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 }

/** "one forty over ninety" is 140 over 90: a spoken BP drops the word "hundred". */
function hundredsDropped(text: string): string {
  const re = /(?<![a-z\d])(?:one|ek|एक) (twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (one|two|three|four|five|six|seven|eight|nine))?(?= (?:over|by|upon|on|bata|bai|बटा|बाई|ओवर|\d))/g
  return text.replace(re, (_, tens: string, unit?: string) => String(100 + TENS[tens] + (unit ? UNITS[unit] : 0)))
}

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}

/** The term a Latin-letter word was most likely meant to be, or null if it is not close to any. */
export function nearestTerm(word: string): string | null {
  if (word.length < 6 || !/^[a-z]+$/.test(word) || TERM_SET.has(word)) return null
  const allowed = word.length >= 9 ? 2 : 1
  let best: string | null = null
  let bestD = allowed + 1
  for (const term of TERMS) {
    if (term[0] !== word[0] || Math.abs(term.length - word.length) > allowed) continue
    const d = distance(word, term)
    if (d < bestD) {
      bestD = d
      best = term
    }
  }
  return best
}

export function repairTranscript(normalized: string): string {
  let t = normalized
  for (const [re, to] of PHRASES) t = t.replace(re, to)
  t = hundredsDropped(t)
  return t
    .split(' ')
    .map((w) => nearestTerm(w) ?? w)
    .join(' ')
}
