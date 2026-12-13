/**
 * The conversation engine: a pure state machine, no React, no browser APIs.
 *
 *   step(state, event, register) -> { state, say, ui }
 *
 * Typed and spoken input go through the same path. The caller extracts fields from the
 * utterance (see extractor.ts, using extractContext(state)) and passes them in the event;
 * if it does not, the rule-based parser is used.
 *
 * `register` is the worker's own list of women, built from her saved visits. It starts empty:
 * a woman not in it is simply recorded as new, with only the details the worker gives.
 */
import {
  CANCEL_WORDS,
  NO_WORDS,
  NOTHING_MORE_WORDS,
  REPEAT_WORDS,
  SKIP_WORDS,
  YES_WORDS,
} from '../data/glossary'
import { ifaText, reasonText, symptomText, t, ttText } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { PromptKey } from '../data/prompts'
import { FIELD_LABEL } from '../data/fieldLabels'
import { bmiOf } from '../domain/bmi'
import { compareVisits } from '../domain/compare'
import type { ComparableVisit, Finding } from '../domain/compare'
import { evaluateDanger } from '../domain/dangerRules'
import { emergencyLevel } from '../domain/emergency'
import { matchWomen } from '../domain/matchBeneficiary'
import { carryOver, womanIdFor } from '../domain/register'
import { emptyVisit, mergeExtracted, missingRequired } from '../domain/schema'
import type {
  Asking,
  EngineEvent,
  EngineState,
  ExtractContext,
  Extracted,
  Lang,
  StepResult,
  UiPatch,
  Visit,
  Woman,
} from '../domain/types'
import { replyLanguage } from './language'
import { hasVisitFields, parse } from './parser'
import { N, hasAny, noCommas, normalizeText } from './text'

/** "I am covering for her" / "a different woman" */
const COVER_WORDS = N(['cover', 'covering', 'badli', 'unki jagah', 'uski jagah', 'उनकी जगह', 'उसकी जगह', 'बदली', 'त्यांच्या जागी', 'तिच्या जागी', 'बदली काम'])
const DIFFERENT_WORDS = N(['different', 'another woman', 'other woman', 'new woman', 'dusri', 'doosri', 'alag', 'nayi', 'दूसरी', 'अलग', 'नई महिला', 'दुसरी', 'वेगळी', 'नवीन महिला'])

// ---------------------------------------------------------------- state helpers

export function initialState(lang: Lang = 'en', langAuto = true): EngineState {
  return {
    phase: 'IDLE',
    lang,
    langAuto,
    visit: emptyVisit(),
    asking: null,
    resumeAsking: null,
    candidates: [],
    warned: [],
    lastSay: '',
    recheck: [],
    extraAsked: false,
    otherAsha: null,
    prevVisit: null,
    mismatchAsked: false,
  }
}

/** Context the extractor needs: which field was just asked about, and whether a name may be present. */
export function extractContext(s: EngineState): ExtractContext {
  const idle = s.phase === 'IDLE' || s.phase === 'SAVED'
  return {
    expected: idle ? 'name' : s.asking,
    allowName: idle || s.visit.beneficiaryId === null,
    lang: s.lang,
    langAuto: s.langAuto,
  }
}

/** The name to show for the woman on this visit: exactly as the worker said it. */
export const womanName = (v: Visit): string => v.spokenName ?? ''

// ---------------------------------------------------------------- text helpers

const flatten = (text: string) => noCommas(normalizeText(text))
const wordCount = (flat: string) => (flat ? flat.split(' ').length : 0)

/** Yes, no, or neither: from what the extractor understood, or the plain word lists. */
function yesNo(ex: Extracted, flat: string): 'yes' | 'no' | null {
  if (ex.answer === 'yes' || ex.answer === 'no') return ex.answer
  const no = hasAny(flat, NO_WORDS)
  const yes = hasAny(flat, YES_WORDS)
  if (no) return 'no'
  return yes ? 'yes' : null
}

