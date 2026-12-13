import {
  counselText,
  deliveryText,
  fetalText,
  ifaText,
  reasonText,
  referredText,
  riskText,
  symptomText,
  t,
  ttText,
  urineText,
} from '../data/prompts'
import { bmiOf } from '../domain/bmi'
import { expectedDeliveryDate, weeksOfPregnancy } from '../domain/schema'
import type { Lang, Visit } from '../domain/types'
import { localeOf } from '../engine/language'

export interface Row {
  label: string
  value: string
}
export interface Group {
  title: string
  rows: Row[]
}

/** BMI and its band in words, or null. */
function bmiText(v: Visit, lang: Lang): string | null {
  const b = bmiOf(v.weightKg, v.heightCm)
  return b ? `${b.value} (${t(lang, `bmi.${b.band}`)})` : null
}

export function fmtDay(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
}

/** Every field the worker gave for a visit, grouped like the form. Empty fields are left out. */
export function visitGroups(v: Visit, lang: Lang): Group[] {
  const yn = (b: boolean) => t(lang, b ? 'ui.yes' : 'ui.no')
  const g = (title: string, rows: Array<Row | null>): Group => ({ title, rows: rows.filter((r): r is Row => r !== null) })
  const row = (label: string, value: string | number | null | undefined | false): Row | null =>
    value === null || value === undefined || value === false || value === '' ? null : { label, value: String(value) }

  const symptoms = v.symptoms.filter((s) => s !== 'none')
  const hb = v.hbTested === false ? t(lang, 'ui.notTested') : v.hb != null ? `${v.hb} g/dL` : null
  const out: Group[] = [
    g(t(lang, 'ui.secAbout'), [
      row(t(lang, 'ui.ward'), v.spokenWard),
      row(t(lang, 'ui.label.age'), v.age != null ? `${v.age} ${t(lang, 'ui.years')}` : null),
      row(t(lang, 'ui.label.husband'), v.husbandName),
      row(t(lang, 'ui.label.mobile'), v.mobile),
      row(t(lang, 'ui.label.lmp'), v.lmpDate ? `${fmtDay(v.lmpDate, lang)} (${t(lang, 'ui.weeks', { n: weeksOfPregnancy(v.lmpDate, v.visitDate) })})` : null),
      row(t(lang, 'ui.edd'), v.lmpDate ? fmtDay(expectedDeliveryDate(v.lmpDate), lang) : null),
      row(t(lang, 'ui.label.gravida'), v.gravida),
      row(t(lang, 'ui.label.para'), v.para),
      row(t(lang, 'ui.label.caesarean'), v.previousCaesarean != null ? yn(v.previousCaesarean) : null),
    ]),
    g(t(lang, 'ui.secChecks'), [
      row(t(lang, 'ui.label.month'), v.gestationMonth),
      row(t(lang, 'ui.label.bp'), v.bpSystolic != null ? `${v.bpSystolic}/${v.bpDiastolic} mmHg` : null),
      row(t(lang, 'ui.label.pulse'), v.pulse != null ? `${v.pulse}/min` : null),
      row(t(lang, 'ui.label.weight'), v.weightKg != null ? `${v.weightKg} kg` : null),
      row(t(lang, 'ui.label.height'), v.heightCm != null ? `${v.heightCm} cm` : null),
      row('BMI', bmiText(v, lang)),
      row(t(lang, 'ui.label.hb'), hb),
      row(t(lang, 'ui.label.urine'), v.urineTest ? urineText(lang, v.urineTest) : null),
      row(t(lang, 'ui.label.fetal'), v.fetalMovement ? fetalText(lang, v.fetalMovement) : null),
    ]),
    g(t(lang, 'ui.secCare'), [
      row(t(lang, 'ui.label.tt'), v.ttDoses ? ttText(lang, v.ttDoses) : null),
      row(t(lang, 'ui.label.ifa'), v.ifaStatus ? ifaText(lang, v.ifaStatus) : null),
      row(t(lang, 'ui.label.calcium'), v.calciumGiven != null ? yn(v.calciumGiven) : null),
    ]),
    g(t(lang, 'ui.secSymptoms'), [
      row(t(lang, 'ui.label.symptoms'), symptoms.length ? symptoms.map((s) => symptomText(lang, s)).join(', ') : v.symptoms.includes('none') ? symptomText(lang, 'none') : null),
    ]),
    g(t(lang, 'ui.secBirth'), [
      row(t(lang, 'ui.label.delivery'), v.placeOfDelivery ? deliveryText(lang, v.placeOfDelivery) : null),
      row(t(lang, 'ui.label.transport'), v.transportArranged != null ? yn(v.transportArranged) : null),
      row(t(lang, 'ui.label.benefit'), v.benefitRegistered != null ? yn(v.benefitRegistered) : null),
    ]),
    g(t(lang, 'ui.secFollowup'), [
      row(t(lang, 'ui.label.counselling'), v.counselling.length ? v.counselling.map((c) => counselText(lang, c)).join(', ') : null),
      row(t(lang, 'ui.referral'), v.referral.needed ? v.referral.reasons.map((r) => reasonText(lang, r)).join(', ') : null),
      row(t(lang, 'ui.label.referredTo'), v.referredTo ? referredText(lang, v.referredTo) : null),
      row(t(lang, 'ui.label.nextVisit'), v.nextVisitDate ? fmtDay(v.nextVisitDate, lang) : null),
      row(t(lang, 'ui.label.notes'), v.notes),
    ]),
  ]
  if (v.riskFactors.length) out[0].rows.push({ label: t(lang, 'ui.riskHigh'), value: v.riskFactors.map((r) => riskText(lang, r)).join(', ') })
  return out.filter((x) => x.rows.length > 0)
}
