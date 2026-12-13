/** Languages the app can show and speak. Voice (Gnani) covers all but Assamese and Odia. */
export type Lang = 'hi' | 'en' | 'mr' | 'bn' | 'gu' | 'ta' | 'te' | 'kn' | 'ml' | 'pa' | 'as' | 'or'
export type Channel = 'typed' | 'speech'
export type SourceKind = 'speech' | 'typed' | 'llm' | 'parser' | 'record'

export type TTDoses = '0' | '1' | '2' | 'booster'
export type IfaStatus = 'has_tablets' | 'finished' | 'not_given'
export type Symptom =
  | 'bleeding'
  | 'swelling'
  | 'severe_headache'
  | 'blurred_vision'
  | 'convulsions'
  | 'fever'
  | 'reduced_fetal_movement'
  | 'looks_anaemic'
  | 'abdominal_pain'
  | 'leaking_fluid'
  | 'breathlessness'
  | 'jaundice'
  | 'fainting'
  | 'high_fever'
  | 'severe_vomiting'
  | 'vomiting'
  | 'fall_injury'
  | 'preterm_labour'
  | 'chest_pain'
  | 'abdominal_pain_mild'
  | 'dizziness'
  | 'none'

export type UrineTest = 'normal' | 'albumin' | 'sugar' | 'both' | 'not_done'
export type FetalMovement = 'felt' | 'reduced' | 'not_felt'
export type DeliveryPlace = 'govt_hospital' | 'phc_chc' | 'private' | 'home' | 'undecided'
export type ReferredTo = 'phc' | 'chc' | 'district_hospital'
export type Counselling =
  | 'nutrition'
  | 'danger_signs'
  | 'institutional_delivery'
  | 'breastfeeding'
  | 'rest'
  | 'family_planning'

/**
 * A woman in the worker's own register. There is no pre-loaded list: a woman exists only
 * because the worker recorded a visit for her, and every field here was said or typed by
 * the worker (the latest value from her saved visits).
 */
export interface Woman {
  id: string
  name: string
  ward: number | null
  age: number | null
  husbandName: string | null
  mobile: string | null
  lmpDate: string | null
  gravida: number | null
  para: number | null
  previousCaesarean: boolean | null
  heightCm: number | null
  /** 12-digit RCH ID, optional */
  rchId?: string | null
  visitCount: number
  lastVisitDate: string | null
  /** her ASHA (assigned by the ANM register); null when not known yet */
  ashaId?: string | null
  ashaName?: string | null
  /** false: she belongs to another ASHA. Missing means she is this worker's own. */
  mine?: boolean
  /** her latest visit, for checking a new visit against it */
  lastVisit?: import('./compare').ComparableVisit | null
}

export interface Referral {
  needed: boolean
  /** reason codes, see dangerRules.ts */
  reasons: string[]
}

export interface FieldSource {
  source: SourceKind
  confidence: number
}

/** Field keys that carry a source/confidence entry. */
export type SourceKey =
  | 'beneficiaryId'
  | 'age'
  | 'husbandName'
  | 'mobile'
  | 'lmpDate'
  | 'gravida'
  | 'para'
  | 'previousCaesarean'
  | 'gestationMonth'
  | 'bp'
  | 'pulse'
  | 'weightKg'
  | 'heightCm'
  | 'rchId'
  | 'hbTested'
  | 'hb'
  | 'urineTest'
  | 'ttDoses'
  | 'ifaStatus'
  | 'calciumGiven'
  | 'fetalMovement'
  | 'symptoms'
  | 'placeOfDelivery'
  | 'transportArranged'
  | 'benefitRegistered'
  | 'counselling'
  | 'referredTo'
  | 'nextVisitDate'
  | 'notes'

export interface Visit {
  /** `w:<slug>:<ward>` for a woman in the register, assigned when she is first recorded */
  beneficiaryId: string | null
  spokenName: string | null
  spokenWard: number | null
  visitDate: string
  /** 1 for her first recorded visit, then counting up */
  ancVisitNo: number | null

  // about the woman
  age: number | null
  husbandName: string | null
  mobile: string | null
  lmpDate: string | null
  gravida: number | null
  para: number | null
  previousCaesarean: boolean | null

  // this visit
  gestationMonth: number | null
  bpSystolic: number | null
  bpDiastolic: number | null
  pulse: number | null
  weightKg: number | null
  /** height in cm, for BMI; carried over from her earlier visits */
  heightCm: number | null
  /** 12-digit RCH ID, optional; carried over from her earlier visits */
  rchId?: string | null
  hbTested: boolean | null
  hb: number | null
  urineTest: UrineTest | null
  ttDoses: TTDoses | null
  ifaStatus: IfaStatus | null
  calciumGiven: boolean | null
  fetalMovement: FetalMovement | null
  symptoms: Symptom[]

