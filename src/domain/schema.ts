import { suppressMilder } from './symptomRules.ts'
import type {
  Channel,
  Counselling,
  DeliveryPlace,
  Extracted,
  FetalMovement,
  IfaStatus,
  ReferredTo,
  SourceKey,
  Symptom,
  TTDoses,
  UrineTest,
  Visit,
} from './types'

export const RANGES = {
  gestationMonth: { min: 1, max: 9 },
  bpSystolic: { min: 70, max: 220 },
  bpDiastolic: { min: 40, max: 140 },
  hb: { min: 3, max: 18 },
  weightKg: { min: 30, max: 120 },
  heightCm: { min: 120, max: 200 },
  pulse: { min: 40, max: 180 },
  age: { min: 10, max: 60 },
  gravida: { min: 1, max: 15 },
  para: { min: 0, max: 14 },
} as const

export const TT_VALUES: TTDoses[] = ['0', '1', '2', 'booster']
export const IFA_VALUES: IfaStatus[] = ['has_tablets', 'finished', 'not_given']
export const URINE_VALUES: UrineTest[] = ['normal', 'albumin', 'sugar', 'both', 'not_done']
export const FETAL_VALUES: FetalMovement[] = ['felt', 'reduced', 'not_felt']
export const DELIVERY_VALUES: DeliveryPlace[] = ['govt_hospital', 'phc_chc', 'private', 'home', 'undecided']
export const REFERRED_VALUES: ReferredTo[] = ['phc', 'chc', 'district_hospital']
export const COUNSELLING_VALUES: Counselling[] = [
  'nutrition',
  'danger_signs',
  'institutional_delivery',
  'breastfeeding',
  'rest',
  'family_planning',
]
export const SYMPTOM_VALUES: Symptom[] = [
  'bleeding',
  'swelling',
  'severe_headache',
  'blurred_vision',
  'convulsions',
  'fever',
  'reduced_fetal_movement',
  'looks_anaemic',
  'abdominal_pain',
  'leaking_fluid',
  'breathlessness',
  'jaundice',
  'fainting',
  'high_fever',
  'severe_vomiting',
  'vomiting',
  'fall_injury',
  'preterm_labour',
  'chest_pain',
  'abdominal_pain_mild',
  'dizziness',
  'none',
]

const pad = (n: number) => String(n).padStart(2, '0')

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function emptyVisit(): Visit {
  return {
    beneficiaryId: null,
    spokenName: null,
    spokenWard: null,
    visitDate: today(),
    ancVisitNo: null,
    age: null,
    husbandName: null,
    mobile: null,
    lmpDate: null,
    gravida: null,
    para: null,
    previousCaesarean: null,
    gestationMonth: null,
    bpSystolic: null,
    bpDiastolic: null,
    pulse: null,
    weightKg: null,
    heightCm: null,
    hbTested: null,
    hb: null,
    urineTest: null,
    ttDoses: null,
    ifaStatus: null,
    calciumGiven: null,
    fetalMovement: null,
    symptoms: [],
    placeOfDelivery: null,
    transportArranged: null,
    benefitRegistered: null,
    counselling: [],
    referredTo: null,
    nextVisitDate: null,
    notes: '',
    coverForAsha: null,
    mismatchConfirmed: [],
    referral: { needed: false, reasons: [] },
    highRisk: false,
    riskFactors: [],
    source: {},
  }
}

export const inRange = (v: number, r: { min: number; max: number }) => Number.isFinite(v) && v >= r.min && v <= r.max
const intIn = (v: number, r: { min: number; max: number }) => Number.isInteger(v) && inRange(v, r)

export const validMonth = (v: number) => intIn(v, RANGES.gestationMonth)
export const validBp = (sys: number, dia: number) =>
  Number.isInteger(sys) && Number.isInteger(dia) && inRange(sys, RANGES.bpSystolic) && inRange(dia, RANGES.bpDiastolic) && sys > dia
export const validHb = (v: number) => inRange(v, RANGES.hb)
export const validWeight = (v: number) => inRange(v, RANGES.weightKg)
export const validHeight = (v: number) => inRange(v, RANGES.heightCm)
export const validPulse = (v: number) => intIn(v, RANGES.pulse)
export const validAge = (v: number) => intIn(v, RANGES.age)
export const validGravida = (v: number) => intIn(v, RANGES.gravida)
export const validPara = (v: number) => intIn(v, RANGES.para)
export const validMobile = (v: string) => /^[6-9]\d{9}$/.test(v)

/** A real calendar date written YYYY-MM-DD. */
export function validIsoDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

const dayMs = 86_400_000
const dayNumber = (iso: string) => Math.floor(new Date(`${iso}T00:00:00Z`).getTime() / dayMs)

/** Last period must be in the past and within the last 10 months. */
export const validLmp = (lmp: string, visitDate: string) => {
  if (!validIsoDate(lmp)) return false
  const diff = dayNumber(visitDate) - dayNumber(lmp)
  return diff >= 0 && diff <= 300
}
/** Next visit must not be before this visit and not more than a year away. */
export const validNextVisit = (next: string, visitDate: string) => {
  if (!validIsoDate(next)) return false
  const diff = dayNumber(next) - dayNumber(visitDate)
  return diff >= 0 && diff <= 366
}

