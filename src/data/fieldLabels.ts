/** The label for each field that a visit check can name. */
import type { PromptKey } from './prompts'

export const FIELD_LABEL: Record<string, PromptKey> = {
  gestationMonth: 'ui.label.month',
  ttDoses: 'ui.label.tt',
  age: 'ui.label.age',
  heightCm: 'ui.label.height',
  weightKg: 'ui.label.weight',
  hb: 'ui.label.hb',
  bp: 'ui.label.bp',
  lmpDate: 'ui.label.lmp',
  gravida: 'ui.label.gravida',
  para: 'ui.label.para',
  previousCaesarean: 'ui.label.caesarean',
  husbandName: 'ui.label.husband',
}
