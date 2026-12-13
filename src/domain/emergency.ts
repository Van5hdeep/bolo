/**
 * How urgent a danger sign is, and what to tell the ambulance call-taker.
 *
 * Two levels, plain rules (decision support, to be reviewed by a doctor):
 *   now    take her to the hospital at once, by ambulance: bleeding, fits, very high BP or BP with
 *          protein in the urine, severe headache or blurred vision, baby not moving, severe belly
 *          pain, water leaking, breathlessness, fainting, high fever, vomiting everything, a fall or a blow
 *          to the belly, labour pains before the 9th month, chest pain. (ASHA module: danger signs that need immediate
 *          referral to the FRU / hospital.)
 *   today  she must be seen at the PHC today: raised BP on its own, very low Hb.
 *
 * India: 108 is the emergency ambulance, 102 is free transport for pregnant women (JSSK),
 * 112 is the single emergency number. The call is free and needs only a phone signal.
 */
import type { Visit } from './types'

export type EmergencyLevel = 'now' | 'today'

export const NOW_CODES = [
  'bleeding',
  'convulsions',
  'bp_very_high',
  'preeclampsia',
  'severe_headache',
  'blurred_vision',
  'reduced_fetal_movement',
  'abdominal_pain',
  'leaking_fluid',
  'breathlessness',
  'fainting',
  'high_fever',
  'severe_vomiting',
  'fall_injury',
  'preterm_labour',
  'chest_pain',
] as const

export const TODAY_CODES = ['bp_high', 'hb_severe', 'fever', 'abdominal_pain_mild', 'vomiting', 'swelling', 'jaundice', 'dizziness'] as const

/** The most urgent level among these danger-rule reasons, or null if none. */
export function emergencyLevel(reasons: string[]): EmergencyLevel | null {
  if (reasons.some((r) => (NOW_CODES as readonly string[]).includes(r))) return 'now'
  if (reasons.some((r) => (TODAY_CODES as readonly string[]).includes(r))) return 'today'
  return null
}

/** Reasons that make it an emergency now, most serious first. */
export const nowReasons = (reasons: string[]) => NOW_CODES.filter((c) => reasons.includes(c))

export interface CallFacts {
  month: number | null
  signs: string[]
  bp: string | null
  name: string | null
  ward: number | null
  village: string
  ashaName: string
}

export function callFacts(v: Visit, village: string, ashaName: string): CallFacts {
  return {
    month: v.gestationMonth,
    signs: v.referral.reasons,
    bp: v.bpSystolic != null && v.bpDiastolic != null ? `${v.bpSystolic}/${v.bpDiastolic}` : null,
    name: v.spokenName,
    ward: v.spokenWard,
    village,
    ashaName,
  }
}

/** Minutes after the call before the app asks whether the ambulance has come (NAS: up to 30 rural). */
export const LATE_AFTER_MIN = 30

export type SosStep = 'called' | 'arrived' | 'left' | 'reached' | 'seen'
export const SOS_STEPS: SosStep[] = ['called', 'arrived', 'left', 'reached', 'seen']
export type Facility = 'phc' | 'chc' | 'fru' | 'district' | 'private'
export const FACILITIES: Facility[] = ['phc', 'chc', 'fru', 'district', 'private']
/** How an emergency ended. "false_alarm" is for one raised by mistake, so it can always be closed. */
export type Outcome = 'admitted' | 'referred_higher' | 'sent_home' | 'delivered' | 'false_alarm'
export const OUTCOMES: Outcome[] = ['admitted', 'referred_higher', 'sent_home', 'delivered', 'false_alarm']

/** Whole minutes from one ISO time to another, never below 0; null if either is missing or not a time. */
export function minutesBetween(from: string | null | undefined, to: string | null | undefined): number | null {
  if (!from || !to) return null
  const a = Date.parse(from)
  const b = Date.parse(to)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((b - a) / 60000)) : null
}

/** How long help took to arrive after the call: within 20 min is on target (30 in rural areas), then slow, then late. */
export type ArrivalTone = 'ok' | 'slow' | 'late'
export const arrivalTone = (minutes: number): ArrivalTone => (minutes <= 20 ? 'ok' : minutes <= LATE_AFTER_MIN ? 'slow' : 'late')

/**
 * Words that start emergency help at any moment (English, Hinglish, Hindi, Marathi): "emergency", "madad", and
 * plain requests like "ambulance bulao" or "hospital le jao". Devanagari has no word boundaries in a regex, so those match anywhere.
 * A status line for an emergency already open ("रुग्णवाहिका आली") is handled before this is looked at (see applySosSpeech in App.tsx).
 */
export const SOS_WORDS =
  /\b(?:sos|emergency|emergancy|madad|bachao|ambulance\s+(?:bulao|bula\s*do|chahiye)|(?:hospital|aspatal|aspataal)\s+le\s*jao|jaldi\s+aao|serious\s+hai|gambhir)\b|आपातकाल|मदद|बचाओ|इमरजेंसी|आणीबाणी|(?:एम्बुलेंस|एंबुलेंस)\s*बुलाओ|अस्पताल\s*ले\s*जाओ|गंभीर|रुग्णवाहिका|दवाखान्यात\s*न्या/i

const CLAUSE_SPLIT = /[,;.!?।]|(?:^|\s)(?:aur|and|but|lekin|magar|par)(?=\s|$)|\s(?:और|पण|आणि|या|लेकिन|मगर)(?=\s|$)/i
const NEGATED = /(?:^|\s)(?:no|not|nahi|nahin|nhi|never|without|mat|नहीं|नाही|नको|मत)(?=\s|$)/i

/**
 * Did she ask for emergency help? One of the SOS_WORDS in a clause that is not negated:
 * "ambulance bulao" starts it; "koi gambhir baat nahi", "madad nahi chahiye" and "रुग्णवाहिका नको" do not.
 * "madad karo nahi to…" (help, or else) is still a request.
 */
export function asksForHelp(text: string): boolean {
  return text.split(CLAUSE_SPLIT).some((clause) => {
    const c = clause.replace(/(?:nahi|nahin)\s+to(?=\s|$)|नहीं\s+तो/gi, ' ')
    return SOS_WORDS.test(c) && !NEGATED.test(c)
  })
}
