/**
 * Body mass index from weight and height, with the cut-offs used for Asian Indian adults
 * (WHO expert consultation 2004; Indian consensus guidelines 2009):
 *   under 18.5 underweight, 18.5 to 22.9 normal, 23 to 24.9 overweight, 25 and above obese.
 *
 * In pregnancy the woman's weight rises month by month, so a BMI from today's weight reads high
 * after the first trimester. The BMI that matters is the one from her first visit (or her weight
 * before pregnancy); the app says so beside the value. Information only: it never refers her.
 */
import { RANGES, inRange } from './schema'

export type BmiBand = 'under' | 'normal' | 'over' | 'obese'

export interface Bmi {
  value: number
  band: BmiBand
}

/** BMI rounded to one decimal, or null if either measurement is missing or out of range. */
export function bmiOf(weightKg: number | null, heightCm: number | null): Bmi | null {
  if (weightKg == null || heightCm == null) return null
  if (!inRange(weightKg, RANGES.weightKg) || !inRange(heightCm, RANGES.heightCm)) return null
  const m = heightCm / 100
  const value = Math.round((weightKg / (m * m)) * 10) / 10
  return { value, band: bandOf(value) }
}

export function bandOf(value: number): BmiBand {
  if (value < 18.5) return 'under'
  if (value < 23) return 'normal'
  if (value < 25) return 'over'
  return 'obese'
}

/** Where the value sits on a 14 to 34 scale, as a share from 0 to 1 (for the marker on the bar). */
export function bmiScale(value: number): number {
  return Math.min(1, Math.max(0, (value - 14) / 20))
}

/** Band edges on the same 14 to 34 scale, for drawing the coloured bar. */
export const BMI_EDGES = [18.5, 23, 25].map((v) => (v - 14) / 20)