/** Expected delivery date: last period plus 280 days (Naegele's rule). Worked out, never said. */
export function expectedDeliveryDate(lmp: string): string {
  return new Date((dayNumber(lmp) + 280) * dayMs).toISOString().slice(0, 10)
}
/** Completed weeks of pregnancy on a given day, from the last period. */
export function weeksOfPregnancy(lmp: string, onDate: string): number {
  return Math.floor((dayNumber(onDate) - dayNumber(lmp)) / 7)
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

const union = <T>(a: T[], b: T[]): T[] => [...new Set([...a, ...b])]

/**
 * Merge an extraction into a visit. Only fields the speaker mentioned are touched (this is how
 * corrections work); out-of-range or malformed values are rejected, never guessed.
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
  /** set a scalar field when the value is present and valid */
  const put = <K extends keyof Visit>(field: K, key: SourceKey, value: Visit[K] | null | undefined, ok: boolean) => {
    if (value == null || !ok || conf(key) < 0.5) return
    visit[field] = value
    mark(key)
  }

  put('gestationMonth', 'gestationMonth', ex.gestationMonth, ex.gestationMonth != null && validMonth(ex.gestationMonth))
  put('age', 'age', ex.age, ex.age != null && validAge(ex.age))
  put('husbandName', 'husbandName', ex.husbandName?.trim() || null, !!ex.husbandName?.trim() && ex.husbandName.trim().length <= 60)
  put('mobile', 'mobile', ex.mobile, !!ex.mobile && validMobile(ex.mobile))
  put('lmpDate', 'lmpDate', ex.lmpDate, !!ex.lmpDate && validLmp(ex.lmpDate, visit.visitDate))
  put('gravida', 'gravida', ex.gravida, ex.gravida != null && validGravida(ex.gravida))
  put('para', 'para', ex.para, ex.para != null && validPara(ex.para))
  put('previousCaesarean', 'previousCaesarean', ex.previousCaesarean, typeof ex.previousCaesarean === 'boolean')
  put('pulse', 'pulse', ex.pulse, ex.pulse != null && validPulse(ex.pulse))
  put('weightKg', 'weightKg', ex.weightKg, ex.weightKg != null && validWeight(ex.weightKg))
  // whole centimetres: 5 ft 2 in is 157 cm, not 157.48
  put('heightCm', 'heightCm', ex.heightCm != null ? Math.round(ex.heightCm) : null, ex.heightCm != null && validHeight(ex.heightCm))
  put('urineTest', 'urineTest', ex.urineTest, !!ex.urineTest && URINE_VALUES.includes(ex.urineTest))
  put('ttDoses', 'ttDoses', ex.ttDoses, !!ex.ttDoses && TT_VALUES.includes(ex.ttDoses))
  put('ifaStatus', 'ifaStatus', ex.ifaStatus, !!ex.ifaStatus && IFA_VALUES.includes(ex.ifaStatus))
  put('calciumGiven', 'calciumGiven', ex.calciumGiven, typeof ex.calciumGiven === 'boolean')
  put('fetalMovement', 'fetalMovement', ex.fetalMovement, !!ex.fetalMovement && FETAL_VALUES.includes(ex.fetalMovement))
  put('placeOfDelivery', 'placeOfDelivery', ex.placeOfDelivery, !!ex.placeOfDelivery && DELIVERY_VALUES.includes(ex.placeOfDelivery))
  put('transportArranged', 'transportArranged', ex.transportArranged, typeof ex.transportArranged === 'boolean')
  put('benefitRegistered', 'benefitRegistered', ex.benefitRegistered, typeof ex.benefitRegistered === 'boolean')
  put('referredTo', 'referredTo', ex.referredTo, !!ex.referredTo && REFERRED_VALUES.includes(ex.referredTo))
  put('nextVisitDate', 'nextVisitDate', ex.nextVisitDate, !!ex.nextVisitDate && validNextVisit(ex.nextVisitDate, visit.visitDate))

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

  if (ex.symptoms && ex.symptoms.length) {
    const incoming = ex.symptoms.filter((s) => SYMPTOM_VALUES.includes(s))
    const real = incoming.filter((s) => s !== 'none')
    let next: Symptom[]
    // two readings of one sentence (the rules and the AI helper) may each name a form of the same thing: the worse one stays
    if (real.length) next = suppressMilder(union(visit.symptoms.filter((s) => s !== 'none'), real))
    else if (incoming.includes('none') && visit.symptoms.filter((s) => s !== 'none').length === 0) next = ['none']
    else next = visit.symptoms
    if (next.join() !== visit.symptoms.join()) {
      visit.symptoms = next
      mark('symptoms')
    }
  }
  if (ex.counselling && ex.counselling.length) {
    const next = union(visit.counselling, ex.counselling.filter((c) => COUNSELLING_VALUES.includes(c)))
    if (next.join() !== visit.counselling.join()) {
      visit.counselling = next
      mark('counselling')
    }
  }
  if (ex.notes && ex.notes.trim()) {
    visit.notes = ex.notes.trim()
    mark('notes')
  }

  return { visit, recheck, changed }
}
