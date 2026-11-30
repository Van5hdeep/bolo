/**
 * The conversation engine: a pure state machine, no React, no browser APIs.
 *
 *   step(state, event) -> { state, say, ui }
 *
 * Typed and spoken input go through the same path. The caller extracts fields from the
 * utterance (see extractor.ts, using extractContext(state)) and passes them in the event;
 * if it does not, the rule-based parser is used.
 */
import {
  CANCEL_WORDS,
  NEW_WOMAN_WORDS,
  NO_WORDS,
  REPEAT_WORDS,
  SKIP_WORDS,
  YES_WORDS,
} from '../data/glossary'
import { ifaText, reasonText, symptomText, t, ttText } from '../data/prompts'
import { evaluateDanger } from '../domain/dangerRules'
import { BENEFICIARIES, matchBeneficiary } from '../domain/matchBeneficiary'
import { emptyVisit, mergeExtracted, missingRequired } from '../domain/schema'
import type {
  Beneficiary,
  EngineEvent,
  EngineState,
  ExtractContext,
  Extracted,
  Lang,
  StepResult,
  UiPatch,
  Visit,
} from '../domain/types'
import { hasVisitFields, parse } from './parser'
import { hasAny, noCommas, normalizeText } from './text'

// ---------------------------------------------------------------- state helpers

export function initialState(lang: Lang = 'hi'): EngineState {
  return {
    phase: 'IDLE',
    lang,
    visit: emptyVisit(),
    asking: null,
    resumeAsking: null,
    candidates: [],
    nameTries: 0,
    warned: [],
    lastSay: '',
    recheck: [],
  }
}

/** Context the extractor needs: which field was just asked about, and whether a name may be present. */
export function extractContext(s: EngineState): ExtractContext {
  const idle = s.phase === 'IDLE' || s.phase === 'SAVED'
  return {
    expected: idle ? 'name' : s.asking,
    allowName: idle || s.visit.beneficiaryId === null,
    lang: s.lang,
  }
}

export function beneficiaryOf(v: Visit, list: Beneficiary[] = BENEFICIARIES): Beneficiary | null {
  return v.beneficiaryId ? (list.find((b) => b.id === v.beneficiaryId) ?? null) : null
}

export function womanName(v: Visit, lang: Lang, list: Beneficiary[] = BENEFICIARIES): string {
  const b = beneficiaryOf(v, list)
  if (b) return lang === 'hi' ? b.nameHi : b.name
  return v.spokenName ?? ''
}

// ---------------------------------------------------------------- text helpers

const flatten = (text: string) => noCommas(normalizeText(text))
const wordCount = (flat: string) => (flat ? flat.split(' ').length : 0)
const isYes = (flat: string) => hasAny(flat, YES_WORDS)
const isNo = (flat: string) => hasAny(flat, NO_WORDS)

const ORDINALS: string[][] = [
  ['1', 'pehla', 'pehli', 'pahla', 'pahli', 'first', '1st', 'पहला', 'पहली'],
  ['2', 'doosra', 'doosri', 'dusra', 'dusri', 'second', '2nd', 'दूसरा', 'दूसरी'],
  ['3', 'teesra', 'teesri', 'tisra', 'third', '3rd', 'तीसरा', 'तीसरी'],
].map((row) => row.map(normalizeText))

// ---------------------------------------------------------------- output helpers

function respond(s: EngineState, parts: string[], opts: { remember?: boolean; ui?: UiPatch } = {}): StepResult {
  const say = parts.filter(Boolean).join(' ')
  if (opts.remember !== false && say) s.lastSay = say
  return { state: s, say, ui: opts.ui ?? {} }
}

function summarize(s: EngineState, list: Beneficiary[]): string {
  const { visit: v, lang } = s
  const b = beneficiaryOf(v, list)
  const ward = b?.ward ?? v.spokenWard
  const parts: string[] = []
  const name = womanName(v, lang, list)
  parts.push(ward != null ? t(lang, 'sumWoman', { name, ward }) : name)
  if (v.gestationMonth != null) parts.push(t(lang, 'sumMonth', { n: v.gestationMonth }))
  if (v.bpSystolic != null && v.bpDiastolic != null) {
    parts.push(t(lang, 'sumBp', { s: v.bpSystolic, d: v.bpDiastolic }))
  }
  if (v.hbTested === false) parts.push(t(lang, 'sumHbNo'))
  else if (v.hbTested && v.hb != null) parts.push(t(lang, 'sumHbDone', { n: v.hb }))
  if (v.ttDoses) parts.push(t(lang, 'sumTt', { v: ttText(lang, v.ttDoses) }))
  if (v.ifaStatus) parts.push(t(lang, 'sumIfa', { v: ifaText(lang, v.ifaStatus) }))
  if (v.weightKg != null) parts.push(t(lang, 'sumWeight', { n: v.weightKg }))
  const symptoms = v.symptoms.filter((x) => x !== 'none')
  if (symptoms.length) {
    parts.push(t(lang, 'sumSymptoms', { list: symptoms.map((x) => symptomText(lang, x)).join(', ') }))
  }
  if (v.referral.needed) {
    parts.push(t(lang, 'sumReferral', { list: v.referral.reasons.map((r) => reasonText(lang, r)).join(', ') }))
  }
  return parts.join('. ')
}

