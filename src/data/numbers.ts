import { normalizeText } from '../engine/text'

/**
 * Hindi (Devanagari and romanized) and English number words, 0 to 100.
 * Each row: value, then every spelling we accept.
 */
const ROWS: Array<[number, string[]]> = [
  [0, ['शून्य', 'shunya', 'zero']],
  [1, ['एक', 'ek', 'one']],
  [2, ['दो', 'do', 'two']],
  [3, ['तीन', 'teen', 'three']],
  [4, ['चार', 'chaar', 'char', 'four']],
  [5, ['पांच', 'पाच', 'paanch', 'panch', 'five']],
  [6, ['छह', 'छः', 'छे', 'chhah', 'chhe', 'chheh', 'chah', 'six']],
  [7, ['सात', 'saat', 'sat', 'seven']],
  [8, ['आठ', 'aath', 'ath', 'eight']],
  [9, ['नौ', 'nau', 'nine']],
  [10, ['दस', 'das', 'ten']],
  [11, ['ग्यारह', 'gyarah', 'gyaarah', 'eleven']],
  [12, ['बारह', 'barah', 'baarah', 'twelve']],
  [13, ['तेरह', 'terah', 'thirteen']],
  [14, ['चौदह', 'chaudah', 'chaudaha', 'fourteen']],
  [15, ['पंद्रह', 'पन्द्रह', 'pandrah', 'pandraha', 'fifteen']],
  [16, ['सोलह', 'solah', 'sixteen']],
  [17, ['सत्रह', 'satrah', 'seventeen']],
  [18, ['अठारह', 'atharah', 'atharaha', 'eighteen']],
  [19, ['उन्नीस', 'unnis', 'nineteen']],
  [20, ['बीस', 'bees', 'bis', 'twenty']],
  [21, ['इक्कीस', 'ikkis', 'ikkees']],
  [22, ['बाईस', 'baees', 'baais', 'baaees', 'bais']],
  [23, ['तेईस', 'teis', 'teees']],
  [24, ['चौबीस', 'chaubis', 'chobis']],
  [25, ['पच्चीस', 'pachchis', 'pacchis', 'pachis']],
  [26, ['छब्बीस', 'chhabbis', 'chabbis']],
  [27, ['सत्ताईस', 'sattais', 'sattaees']],
  [28, ['अट्ठाईस', 'अठाईस', 'atthais', 'athais']],
  [29, ['उनतीस', 'untis', 'unatis']],
  [30, ['तीस', 'tees', 'tis', 'thirty']],
  [31, ['इकतीस', 'iktis', 'ektis']],
  [32, ['बत्तीस', 'battis', 'battees']],
  [33, ['तैंतीस', 'तेंतीस', 'taintis', 'tentis']],
  [34, ['चौंतीस', 'chauntis', 'chautis']],
  [35, ['पैंतीस', 'paintis', 'pentis']],
  [36, ['छत्तीस', 'chhattis', 'chattis']],
  [37, ['सैंतीस', 'saintis', 'sentis']],
  [38, ['अड़तीस', 'अडतीस', 'adtis', 'artis']],
  [39, ['उनतालीस', 'untalis']],
  [40, ['चालीस', 'chalis', 'chaalis', 'forty']],
  [41, ['इकतालीस', 'iktalis']],
  [42, ['बयालीस', 'bayalis', 'byalis']],
  [43, ['तैंतालीस', 'taintalis', 'tentalis']],
  [44, ['चौवालीस', 'चवालीस', 'chauwalis', 'chavalis']],
  [45, ['पैंतालीस', 'paintalis', 'pentalis']],
  [46, ['छियालीस', 'chhiyalis', 'chiyalis']],
  [47, ['सैंतालीस', 'saintalis', 'sentalis']],
  [48, ['अड़तालीस', 'अडतालीस', 'adtalis', 'artalis']],
  [49, ['उनचास', 'unchas', 'unanchas']],
  [50, ['पचास', 'pachas', 'fifty']],
  [51, ['इक्यावन', 'ikyawan', 'ikyavan']],
  [52, ['बावन', 'bawan', 'baavan', 'bavan']],
  [53, ['तिरपन', 'तिरेपन', 'tirpan', 'tirepan']],
  [54, ['चौवन', 'chauwan', 'chavan']],
  [55, ['पचपन', 'pachpan']],
  [56, ['छप्पन', 'chhappan', 'chappan']],
  [57, ['सत्तावन', 'sattawan', 'sattavan']],
  [58, ['अट्ठावन', 'अठावन', 'atthawan', 'athavan']],
  [59, ['उनसठ', 'unsath']],
  [60, ['साठ', 'saath', 'sixty']],
  [61, ['इकसठ', 'iksath']],
  [62, ['बासठ', 'basath', 'baasath']],
  [63, ['तिरसठ', 'tirsath']],
  [64, ['चौंसठ', 'chaunsath', 'chausath']],
  [65, ['पैंसठ', 'painsath', 'pensath']],
  [66, ['छियासठ', 'chhiyasath', 'chiyasath']],
  [67, ['सड़सठ', 'सडसठ', 'sadsath']],
  [68, ['अड़सठ', 'अडसठ', 'adsath']],
  [69, ['उनहत्तर', 'unhattar', 'unahattar']],
  [70, ['सत्तर', 'sattar', 'seventy']],
  [71, ['इकहत्तर', 'ikhattar']],
  [72, ['बहत्तर', 'bahattar']],
  [73, ['तिहत्तर', 'tihattar']],
  [74, ['चौहत्तर', 'chauhattar']],
  [75, ['पचहत्तर', 'pachhattar']],
  [76, ['छिहत्तर', 'chhihattar']],
  [77, ['सतहत्तर', 'sathattar']],
  [78, ['अठहत्तर', 'athattar']],
  [79, ['उनासी', 'unasi', 'unyasi']],
  [80, ['अस्सी', 'assi', 'eighty']],
  [81, ['इक्यासी', 'ikyasi']],
  [82, ['बयासी', 'bayasi']],
  [83, ['तिरासी', 'tirasi']],
  [84, ['चौरासी', 'chaurasi']],
  [85, ['पचासी', 'pachasi']],
  [86, ['छियासी', 'chhiyasi']],
  [87, ['सत्तासी', 'sattasi']],
  [88, ['अट्ठासी', 'अठासी', 'atthasi']],
  [89, ['नवासी', 'nawasi', 'navasi']],
  [90, ['नब्बे', 'nabbe', 'nabbay', 'ninety']],
  [91, ['इक्यानवे', 'ikyanave', 'ikyanawe']],
  [92, ['बानवे', 'banave', 'baanave']],
  [93, ['तिरानवे', 'tiranave']],
  [94, ['चौरानवे', 'chauranave']],
  [95, ['पचानवे', 'pachanave']],
  [96, ['छियानवे', 'chhiyanave']],
  [97, ['सत्तानवे', 'sattanave']],
  [98, ['अट्ठानवे', 'अठानवे', 'atthanave']],
  [99, ['निन्यानवे', 'ninyanave', 'ninyanwe']],
]

