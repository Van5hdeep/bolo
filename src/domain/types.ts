export type Lang = 'hi' | 'en'
export type Channel = 'typed' | 'speech'
export type SourceKind = 'speech' | 'typed' | 'llm' | 'parser'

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
  | 'none'

export interface Beneficiary {
  id: string
  name: string
  nameHi: string
  husband: string
  husbandHi: string
  ward: number
  age: number
  lmpMonth: string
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
  | 'gestationMonth'
  | 'bp'
  | 'hbTested'
  | 'hb'
  | 'ttDoses'
  | 'ifaStatus'
  | 'weightKg'
  | 'symptoms'
  | 'notes'

export interface Visit {
  /** a beneficiaries.json id, or `new:<slug>` for a woman not on the list */
  beneficiaryId: string | null
  spokenName: string | null
  spokenWard: number | null
  visitDate: string
  gestationMonth: number | null
  bpSystolic: number | null
  bpDiastolic: number | null
  hbTested: boolean | null
  hb: number | null
  ttDoses: TTDoses | null
  ifaStatus: IfaStatus | null
  weightKg: number | null
  symptoms: Symptom[]
  notes: string
  referral: Referral
  source: Partial<Record<SourceKey, FieldSource>>
}

/** What an extractor (parser or LLM) returns. Undefined/null means "not said". */
export interface Extracted {
  name?: string | null
  ward?: number | null
  gestationMonth?: number | null
  bpSystolic?: number | null
  bpDiastolic?: number | null
  hbTested?: boolean | null
  hb?: number | null
  ttDoses?: TTDoses | null
  ifaStatus?: IfaStatus | null
  weightKg?: number | null
  symptoms?: Symptom[]
  notes?: string | null
  /** per source key, 0 to 1 */
  confidence: Partial<Record<SourceKey | 'name', number>>
  /** which extractor produced this */
  from?: SourceKind
}

export type Asking =
  | null
  | 'name'
  | 'which'
  | 'newWoman'
  | 'gestationMonth'
  | 'bp'
  | 'hb'
  | 'hbValue'
  | 'ttDoses'
  | 'ifaStatus'
  | 'recheck'
  | 'confirm'
  | 'change'
  | 'discard'

export type Phase =
  | 'IDLE'
  | 'LISTENING'
  | 'PROCESSING'
  | 'MATCHING'
  | 'ASKING'
  | 'CONFIRMING'
  | 'SAVED'

export interface ExtractContext {
  expected: Asking
  allowName: boolean
  lang: Lang
}

export interface EngineState {
  phase: Phase
  lang: Lang
  visit: Visit
  asking: Asking
  /** where to go back to if a discard is declined */
  resumeAsking: Asking
  candidates: Beneficiary[]
  nameTries: number
  warned: string[]
  lastSay: string
  /** low-confidence numbers waiting to be confirmed by voice */
  recheck: Array<'bp' | 'hb'>
}

export type EngineEvent =
  | { type: 'NEW_VISIT' }
  | { type: 'SET_LANG'; lang: Lang }
  | { type: 'CHANGE_WOMAN' }
  | {
      type: 'UTTERANCE'
      text: string
      channel: Channel
      /** Web Speech confidence, 0 to 1, when known */
      speechConfidence?: number
      /** pre-computed extraction (Plan 3 LLM); parser is used when absent */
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