const slug = (name: string) =>
  normalizeText(name).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'unknown'

function setBeneficiary(s: EngineState, b: Beneficiary) {
  s.visit.beneficiaryId = b.id
  s.visit.spokenName = b.name
  s.visit.spokenWard = b.ward
  s.visit.source.beneficiaryId = { source: 'parser', confidence: 1 }
  s.candidates = []
  s.nameTries = 0
}

// ---------------------------------------------------------------- merging and matching

function pickFromCandidates(s: EngineState, ex: Extracted, flat: string, list: Beneficiary[]): Beneficiary | null {
  if (ex.ward != null) {
    const byWard = s.candidates.filter((c) => c.ward === ex.ward)
    if (byWard.length === 1) return byWard[0]
  }
  if (ex.name) {
    const r = matchBeneficiary(ex.name, ex.ward, s.candidates.length ? s.candidates : list)
    if (r.status === 'one') return r.candidates[0]
  }
  for (let i = 0; i < ORDINALS.length && i < s.candidates.length; i++) {
    if (hasAny(flat, ORDINALS[i])) return s.candidates[i]
  }
  return null
}

/** Merge extracted fields into the visit and run name matching. Returns whether anything was understood. */
function absorb(s: EngineState, ex: Extracted, ev: Extract<EngineEvent, { type: 'UTTERANCE' }>, list: Beneficiary[]): boolean {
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
      const pick = pickFromCandidates(s, ex, flat, list)
      if (pick) setBeneficiary(s, pick)
    } else if (s.visit.spokenName && (ex.name || ex.ward != null)) {
      const r = matchBeneficiary(s.visit.spokenName, s.visit.spokenWard, list)
      if (r.status === 'one') setBeneficiary(s, r.candidates[0])
      else if (r.status === 'many') s.candidates = r.candidates
      else if (ex.name) s.nameTries += 1
    }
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
      const nm = s.lang === 'hi' ? c.nameHi : c.name
      const husband = s.lang === 'hi' ? c.husbandHi : c.husband
      return s.lang === 'hi' ? `${nm} (वार्ड ${c.ward}, पति ${husband})` : `${nm} (ward ${c.ward}, husband ${husband})`
    })
    .join(` ${t(s.lang, 'or')} `)
  return t(s.lang, 'ask.whichWoman', { list })
}

/** After any change: warn about danger signs once, then decide what to say or ask next. */
function advance(s: EngineState, say: string[], list: Beneficiary[]): StepResult {
  const { lang } = s
  const danger = evaluateDanger(s.visit)
  s.visit.referral = danger.referral
  const stillActive = s.warned.filter((c) => danger.referral.reasons.includes(c))
  const fresh = danger.referral.reasons.filter((c) => !stillActive.includes(c))
  if (fresh.length) {
    say.push(t(lang, 'danger', { reason: fresh.map((c) => reasonText(lang, c)).join(', ') }))
  }
  s.warned = [...stillActive, ...fresh]

  s.phase = 'ASKING'
  if (s.candidates.length) {
    s.asking = 'which'
    say.push(whichText(s))
  } else if (!s.visit.beneficiaryId) {
    if (s.nameTries >= 2 && s.visit.spokenName) {
      s.asking = 'newWoman'
      say.push(t(lang, 'ask.newWoman', { name: s.visit.spokenName }))
    } else {
      s.asking = 'name'
      say.push(t(lang, s.nameTries > 0 ? 'nameRetry' : 'ask.name'))
    }
  } else if (s.recheck.length) {
    const f = s.recheck[0]
    s.asking = 'recheck'
    const value = f === 'bp' ? `${s.visit.bpSystolic} ${lang === 'hi' ? 'बटा' : 'over'} ${s.visit.bpDiastolic}` : String(s.visit.hb)
    say.push(t(lang, 'recheckNumber', { field: f === 'bp' ? 'BP' : 'Hb', value }))
  } else {
    const missing = missingRequired(s.visit)
    if (missing.length) {
      s.asking = missing[0]
      say.push(askText(s, missing[0]))
    } else {
      s.phase = 'CONFIRMING'
      s.asking = 'confirm'
      say.push(t(lang, 'readback', { summary: summarize(s, list) }))
    }
  }
  return respond(s, say)
}

// ---------------------------------------------------------------- the machine