const ORDINALS: string[][] = [
  ['1', 'pehla', 'pehli', 'pahla', 'pahli', 'first', '1st', 'पहला', 'पहली', 'पहिला', 'पहिली'],
  ['2', 'doosra', 'doosri', 'dusra', 'dusri', 'second', '2nd', 'दूसरा', 'दूसरी', 'दुसरा', 'दुसरी'],
  ['3', 'teesra', 'teesri', 'tisra', 'third', '3rd', 'तीसरा', 'तीसरी', 'तिसरा', 'तिसरी'],
  ['4', 'chautha', 'chauthi', 'fourth', '4th', 'चौथा', 'चौथी'],
].map((row) => row.map(normalizeText))

// ---------------------------------------------------------------- output helpers

function respond(s: EngineState, parts: string[], opts: { remember?: boolean; ui?: UiPatch } = {}): StepResult {
  const say = parts.filter(Boolean).join(' ')
  if (opts.remember !== false && say) s.lastSay = say
  return { state: s, say, ui: opts.ui ?? {} }
}

/** What an answer added to the record, in the words of the read-back (only the main checks). */
function notedText(lang: Lang, before: Visit, v: Visit): string {
  const parts: string[] = []
  const changed = <K extends keyof Visit>(k: K) => JSON.stringify(before[k]) !== JSON.stringify(v[k])
  if (changed('gestationMonth') && v.gestationMonth != null) parts.push(t(lang, 'sumMonth', { n: v.gestationMonth }))
  if ((changed('bpSystolic') || changed('bpDiastolic')) && v.bpSystolic != null && v.bpDiastolic != null) parts.push(t(lang, 'sumBp', { s: v.bpSystolic, d: v.bpDiastolic }))
  if ((changed('hb') || changed('hbTested')) && v.hbTested === false) parts.push(t(lang, 'sumHbNo'))
  else if (changed('hb') && v.hb != null) parts.push(t(lang, 'sumHbDone', { n: v.hb }))
  if (changed('ttDoses') && v.ttDoses) parts.push(t(lang, 'sumTt', { v: ttText(lang, v.ttDoses) }))
  if (changed('ifaStatus') && v.ifaStatus) parts.push(t(lang, 'sumIfa', { v: ifaText(lang, v.ifaStatus) }))
  if (changed('weightKg') && v.weightKg != null) parts.push(t(lang, 'sumWeight', { n: v.weightKg }))
  if (changed('heightCm') && v.heightCm != null) parts.push(t(lang, 'sumHeight', { n: v.heightCm }))
  const newSymptoms = v.symptoms.filter((x) => x !== 'none' && !before.symptoms.includes(x))
  if (newSymptoms.length) parts.push(t(lang, 'sumSymptoms', { list: newSymptoms.map((x) => symptomText(lang, x)).join(', ') }))
  return parts.length ? t(lang, 'notedList', { list: parts.join(', ') }) : t(lang, 'noted')
}

/**
 * Optional fields worth asking about, given what is already in the form and the month of
 * pregnancy (baby's movement from month 5, the delivery plan from month 7). At most four.
 */
function usefulEmpty(v: Visit): PromptKey[] {
  const month = v.gestationMonth ?? 0
  const out: PromptKey[] = []
  // most important first
  if (v.symptoms.length === 0) out.push('ui.label.symptoms')
  if (v.weightKg == null) out.push('ui.label.weight')
  if (month >= 5 && v.fetalMovement == null) out.push('ui.label.fetal')
  if (month >= 7 && v.placeOfDelivery == null) out.push('ui.label.delivery')
  if (v.heightCm == null && v.weightKg != null) out.push('ui.label.height')
  if (v.urineTest == null) out.push('ui.label.urine')
  if (v.nextVisitDate == null) out.push('ui.label.nextVisit')
  return out.slice(0, 4)
}


/** What in this visit does not fit her last one (not yet confirmed by the worker). */
function lastVisitFindings(s: EngineState): Finding[] {
  if (!s.prevVisit) return []
  const now = s.visit as unknown as ComparableVisit
  return compareVisits(s.prevVisit, { ...now, ashaId: null }).filter((f) => f.field !== 'asha' && !s.visit.mismatchConfirmed.includes(f.field))
}

