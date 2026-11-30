import {
  HB_DONE_WORDS,
  HB_KEYWORDS,
  IFA_KEYWORDS,
  IFA_PHRASES,
  MONTH_WORDS,
  NAME_FILLERS,
  NAME_STOP_WORDS,
  NAME_SUFFIX_FILLERS,
  NO_WORDS,
  ORDINAL_STEMS,
  SYMPTOM_PHRASES,
  TT_KEYWORDS,
  TT_PHRASES,
  WARD_FILLER,
  WARD_WORDS,
  YES_WORDS,
  CANCEL_WORDS,
  REPEAT_WORDS,
} from '../data/glossary'
import { wordsToDigits } from '../data/numbers'
import { validBp, validHb, validMonth, validWeight } from '../domain/schema'
import type { Asking, Extracted, Symptom } from '../domain/types'
import { N, escapeRe, hasAny, noCommas, normalizeText, windowAround } from './text'

export interface ParseOptions {
  /** the field the app just asked about, so a bare "120 by 80" or "nahi" lands in the right place */
  expected?: Asking
  /** true while the woman has not been matched yet, so leading words may be a name */
  allowName?: boolean
}

const BP_SEPARATORS = N(['by', 'bye', 'bai', 'bay', 'bata', 'baata', 'bte', 'over', 'upon', 'on', 'बाई', 'बाय', 'बटा', 'बाइ', 'बटे', 'ओवर'])
const BP_KEYWORDS = N(['bp', 'b p', 'बीपी', 'बी पी', 'blood pressure', 'ब्लड प्रेशर'])
const WEIGHT_UNITS = N(['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'किलो', 'केजी'])
const WEIGHT_KEYWORDS = N(['weight', 'wajan', 'vajan', 'वजन'])
const NOTE_KEYWORDS = N(['note', 'notes', 'नोट'])

const alt = (xs: string[]) => xs.map((x) => escapeRe(x).replace(/ /g, ' ')).join('|')
const SEP_RE = alt(BP_SEPARATORS)
const BP_KW_RE = alt(BP_KEYWORDS)
const WARD_RE = alt(WARD_WORDS)
const WARD_FILL_RE = alt(WARD_FILLER)
const MONTH_STEM_RE = '(?:mahin\\S*|month\\S*|maah|महीन\\S*|माह)'
const WEIGHT_UNIT_RE = alt(WEIGHT_UNITS)
const WEIGHT_KW_RE = alt(WEIGHT_KEYWORDS)

/** First words of symptom phrases: a spoken name must not start with one of these. */
const SYMPTOM_FIRST_WORDS = new Set(
  SYMPTOM_PHRASES.flatMap(([, ps]) => ps.map((p) => p.replace(/\*$/, '').split(' ')[0])),
)
const NOT_A_NAME_WORDS = [...YES_WORDS, ...NO_WORDS, ...REPEAT_WORDS, ...CANCEL_WORDS]

function toTitle(s: string): string {
  return /[a-z]/.test(s) ? s.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s
}

function ordinalValue(tok: string): number | null {
  for (const [stem, v] of ORDINAL_STEMS) {
    if (stem.length >= 4 || /\d/.test(stem)) {
      if (tok.startsWith(stem)) return v
    }
  }
  return null
}

function extractName(text: string): string | null {
  const tokens = text.split(' ')
  let i = 0
  while (i < tokens.length && (NAME_FILLERS.has(tokens[i]) || tokens[i] === ',')) i++
  const picked: string[] = []
  for (; i < tokens.length && picked.length < 4; i++) {
    const tok = tokens[i]
    if (
      tok === ',' ||
      /\d/.test(tok) ||
      tok === '~' ||
      NAME_STOP_WORDS.has(tok) ||
      WARD_WORDS.includes(tok) ||
      ordinalValue(tok) !== null
    )
      break
    picked.push(tok)
  }
  while (picked.length && NAME_SUFFIX_FILLERS.has(picked[picked.length - 1])) picked.pop()
  if (!picked.length) return null
  if (SYMPTOM_FIRST_WORDS.has(picked[0])) return null
  if (picked.some((p) => NOT_A_NAME_WORDS.includes(p))) return null
  const joined = picked.join(' ')
  if (hasAny(joined, [...HB_KEYWORDS, ...TT_KEYWORDS, ...IFA_KEYWORDS])) return null
  return toTitle(joined)
}

export function parse(input: string, opts: ParseOptions = {}): Extracted {
  const expected = opts.expected ?? null
  const norm = normalizeText(input)
  let text = wordsToDigits(norm)
  text = text.replace(/(\d+) (?:point|poin|dashmlav|दशमलव) (\d)/g, '$1.$2')
  text = text.replace(/(?:saade|saadhe|sade|साढे) (\d+)/g, (_, n: string) => String(Number(n) + 0.5))

  const out: Extracted = { confidence: {}, from: 'parser' }
  const conf = out.confidence

  // ---- name (only while the woman is not matched yet)
  if (opts.allowName || expected === 'name' || expected === 'which') {
    const name = extractName(text)
    if (name) {
      out.name = name
      conf.name = 0.7
    }
  }

  let work = text
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = work.match(re)
    if (m && m.index !== undefined) {
      work = `${work.slice(0, m.index)} ~ ${work.slice(m.index + m[0].length)}`
    }
    return m
  }

  // ---- ward
  const wardM = take(new RegExp(`(?<=^| )(?:${WARD_RE}) (?:(?:${WARD_FILL_RE}) )?(\\d{1,2})(?= |$)`))
  if (wardM) out.ward = Number(wardM[1])

  // ---- BP
  let bp: [number, number] | null = null
  let bpConf = 0.9
  const bpM =
    take(new RegExp(`(?<![\\d.])(\\d{2,3}) ?(?:/|${SEP_RE}) ?(\\d{2,3})(?![\\d.])`)) ??
    take(new RegExp(`(?<=^| )(?:${BP_KW_RE})(?: (?:is|hai|tha|hua|है|था|हुआ))? (\\d{2,3}) (\\d{2,3})(?![\\d.])`))
  if (bpM) bp = [Number(bpM[1]), Number(bpM[2])]
  if (!bp && expected === 'bp') {
    const m = take(/(?<![\d.])(\d{2,3}) (\d{2,3})(?![\d.])/)
    if (m) {
      bp = [Number(m[1]), Number(m[2])]
      bpConf = 0.8
    }
  }
  if (bp && validBp(bp[0], bp[1])) {
    out.bpSystolic = bp[0]
    out.bpDiastolic = bp[1]
    conf.bp = bpConf
  }

  // ---- weight
  const wM =
    take(new RegExp(`(?<![\\d.])(\\d{2,3}(?:\\.\\d)?) ?(?:${WEIGHT_UNIT_RE})(?= |$)`)) ??
    take(new RegExp(`(?<=^| )(?:${WEIGHT_KW_RE})(?: [^\\s\\d,~]+){0,2} (\\d{2,3}(?:\\.\\d)?)(?= |$)`))
  if (wM && validWeight(Number(wM[1]))) {
    out.weightKg = Number(wM[1])
    conf.weightKg = 0.9
  }

  // ---- month of pregnancy
  let month: number | null = null
  let monthConf = 0.9
  const mM =
    take(new RegExp(`(?<![\\d.])([1-9]) (?:${MONTH_STEM_RE})`)) ??
    take(new RegExp(`(?<=^| )${MONTH_STEM_RE} ([1-9])(?![\\d.])`))
  if (mM) month = Number(mM[1])
  if (month === null) {
    const toks = work.split(' ')
    const isMonthWord = (w: string) => hasAny(w, MONTH_WORDS)
    for (let i = 0; i < toks.length; i++) {
      const v = ordinalValue(toks[i])
      if (v === null) continue
      const near = [toks[i - 2], toks[i - 1], toks[i + 1], toks[i + 2]].some((w) => w && isMonthWord(w))
      if (near || expected === 'gestationMonth') {
        month = v
        toks[i] = '~'
        work = toks.join(' ')
        break
      }
    }
  }
  if (month === null && expected === 'gestationMonth') {
    const m = work.match(/(?<![\d.])([1-9])(?![\d.])/)
    if (m) {
      month = Number(m[1])
      monthConf = 0.8
    }
  }
  if (month !== null && validMonth(month)) {
    out.gestationMonth = month
    conf.gestationMonth = monthConf
  }

  // ---- Hb
  const hbWin = windowAround(work, HB_KEYWORDS, 2, 5)
  const numRe = /(?:^| )(\d{1,2}(?:\.\d)?)(?= |$)/
  if (hbWin) {
    const num = hbWin.after.match(numRe)
    if (num) {
      out.hb = Number(num[1])
      out.hbTested = true
      conf.hb = 0.9
    } else if (hasAny(hbWin.all, NO_WORDS)) {
      out.hbTested = false
      conf.hbTested = 0.9
    } else if (hasAny(hbWin.all, HB_DONE_WORDS)) {
      out.hbTested = true
      conf.hbTested = 0.9
    }
  } else if (expected === 'hb' || expected === 'hbValue') {
    const flat = noCommas(work)
    const num = flat.match(numRe)
    if (num) {
      out.hb = Number(num[1])
      out.hbTested = true
      conf.hb = 0.8
    } else if (expected === 'hb' && hasAny(flat, NO_WORDS)) {
      out.hbTested = false
      conf.hbTested = 0.9
    } else if (expected === 'hb' && (hasAny(flat, HB_DONE_WORDS) || hasAny(flat, YES_WORDS))) {
      out.hbTested = true
      conf.hbTested = 0.8
    }
  }
  if (out.hb != null && !validHb(out.hb)) {
    // out of range: keep "tested", drop the number so it is asked again
    out.hb = null
  }

  // ---- TT doses
  const ttWin = windowAround(work, TT_KEYWORDS, 3, 6)
  const ttText = ttWin ? ttWin.all : expected === 'ttDoses' ? noCommas(work) : null
  if (ttText) {
    for (const [value, phrases] of TT_PHRASES) {
      if (hasAny(ttText, phrases)) {
        out.ttDoses = value
        conf.ttDoses = ttWin ? 0.9 : 0.8
        break
      }
    }
    if (out.ttDoses === undefined && !ttWin && hasAny(ttText, NO_WORDS)) {
      out.ttDoses = '0'
      conf.ttDoses = 0.8
    }
  }

  // ---- IFA / iron tablets
  const ifaWin = windowAround(work, IFA_KEYWORDS, 3, 6)
  const ifaText = ifaWin ? ifaWin.all : expected === 'ifaStatus' ? noCommas(work) : null
  if (ifaText) {
    for (const [value, phrases] of IFA_PHRASES) {
      if (hasAny(ifaText, phrases)) {
        out.ifaStatus = value
        conf.ifaStatus = ifaWin ? 0.9 : 0.8
        break
      }
    }
  }

  // ---- symptoms
  const flat = noCommas(work)
  const found: Symptom[] = []
  for (const [sym, phrases] of SYMPTOM_PHRASES) {
    if (hasAny(flat, phrases)) found.push(sym)
  }
  const real = found.filter((s) => s !== 'none')
  if (real.length) {
    out.symptoms = real
    conf.symptoms = 0.7
  } else if (found.includes('none')) {
    out.symptoms = ['none']
    conf.symptoms = 0.7
  }

  // ---- free note: everything after "note"
  const noteM = text.match(new RegExp(`(?<=^| )(?:${alt(NOTE_KEYWORDS)}) (.+)$`))
  if (noteM) out.notes = noteM[1].replace(/ , /g, ', ')

  return out
}

/** True when the extraction carries any visit field (name and ward do not count). */
export function hasVisitFields(ex: Extracted): boolean {
  return (
    ex.gestationMonth != null ||
    ex.bpSystolic != null ||
    ex.hbTested != null ||
    ex.hb != null ||
    ex.ttDoses != null ||
    ex.ifaStatus != null ||
    ex.weightKg != null ||
    (ex.symptoms?.length ?? 0) > 0 ||
    !!ex.notes
  )
}