const HUNDRED = ['सौ', 'sau', 'hundred'].map(normalizeText)

const WORDS = new Map<string, number>()
for (const [value, spellings] of ROWS) {
  for (const s of spellings) WORDS.set(normalizeText(s), value)
}

const EN_TENS = new Set([20, 30, 40, 50, 60, 70, 80, 90])
const isHundred = (w: string) => HUNDRED.includes(w)

/** Value of a single number word, or null. */
export function wordValue(w: string): number | null {
  const v = WORDS.get(normalizeText(w))
  return v === undefined ? null : v
}

/**
 * Replace every run of number words in `text` (already passed through normalizeText)
 * with digits. "ek sau tees" becomes "130"; "saat do" stays two numbers "7 2".
 * "hundred and thirty", "twenty one" and "sau paanch" are composed.
 */
export function wordsToDigits(text: string): string {
  const tokens = text.split(' ')
  const out: string[] = []
  let cur: number | null = null
  let hundredSeen = false
  let tail = false // the part after "sau" has been used

  const flush = () => {
    if (cur !== null) out.push(String(cur))
    cur = null
    hundredSeen = false
    tail = false
  }

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (isHundred(tok)) {
      if (cur === null) {
        cur = 100
        hundredSeen = true
      } else if (cur >= 1 && cur <= 9 && !hundredSeen) {
        cur = cur * 100
        hundredSeen = true
      } else {
        flush()
        cur = 100
        hundredSeen = true
      }
      continue
    }
    if (tok === 'and' && cur !== null && hundredSeen && !tail && i + 1 < tokens.length && WORDS.has(tokens[i + 1])) {
      continue
    }
    const v = WORDS.get(tok)
    if (v === undefined) {
      flush()
      out.push(tok)
      continue
    }
    if (cur === null) {
      cur = v
    } else if (hundredSeen && !tail && cur % 100 === 0 && v < 100 && v > 0) {
      cur += v
      tail = true
    } else if (!hundredSeen && EN_TENS.has(cur) && /^[a-z]+$/.test(tokens[i - 1] ?? '') && v >= 1 && v <= 9 && /^[a-z]+$/.test(tok) && ['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'].includes(tokens[i - 1])) {
      cur += v
    } else {
      flush()
      cur = v
    }
  }
  flush()
  return out.join(' ')
}