function mismatchText(s: EngineState, fs: Finding[]): string {
  const items = fs
    .slice(0, 3)
    .map((f) => t(s.lang, 'mismatchItem', { label: FIELD_LABEL[f.field] ? t(s.lang, FIELD_LABEL[f.field]) : f.label, before: f.before, latest: f.latest }))
    .join('; ')
  const date = typeof s.prevVisit?.visitDate === 'string' ? s.prevVisit.visitDate : '?'
  return t(s.lang, 'ask.mismatch', { date, items })
}

/** Fields named in the findings, cleared so they are asked again. */
function clearFields(s: EngineState, fs: Finding[]) {
  const v = s.visit as unknown as Record<string, unknown>
  for (const f of fs) {
    if (f.field === 'bp') {
      v.bpSystolic = null
      v.bpDiastolic = null
      delete s.visit.source.bp
    } else if (f.field === 'hb') {
      v.hb = null
      v.hbTested = null
      delete s.visit.source.hb
    } else {
      v[f.field] = null
      delete s.visit.source[f.field as keyof typeof s.visit.source]
    }
  }
}

function summarize(s: EngineState): string {
  const { visit: v, lang } = s
  const parts: string[] = []
  const name = womanName(v)
  parts.push(v.spokenWard != null ? t(lang, 'sumWoman', { name, ward: v.spokenWard }) : name)
  if (v.gestationMonth != null) parts.push(t(lang, 'sumMonth', { n: v.gestationMonth }))
  if (v.bpSystolic != null && v.bpDiastolic != null) parts.push(t(lang, 'sumBp', { s: v.bpSystolic, d: v.bpDiastolic }))
  if (v.hbTested === false) parts.push(t(lang, 'sumHbNo'))
  else if (v.hbTested && v.hb != null) parts.push(t(lang, 'sumHbDone', { n: v.hb }))
  if (v.ttDoses) parts.push(t(lang, 'sumTt', { v: ttText(lang, v.ttDoses) }))
  if (v.ifaStatus) parts.push(t(lang, 'sumIfa', { v: ifaText(lang, v.ifaStatus) }))
  if (v.weightKg != null) parts.push(t(lang, 'sumWeight', { n: v.weightKg }))
  if (v.heightCm != null) parts.push(t(lang, 'sumHeight', { n: v.heightCm }))
  const bmi = bmiOf(v.weightKg, v.heightCm)
  if (bmi) parts.push(t(lang, 'sumBmi', { n: bmi.value, band: t(lang, `bmi.${bmi.band}`) }))
  const symptoms = v.symptoms.filter((x) => x !== 'none')
  if (symptoms.length) parts.push(t(lang, 'sumSymptoms', { list: symptoms.map((x) => symptomText(lang, x)).join(', ') }))
  if (v.referral.needed) parts.push(t(lang, 'sumReferral', { list: v.referral.reasons.map((r) => reasonText(lang, r)).join(', ') }))
  return parts.join('. ')
}

// ---------------------------------------------------------------- the woman

function setWoman(s: EngineState, w: Woman) {
  s.visit = carryOver(s.visit, w)
  s.visit.beneficiaryId = w.id
  s.visit.spokenName = w.name
  s.visit.spokenWard = w.ward ?? s.visit.spokenWard
  s.visit.ancVisitNo = w.visitCount + 1
  s.visit.source.beneficiaryId = { source: 'record', confidence: 1 }
  s.candidates = []
  s.prevVisit = w.lastVisit ?? null
  s.mismatchAsked = false
  // she belongs to another ASHA: ask before going on
  s.otherAsha = w.mine === false ? w : null
}

/** "Different woman": undo what was carried over from the other woman and register a new one. */
function registerDifferentWoman(s: EngineState) {
  for (const [k, src] of Object.entries(s.visit.source)) {
    if (src?.source !== 'record' || k === 'beneficiaryId') continue
    ;(s.visit as unknown as Record<string, unknown>)[k] = null
    delete s.visit.source[k as keyof typeof s.visit.source]
  }
  const name = s.visit.spokenName ?? ''
  s.visit.beneficiaryId = `${womanIdFor(name, s.visit.spokenWard)}:${Date.now().toString(36).slice(-4)}`
  s.visit.ancVisitNo = 1
  s.visit.coverForAsha = null
  s.otherAsha = null
  s.prevVisit = null
}

