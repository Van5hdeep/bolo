import type { Referral, Visit } from './types'

/**
 * Danger signs and high-risk markers. Plain code, never the LLM.
 *
 * - `referral` reasons mean "send her to the PHC today".
 * - `riskFactors` mark a high-risk pregnancy (red sticker in PMSMA terms) without necessarily
 *   needing a same-day referral: they call for closer follow-up.
 */
export const DANGER_SYMPTOMS = [
  'bleeding',
  'convulsions',
  'severe_headache',
  'blurred_vision',
  'reduced_fetal_movement',
  'abdominal_pain',
  'leaking_fluid',
  'breathlessness',
  // now
  'fainting',
  'high_fever',
  'severe_vomiting',
  'fall_injury',
  'preterm_labour',
  'chest_pain',
  // see the PHC today
  'fever',
  'abdominal_pain_mild',
  'vomiting',
  'swelling',
  'jaundice',
  'dizziness',
] as const

export interface DangerResult {
  referral: Referral
  /** high-risk pregnancy markers (not all need same-day referral) */
  riskFactors: string[]
  highRisk: boolean
  /** information only, no referral (e.g. mild anaemia) */
  info: string[]
}

export function evaluateDanger(v: Visit): DangerResult {
  const reasons: string[] = []
  const riskFactors: string[] = []
  const info: string[] = []

  const s = v.bpSystolic
  const d = v.bpDiastolic
  let bpHigh = false
  if (s != null && d != null) {
    if (s >= 160 || d >= 110) {
      reasons.push('bp_very_high')
      bpHigh = true
    } else if (s >= 140 || d >= 90) {
      reasons.push('bp_high')
      bpHigh = true
    }
  }
  // raised BP with protein in the urine is the classic sign of pre-eclampsia
  if (bpHigh && (v.urineTest === 'albumin' || v.urineTest === 'both')) reasons.push('preeclampsia')

  if (v.hbTested && v.hb != null) {
    if (v.hb < 7) reasons.push('hb_severe')
    else if (v.hb < 11) {
      info.push('anaemia')
      riskFactors.push('anaemia')
    }
  }

  for (const sym of DANGER_SYMPTOMS) {
    // labour pains at the 9th month are normal labour (the delivery plan covers it); earlier, or with no month known, they are a danger sign
    if (sym === 'preterm_labour' && v.gestationMonth != null && v.gestationMonth >= 9) continue
    if (v.symptoms.includes(sym) && !reasons.includes(sym)) reasons.push(sym)
  }
  if ((v.fetalMovement === 'reduced' || v.fetalMovement === 'not_felt') && !reasons.includes('reduced_fetal_movement')) {
    reasons.push('reduced_fetal_movement')
  }

  if (v.age != null && v.age < 18) riskFactors.push('age_under_18')
  if (v.age != null && v.age > 35) riskFactors.push('age_over_35')
  if (v.previousCaesarean) riskFactors.push('previous_caesarean')

  const referral = { needed: reasons.length > 0, reasons }
  return { referral, riskFactors, highRisk: referral.needed || riskFactors.length > 0, info }
}