  // birth preparedness, counselling, follow-up
  placeOfDelivery: DeliveryPlace | null
  transportArranged: boolean | null
  benefitRegistered: boolean | null
  counselling: Counselling[]
  referredTo: ReferredTo | null
  nextVisitDate: string | null
  notes: string
  /** recorded while covering for her own ASHA (her id), else null */
  coverForAsha: string | null
  /** fields that did not match her last visit and the worker said are right */
  mismatchConfirmed: string[]

  // worked out by rules, never by the LLM
  referral: Referral
  highRisk: boolean
  riskFactors: string[]
  source: Partial<Record<SourceKey, FieldSource>>
}

/** What an extractor (parser or LLM) returns. Undefined/null means "not said". */
export interface Extracted {
  name?: string | null
  ward?: number | null
  age?: number | null
  husbandName?: string | null
  mobile?: string | null
  lmpDate?: string | null
  gravida?: number | null
  para?: number | null
  previousCaesarean?: boolean | null
  gestationMonth?: number | null
  bpSystolic?: number | null
  bpDiastolic?: number | null
  pulse?: number | null
  weightKg?: number | null
  heightCm?: number | null
  hbTested?: boolean | null
  hb?: number | null
  urineTest?: UrineTest | null
  ttDoses?: TTDoses | null
  ifaStatus?: IfaStatus | null
  calciumGiven?: boolean | null
  fetalMovement?: FetalMovement | null
  symptoms?: Symptom[]
  placeOfDelivery?: DeliveryPlace | null
  transportArranged?: boolean | null
  benefitRegistered?: boolean | null
  counselling?: Counselling[]
  referredTo?: ReferredTo | null
  nextVisitDate?: string | null
  notes?: string | null
  /** the language she spoke or typed in, when the extractor can tell */
  language?: Lang | null
  /** yes or no, when her reply is an answer to a yes/no question (in any language) */
  answer?: 'yes' | 'no' | null
  /** a spoken command: repeat the last line, cancel the visit, skip the question */
  intent?: 'repeat' | 'cancel' | 'skip' | null
  /** per source key, 0 to 1 */
  confidence: Partial<Record<SourceKey | 'name', number>>
  /** which extractor produced this */
  from?: SourceKind
  /** the AI service was asked and did not answer (busy, out of quota): only the basic reading is here */
  aiFailed?: boolean
  /** she said something is wrong without saying what ("tabiyat kharab"): the app asks what is happening */
  concern?: boolean
}

export type Asking =
  | null
  | 'name'
  | 'which'
  | 'gestationMonth'
  | 'bp'
  | 'hb'
  | 'hbValue'
  | 'ttDoses'
  | 'ifaStatus'
  | 'extra'
  | 'recheck'
  | 'confirm'
  | 'change'
  | 'discard'
  | 'otherAsha'
  | 'mismatch'

export type Phase = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'MATCHING' | 'ASKING' | 'CONFIRMING' | 'SAVED'

export interface ExtractContext {
  expected: Asking
  allowName: boolean
  lang: Lang
  /** true when the language follows what she speaks */
  langAuto: boolean
}

export interface EngineState {
  phase: Phase
  /** language of the replies */
  lang: Lang
  /** true: switch to the language she speaks. false: stay on the language she picked */
  langAuto: boolean
  visit: Visit
  asking: Asking
  /** where to go back to if a discard is declined */
  resumeAsking: Asking
  candidates: Woman[]
  warned: string[]
  lastSay: string
  /** low-confidence numbers waiting to be confirmed by voice */
  recheck: Array<'bp' | 'hb'>
  /** the "anything else to add?" question has been asked for this visit */
  extraAsked: boolean
  /** a vague worry was just said: the danger-sign chips are showing (until she says the next thing) */
  triage?: boolean
  /** a woman who belongs to another ASHA, waiting for "covering" or "different woman" */
  otherAsha: Woman | null
  /** her latest visit before this one, to check the new one against */
  prevVisit: import('./compare').ComparableVisit | null
  /** the check against her last visit has been asked about */
  mismatchAsked: boolean
}

export type EngineEvent =
  | { type: 'NEW_VISIT' }
  | { type: 'SET_LANG'; lang: Lang; auto?: boolean }
  | { type: 'CHANGE_WOMAN' }
  | { type: 'SAVE' }
  | {
      type: 'UTTERANCE'
      text: string
      channel: Channel
      /** Web Speech confidence, 0 to 1, when known */
      speechConfidence?: number
      /** language reported by speech recognition, when known */
      detectedLang?: Lang
      /** pre-computed extraction (LLM); the rule-based parser is used when absent */
      extracted?: Extracted
    }

export interface UiPatch {
  savedVisit?: Visit
}

export interface StepResult {
  state: EngineState
  say: string
  ui: UiPatch
}