export function step(prev: EngineState, event: EngineEvent, list: Beneficiary[] = BENEFICIARIES): StepResult {
  const s: EngineState = structuredClone(prev)
  const lang = () => s.lang

  switch (event.type) {
    case 'SET_LANG': {
      s.lang = event.lang
      return { state: s, say: '', ui: {} }
    }

    case 'NEW_VISIT': {
      const fresh = initialState(s.lang)
      fresh.phase = 'ASKING'
      fresh.asking = 'name'
      return respond(fresh, [t(fresh.lang, 'greet')])
    }

    case 'CHANGE_WOMAN': {
      s.visit.beneficiaryId = null
      s.visit.spokenName = null
      s.visit.spokenWard = null
      delete s.visit.source.beneficiaryId
      s.candidates = []
      s.nameTries = 0
      s.phase = 'ASKING'
      s.asking = 'name'
      return respond(s, [t(lang(), 'ask.name')])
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
    return respond(s, [t(lang(), 'notHeard')], { remember: false })
  }

  // Global commands (short utterances only, so a long sentence is never mistaken for one)
  if (wordCount(flat) <= 5) {
    if (hasAny(flat, REPEAT_WORDS) && s.asking !== 'discard') {
      return respond(s, [s.lastSay || t(lang(), 'nothingToRepeat')], { remember: false })
    }
    if (hasAny(flat, CANCEL_WORDS) && !idle && s.asking !== 'discard') {
      s.resumeAsking = s.asking
      s.asking = 'discard'
      return respond(s, [t(lang(), 'askDiscard')], { remember: false })
    }
    if (
      hasAny(flat, SKIP_WORDS) &&
      !idle &&
      s.asking &&
      !['confirm', 'change', 'discard', 'recheck', 'which', 'newWoman'].includes(s.asking)
    ) {
      return respond(s, [t(lang(), 'requiredField'), s.lastSay], { remember: false })
    }
  }

  // Discard confirmation
  if (s.asking === 'discard') {
    if (isYes(flat) && !isNo(flat)) {
      const fresh = initialState(s.lang)
      return respond(fresh, [t(s.lang, 'discarded')])
    }
    if (isNo(flat)) {
      s.asking = s.resumeAsking
      s.resumeAsking = null
      return respond(s, [s.lastSay], { remember: false })
    }
    return respond(s, [t(lang(), 'askDiscard')], { remember: false })
  }

  // A visit starts the moment she speaks after IDLE or SAVED
  if (idle) {
    const fresh = initialState(s.lang)
    Object.assign(s, fresh)
    s.phase = 'ASKING'
    s.asking = 'name'
  }

  const ex: Extracted =
    ev.extracted ?? parse(ev.text, { expected: ctx.expected, allowName: ctx.allowName })

  switch (s.asking) {
    case 'confirm': {
      const yes = isYes(flat)
      const no = isNo(flat)
      if (hasVisitFields(ex)) {
        absorb(s, ex, ev, list)
        return advance(s, [], list)
      }
      if (yes && !no) {
        const visit: Visit = { ...s.visit, referral: evaluateDanger(s.visit).referral }
        s.visit = visit
        s.phase = 'SAVED'
        s.asking = null
        return respond(s, [t(lang(), 'saved')], { ui: { savedVisit: structuredClone(visit) } })
      }
      if (no) {
        s.asking = 'change'
        return respond(s, [t(lang(), 'askChange')])
      }
      return respond(s, [t(lang(), 'confirmAgain')], { remember: false })
    }

    case 'change': {
      if (hasVisitFields(ex)) {
        absorb(s, ex, ev, list)
        return advance(s, [], list)
      }
      if (isYes(flat) && !isNo(flat)) return advance(s, [], list)
      return respond(s, [t(lang(), 'askChange')])
    }

    case 'recheck': {
      const yes = isYes(flat)
      const no = isNo(flat)
      if (no && !yes) {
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
      } else if (yes && !hasVisitFields(ex)) {
        s.recheck.shift()
      }
      absorb(s, ex, ev, list)
      return advance(s, [], list)
    }

    case 'newWoman': {
      const wantsNew = (isYes(flat) && !isNo(flat)) || hasAny(flat, NEW_WOMAN_WORDS)
      if (wantsNew && s.visit.spokenName) {
        s.visit.beneficiaryId = `new:${slug(s.visit.spokenName)}`
        s.visit.source.beneficiaryId = { source: ev.channel, confidence: 0.8 }
        s.nameTries = 0
        absorb(s, ex, ev, list)
        return advance(s, [], list)
      }
      if (isNo(flat) && !ex.name) {
        s.nameTries = 0
        s.visit.spokenName = null
        s.visit.spokenWard = null
        return advance(s, [], list)
      }
      break
    }

    case 'name': {
      if (hasAny(flat, NEW_WOMAN_WORDS) && s.visit.spokenName && !ex.name) {
        s.visit.beneficiaryId = `new:${slug(s.visit.spokenName)}`
        s.visit.source.beneficiaryId = { source: ev.channel, confidence: 0.8 }
        s.nameTries = 0
        return advance(s, [], list)
      }
      break
    }

    default:
      break
  }

  // Default path: merge whatever she said, then decide what to ask next.
  const understood = absorb(s, ex, ev, list)
  const say: string[] = []
  if (!understood) say.push(t(lang(), 'notUnderstood'))
  return advance(s, say, list)
}