/** A name nobody in her register matches: a new woman, with only what the worker has said. */
function startNewWoman(s: EngineState, channel: 'typed' | 'speech') {
  const name = s.visit.spokenName ?? ''
  s.visit.beneficiaryId = womanIdFor(name, s.visit.spokenWard)
  s.visit.ancVisitNo = 1
  s.visit.source.beneficiaryId = { source: channel, confidence: 0.8 }
  s.candidates = []
}

function pickFromCandidates(s: EngineState, ex: Extracted, flat: string): Woman | null {
  if (ex.ward != null) {
    const byWard = s.candidates.filter((c) => c.ward === ex.ward)
    if (byWard.length === 1) return byWard[0]
  }
  if (ex.name) {
    const r = matchWomen(ex.name, ex.ward, s.candidates)
    if (r.status === 'one') return r.candidates[0]
  }
  for (let i = 0; i < ORDINALS.length && i < s.candidates.length; i++) {
    if (hasAny(flat, ORDINALS[i])) return s.candidates[i]
  }
  return null
}

// ---------------------------------------------------------------- merging and matching

/** Merge extracted fields into the visit and run name matching. Returns whether anything was understood. */
function absorb(s: EngineState, ex: Extracted, ev: Extract<EngineEvent, { type: 'UTTERANCE' }>, register: Woman[]): boolean {
  const flat = flatten(ev.text)
  const merged = mergeExtracted(s.visit, ex, { channel: ev.channel, speechConfidence: ev.speechConfidence })
  s.visit = merged.visit
  for (const f of merged.recheck) if (!s.recheck.includes(f)) s.recheck.push(f)
  if (merged.changed.includes('bp') && !merged.recheck.includes('bp')) s.recheck = s.recheck.filter((f) => f !== 'bp')
  if (merged.changed.includes('hb') && !merged.recheck.includes('hb')) s.recheck = s.recheck.filter((f) => f !== 'hb')

  if (!s.visit.beneficiaryId) {
    if (ex.name) s.visit.spokenName = ex.name
    if (ex.ward != null) s.visit.spokenWard = ex.ward

    if (s.candidates.length) {
      const pick = pickFromCandidates(s, ex, flat)
      if (pick) setWoman(s, pick)
    } else if (s.visit.spokenName && (ex.name || ex.ward != null)) {
      const r = matchWomen(s.visit.spokenName, s.visit.spokenWard, register)
      if (r.status === 'one') setWoman(s, r.candidates[0])
      else if (r.status === 'many') s.candidates = r.candidates
      else startNewWoman(s, ev.channel)
    }
  } else if (ex.ward != null && s.visit.spokenWard == null) {
    s.visit.spokenWard = ex.ward
    if (s.visit.beneficiaryId.endsWith(':')) s.visit.beneficiaryId = womanIdFor(s.visit.spokenName ?? '', ex.ward)
  }
  return hasVisitFields(ex) || !!ex.name || ex.ward != null
}

// ---------------------------------------------------------------- asking and read-back

function askText(s: EngineState, field: 'gestationMonth' | 'bp' | 'hb' | 'hbValue' | 'ttDoses' | 'ifaStatus'): string {
  const key = {
    gestationMonth: 'ask.gestationMonth',
    bp: 'ask.bp',
    hb: 'ask.hb',
    hbValue: 'ask.hbValue',
    ttDoses: 'ask.tt',
    ifaStatus: 'ask.ifa',
  } as const
  return t(s.lang, key[field])
}

function whichText(s: EngineState): string {
  const list = s.candidates
    .map((c) => {
      const extra = [c.ward != null ? `${t(s.lang, 'ui.ward')} ${c.ward}` : '', c.husbandName ? `${t(s.lang, 'ui.husband')} ${c.husbandName}` : '']
        .filter(Boolean)
        .join(', ')
      return extra ? `${c.name} (${extra})` : c.name
    })
    .join(` ${t(s.lang, 'or')} `)
  return t(s.lang, 'ask.whichWoman', { list })
}

