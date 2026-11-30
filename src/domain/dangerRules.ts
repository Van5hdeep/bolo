import type { Referral, Visit } from './types'

/** Reason codes that set referral.needed. Plain code, never the LLM. */
export const DANGER_SYMPTOMS = [
  'bleeding',
  'convulsions',
  'severe_headache',
  'blurred_vision',
  'reduced_fetal_movement',
] as const

export interface DangerResult {
  referral: Referral
  /** information only, no referral (e.g. mild anaemia) */
  info: string[]
}

export function evaluateDanger(v: Visit): DangerResult {
  const reasons: string[] = []
  const info: string[] = []

  const s = v.bpSystolic
  const d = v.bpDiastolic
  if (s != null && d != null) {
    if (s >= 160 || d >= 110) reasons.push('bp_very_high')
    else if (s >= 140 || d >= 90) reasons.push('bp_high')
  }

  if (v.hbTested && v.hb != null) {
    if (v.hb < 7) reasons.push('hb_severe')
    else if (v.hb < 11) info.push('anaemia')
  }

  for (const sym of DANGER_SYMPTOMS) {
    if (v.symptoms.includes(sym)) reasons.push(sym)
  }

  return { referral: { needed: reasons.length > 0, reasons }, info }
}
