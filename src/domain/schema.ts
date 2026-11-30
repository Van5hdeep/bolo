import type {
  Channel,
  Extracted,
  IfaStatus,
  SourceKey,
  Symptom,
  TTDoses,
  Visit,
} from './types'

export const RANGES = {
  gestationMonth: { min: 1, max: 9 },
  bpSystolic: { min: 70, max: 220 },
  bpDiastolic: { min: 40, max: 140 },
  hb: { min: 3, max: 18 },
  weightKg: { min: 30, max: 120 },
} as const

export const TT_VALUES: TTDoses[] = ['0', '1', '2', 'booster']
export const IFA_VALUES: IfaStatus[] = ['has_tablets', 'finished', 'not_given']
export const SYMPTOM_VALUES: Symptom[] = [
  'bleeding',
  'swelling',
  'severe_headache',
  'blurred_vision',
  'convulsions',
  'fever',
  'reduced_fetal_movement',
  'looks_anaemic',
  'none',
]

export function today(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export function emptyVisit(): Visit {
  return {
    beneficiaryId: null,
    spokenName: null,
    spokenWard: null,
    visitDate: today(),
    gestationMonth: null,
    bpSystolic: null,
    bpDiastolic: null,
    hbTested: null,
    hb: null,
    ttDoses: null,
    ifaStatus: null,
    weightKg: null,
    symptoms: [],
    notes: '',
    referral: { needed: false, reasons: [] },
    source: {},
  }
}

export const inRange = (v: number, r: { min: number; max: number }) =>
  Number.isFinite(v) && v >= r.min && v <= r.max

export function validMonth(v: number) {
  return Number.isInteger(v) && inRange(v, RANGES.gestationMonth)
}
export function validBp(sys: number, dia: number) {
  return (
    Number.isInteger(sys) &&
    Number.isInteger(dia) &&
    inRange(sys, RANGES.bpSystolic) &&
    inRange(dia, RANGES.bpDiastolic) &&
    sys > dia
  )
}
export function validHb(v: number) {
  return inRange(v, RANGES.hb)
}
export function validWeight(v: number) {
  return inRange(v, RANGES.weightKg)
}

export type RequiredField = 'gestationMonth' | 'bp' | 'hb' | 'hbValue' | 'ttDoses' | 'ifaStatus'

/** Required fields still empty, in the order the app asks for them: month, BP, Hb, TT, IFA. */
export function missingRequired(v: Visit): RequiredField[] {
  const out: RequiredField[] = []
  if (v.gestationMonth == null) out.push('gestationMonth')
  if (v.bpSystolic == null || v.bpDiastolic == null) out.push('bp')
  if (v.hbTested == null) out.push('hb')
  else if (v.hbTested && v.hb == null) out.push('hbValue')
  if (v.ttDoses == null) out.push('ttDoses')
  if (v.ifaStatus == null) out.push('ifaStatus')
  return out
}

export interface MergeOptions {
  channel: Channel
  speechConfidence?: number
}

export interface MergeResult {
  visit: Visit
  /** numbers that were merged but are low confidence and need a spoken re-check */
  recheck: Array<'bp' | 'hb'>
  /** source keys that were set or changed */
  changed: SourceKey[]
}

/**
 * Merge an extraction into a visit. Only fields the speaker mentioned are touched
 * (this is how corrections work); out-of-range values are rejected.
 */
export function mergeExtracted(base: Visit, ex: Extracted, opts: MergeOptions): MergeResult {
  const visit: Visit = structuredClone(base)
  const recheck: Array<'bp' | 'hb'> = []
  const changed: SourceKey[] = []
  // record how the value arrived (spoken or typed); only an LLM extraction overrides that
  const src = ex.from === 'llm' ? 'llm' : opts.channel

  // Numbers (BP, Hb) are risky to mis-hear, so their confidence is parser x speech and anything
  // under 0.8 is read back for a spoken check. Other fields are only dropped (and asked again)
  // when the browser itself reports under 0.5.
  const speech = opts.speechConfidence
  const numeric = (k: SourceKey | 'name') => k === 'bp' || k === 'hb'
  const conf = (k: SourceKey | 'name'): number => {
    const parsed = ex.confidence[k] ?? 0.9
    if (speech === undefined) return parsed
    return numeric(k) ? parsed * speech : speech < 0.5 ? Math.min(parsed, speech) : parsed
  }
  const mark = (k: SourceKey) => {
    visit.source[k] = { source: src, confidence: conf(k) }
    changed.push(k)
  }

  if (ex.gestationMonth != null && validMonth(ex.gestationMonth) && conf('gestationMonth') >= 0.5) {
    visit.gestationMonth = ex.gestationMonth
    mark('gestationMonth')
  }

  if (ex.bpSystolic != null && ex.bpDiastolic != null && validBp(ex.bpSystolic, ex.bpDiastolic)) {
    visit.bpSystolic = ex.bpSystolic
    visit.bpDiastolic = ex.bpDiastolic
    mark('bp')
    if (conf('bp') < 0.8) recheck.push('bp')
  }

  if (ex.hbTested === false) {
    visit.hbTested = false
    visit.hb = null
    mark('hbTested')
  } else if (ex.hb != null && validHb(ex.hb)) {
    visit.hbTested = true
    visit.hb = ex.hb
    mark('hb')
    if (conf('hb') < 0.8) recheck.push('hb')
  } else if (ex.hbTested === true && visit.hbTested !== true) {
    visit.hbTested = true
    visit.hb = null
    mark('hbTested')
  }

  if (ex.ttDoses != null && TT_VALUES.includes(ex.ttDoses) && conf('ttDoses') >= 0.5) {
    visit.ttDoses = ex.ttDoses
    mark('ttDoses')
  }
  if (ex.ifaStatus != null && IFA_VALUES.includes(ex.ifaStatus) && conf('ifaStatus') >= 0.5) {
    visit.ifaStatus = ex.ifaStatus
    mark('ifaStatus')
  }
  if (ex.weightKg != null && validWeight(ex.weightKg)) {
    visit.weightKg = ex.weightKg
    mark('weightKg')
  }
  if (ex.symptoms && ex.symptoms.length) {
    const incoming = ex.symptoms.filter((s) => SYMPTOM_VALUES.includes(s))
    const real = incoming.filter((s) => s !== 'none')
    let next: Symptom[]
    if (real.length) {
      next = [...new Set([...visit.symptoms.filter((s) => s !== 'none'), ...real])]
    } else if (incoming.includes('none') && visit.symptoms.filter((s) => s !== 'none').length === 0) {
      next = ['none']
    } else {
      next = visit.symptoms
    }
    if (next.join() !== visit.symptoms.join()) {
      visit.symptoms = next
      mark('symptoms')
    }
  }
  if (ex.notes && ex.notes.trim()) {
    visit.notes = ex.notes.trim()
    mark('notes')
  }

  return { visit, recheck, changed }
}
