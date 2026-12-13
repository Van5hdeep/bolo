/**
 * Which symptom wins when the same sentence is read two ways: the worse form replaces the milder one.
 * Only `import type` here (the domain and the engine both use it).
 */
import type { Symptom } from './types'

export const SUPPRESS: Array<[Symptom, Symptom[]]> = [
  ['abdominal_pain', ['abdominal_pain_mild']],
  ['high_fever', ['fever']],
  ['severe_vomiting', ['vomiting']],
  // "chakkar aa ke gir gayi" is a faint, not a dizzy spell and a fall
  ['fainting', ['dizziness', 'fall_injury']],
  ['jaundice', ['looks_anaemic']],
]

/** The list without any symptom that a worse one in the same list already covers. */
export function suppressMilder<T extends Symptom>(list: T[]): T[] {
  const gone = new Set<Symptom>()
  for (const [worse, milder] of SUPPRESS) if (list.includes(worse as T)) for (const m of milder) gone.add(m)
  return list.filter((s) => !gone.has(s))
}