/** After any change: warn about danger signs once, then decide what to say or ask next. */
function advance(s: EngineState, say: string[]): StepResult {
  const { lang } = s
  const danger = evaluateDanger(s.visit)
  s.visit.referral = danger.referral
  s.visit.riskFactors = danger.riskFactors
  s.visit.highRisk = danger.highRisk
  const stillActive = s.warned.filter((c) => danger.referral.reasons.includes(c))
  const fresh = danger.referral.reasons.filter((c) => !stillActive.includes(c))
  // a new danger sign is said first, whatever else she was answering
  if (fresh.length) say.unshift(t(lang, emergencyLevel(fresh) === 'now' ? 'dangerNow' : 'danger', { reason: fresh.map((c) => reasonText(lang, c)).join(', ') }))
  s.warned = [...stillActive, ...fresh]
  const triage = s.triage && !fresh.length
  if (!triage) delete s.triage

  s.phase = 'ASKING'
  if (s.candidates.length) {
    s.asking = 'which'
    say.push(whichText(s))
  } else if (!s.visit.beneficiaryId) {
    s.asking = 'name'
    say.push(t(lang, 'ask.name'))
  } else if (s.otherAsha) {
    const w = s.otherAsha
    s.asking = 'otherAsha'
    say.push(t(lang, 'ask.otherAsha', { name: w.name, ward: w.ward ?? '?', asha: w.ashaName ?? w.ashaId ?? '?' }))
  } else if (s.recheck.length) {
    const f = s.recheck[0]
    s.asking = 'recheck'
    const value = f === 'bp' ? `${s.visit.bpSystolic} ${t(lang, 'over')} ${s.visit.bpDiastolic}` : String(s.visit.hb)
    say.push(t(lang, 'recheckNumber', { field: f === 'bp' ? 'BP' : 'Hb', value }))
  } else {
    const missing = missingRequired(s.visit)
    const mismatch = missing.length || s.mismatchAsked ? [] : lastVisitFindings(s)
    if (missing.length) {
      s.asking = missing[0]
      say.push(askText(s, missing[0]))
    } else if (mismatch.length) {
      s.asking = 'mismatch'
      say.push(mismatchText(s, mismatch))
    } else if (!s.extraAsked) {
      s.asking = 'extra'
      const empty = usefulEmpty(s.visit).map((k) => t(lang, k))
      say.push(empty.length ? t(lang, 'ask.extraList', { list: empty.join(', ') }) : t(lang, 'ask.extra'))
    } else {
      s.phase = 'CONFIRMING'
      s.asking = 'confirm'
      say.push(t(lang, 'readback', { summary: summarize(s) }))
    }
  }
  // a vague worry: one question about what is happening, then the question she was on
  if (triage) say.splice(Math.max(0, say.length - 1), 0, tx(lang, 'tri.ask'))
  return respond(s, say)
}

function saveVisit(s: EngineState): StepResult {
  const danger = evaluateDanger(s.visit)
  const visit: Visit = { ...s.visit, referral: danger.referral, riskFactors: danger.riskFactors, highRisk: danger.highRisk }
  s.visit = visit
  s.phase = 'SAVED'
  s.asking = null
  return respond(s, [t(s.lang, 'saved')], { ui: { savedVisit: structuredClone(visit) } })
}

// ---------------------------------------------------------------- the machine

export function step(prev: EngineState, event: EngineEvent, register: Woman[] = []): StepResult {
  const s: EngineState = structuredClone(prev)

  switch (event.type) {
    case 'SET_LANG': {
      s.lang = event.lang
      if (event.auto !== undefined) s.langAuto = event.auto
      return { state: s, say: '', ui: {} }
    }

    case 'NEW_VISIT': {
      const fresh = initialState(s.lang, s.langAuto)
      fresh.phase = 'ASKING'
      fresh.asking = 'name'
      return respond(fresh, [t(fresh.lang, 'greet')])
    }

    case 'CHANGE_WOMAN': {
      s.visit.beneficiaryId = null
      s.visit.spokenName = null
      s.visit.spokenWard = null
      s.visit.ancVisitNo = null
      delete s.visit.source.beneficiaryId
      s.candidates = []
      s.otherAsha = null
      s.prevVisit = null
      s.mismatchAsked = false
      s.visit.coverForAsha = null
      s.phase = 'ASKING'
      s.asking = 'name'
      return respond(s, [t(s.lang, 'ask.name')])
    }

    case 'SAVE': {
      // the Save button: allowed once the woman and every required field are in
      if (s.phase === 'SAVED') return { state: s, say: '', ui: {} }
      if (!s.visit.beneficiaryId || missingRequired(s.visit).length > 0 || s.candidates.length > 0 || s.recheck.length > 0 || s.otherAsha || lastVisitFindings(s).length > 0 && !s.mismatchAsked) {
        return advance(s, [])
      }
      return saveVisit(s)
    }

    case 'UTTERANCE':
      break
  }

  // ---- utterance
  const ev = event
  const ctx = extractContext(prev)
  const flat = flatten(ev.text)
  const idle = s.phase === 'IDLE' || s.phase === 'SAVED'

  // Too short to be speech: ask again without touching the visit.
  // (combining marks count: "हां" is a consonant plus marks; a lone digit is a valid answer)
  const chars = flat.replace(/[^\p{L}\p{M}\p{N}]/gu, '')
  if (chars.length < 2 && !/\d/.test(chars)) {
    return respond(s, [t(s.lang, 'notHeard')], { remember: false })
  }

  const ex: Extracted = ev.extracted ?? parse(ev.text, { expected: ctx.expected, allowName: ctx.allowName })

  // Answer in the language she speaks (unless she has chosen one by hand).
  if (s.langAuto) {
    s.lang = replyLanguage(s.lang, ev.text, { detected: ev.detectedLang, llm: ex.language })
  }
  const lang = s.lang

  // "tabiyat kharab": a worry with no sign named. Ask what is happening (chips follow), then the question she was on.
  // The flag lasts until she says the next thing. It is not an emergency by itself.
  delete s.triage
  if (ex.concern && !(ex.symptoms ?? []).some((x) => x !== 'none')) {
    s.triage = true
    if (!hasVisitFields(ex) && !ex.name && ex.ward == null && !idle) {
      return respond(s, [tx(lang, 'tri.ask'), s.lastSay], { remember: false })
    }
  }

  // Global commands (short utterances only, so a long sentence is never mistaken for one)
  if (wordCount(flat) <= 5 && !hasVisitFields(ex)) {
    if ((ex.intent === 'repeat' || hasAny(flat, REPEAT_WORDS)) && s.asking !== 'discard') {
      return respond(s, [s.lastSay || t(lang, 'nothingToRepeat')], { remember: false })
    }
    if ((ex.intent === 'cancel' || hasAny(flat, CANCEL_WORDS)) && !idle && s.asking !== 'discard') {
      s.resumeAsking = s.asking
      s.asking = 'discard'
      return respond(s, [t(lang, 'askDiscard')], { remember: false })
    }
    if (
      (ex.intent === 'skip' || hasAny(flat, SKIP_WORDS)) &&
      !idle &&
      s.asking &&
      !['confirm', 'change', 'discard', 'recheck', 'which', 'extra'].includes(s.asking)
    ) {
      return respond(s, [t(lang, 'requiredField'), s.lastSay], { remember: false })
    }
  }

  // Discard confirmation
  if (s.asking === 'discard') {
    const a = yesNo(ex, flat)
    if (a === 'yes') {
      const fresh = initialState(s.lang, s.langAuto)
      return respond(fresh, [t(lang, 'discarded')])
    }
    if (a === 'no') {
      s.asking = s.resumeAsking
      s.resumeAsking = null
      return respond(s, [s.lastSay], { remember: false })
    }
    return respond(s, [t(lang, 'askDiscard')], { remember: false })
  }

  // A visit starts the moment she speaks after IDLE or SAVED
  if (idle) {
    const fresh = initialState(s.lang, s.langAuto)
    Object.assign(s, fresh)
    s.phase = 'ASKING'
    s.asking = 'name'
  }

  const answer = yesNo(ex, flat)

  switch (s.asking as Asking) {
    case 'confirm': {
      if (hasVisitFields(ex)) {
        absorb(s, ex, ev, register)
        return advance(s, [])
      }
      // saying "yes" never saves: only the Save button does
      if (answer === 'yes') return respond(s, [t(lang, 'pressSave')])
      if (answer === 'no') {
        s.asking = 'change'
        return respond(s, [t(lang, 'askChange')])
      }
      return respond(s, [t(lang, 'confirmAgain')], { remember: false })
    }

    case 'extra': {
      if (hasVisitFields(ex)) absorb(s, ex, ev, register)
      const nothingMore =
        !hasVisitFields(ex) && (answer === 'no' || ex.intent === 'skip' || hasAny(flat, NOTHING_MORE_WORDS) || hasAny(flat, SKIP_WORDS))
      if (hasVisitFields(ex) || nothingMore || answer === 'yes') {
        s.extraAsked = true
        return advance(s, [])
      }
      return respond(s, [t(lang, 'notUnderstood'), t(lang, 'ask.extra')], { remember: false })
    }

    case 'change': {
      if (hasVisitFields(ex)) {
        absorb(s, ex, ev, register)
        return advance(s, [])
      }
      if (answer === 'yes') return advance(s, [])
      return respond(s, [t(lang, 'askChange')])
    }

    case 'otherAsha': {
      const w = s.otherAsha
      if (!w) return advance(s, [])
      if (hasAny(flat, DIFFERENT_WORDS) || answer === 'no') {
        registerDifferentWoman(s)
        if (hasVisitFields(ex)) absorb(s, ex, ev, register)
        return advance(s, [t(lang, 'newWomanRegistered')])
      }
      if (answer === 'yes' || hasAny(flat, COVER_WORDS)) {
        s.visit.coverForAsha = w.ashaId ?? null
        s.otherAsha = null
        if (hasVisitFields(ex)) absorb(s, ex, ev, register)
        return advance(s, [])
      }
      // something else: keep it, and ask again
      if (hasVisitFields(ex)) absorb(s, ex, ev, register)
      return advance(s, [])
    }

    case 'mismatch': {
      const findings = lastVisitFindings(s)
      if (hasVisitFields(ex)) {
        // she said the right value: take it and check again
        absorb(s, ex, ev, register)
        return advance(s, [])
      }
      if (answer === 'yes') {
        s.visit.mismatchConfirmed = [...s.visit.mismatchConfirmed, ...findings.map((f) => f.field)]
        s.mismatchAsked = true
        return advance(s, [])
      }
      if (answer === 'no') {
        clearFields(s, findings)
        return advance(s, [])
      }
      return advance(s, [])
    }

    case 'recheck': {
      if (answer === 'no') {
        const f = s.recheck.shift()
        if (f === 'bp') {
          s.visit.bpSystolic = null
          s.visit.bpDiastolic = null
          delete s.visit.source.bp
        } else if (f === 'hb') {
          s.visit.hb = null
          s.visit.hbTested = null
          delete s.visit.source.hb
        }
      } else if (answer === 'yes' && !hasVisitFields(ex)) {
        s.recheck.shift()
      }
      absorb(s, ex, ev, register)
      return advance(s, [])
    }

    default:
      break
  }

  // Default path: merge whatever she said, then decide what to ask next.
  const asked = s.asking
  const before = structuredClone(s.visit)
  const understood = absorb(s, ex, ev, register)
  const say: string[] = []
  if (!understood) say.push(t(lang, 'notUnderstood'))
  // She answered something else: keep it, say so, and the same question is asked again below.
  else if (asked && (missingRequired(s.visit) as string[]).includes(asked) && hasVisitFields(ex)) say.push(notedText(lang, before, s.visit))
  return advance(s, say)
}
