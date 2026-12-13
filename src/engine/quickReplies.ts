import { t } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { EngineState, Lang, Visit, Woman } from '../domain/types'

export interface QuickReply {
  /** what the button says */
  label: string
  /** what is sent to the engine, exactly as if she had said or typed it */
  text: string
}

const ORDINAL_TEXT: Record<'hi' | 'en', string[]> = {
  hi: ['पहला', 'दूसरा', 'तीसरा', 'चौथा'],
  en: ['first', 'second', 'third', 'fourth'],
}
const ordinal = (lang: Lang, i: number) => ORDINAL_TEXT[lang === 'hi' ? 'hi' : 'en'][i] ?? String(i + 1)

/**
 * One-tap answers for the question currently being asked. They go through the same
 * extractor and engine as typed or spoken input; nothing here bypasses the rules.
 * Words that the rule-based parser reads are sent in Hindi or English; other languages send
 * plain digits or yes/no, which every language path understands.
 */
export function quickReplies(s: EngineState): QuickReply[] {
  const { lang } = s
  const rule = lang === 'hi' ? 'hi' : 'en'
  const yesNo: QuickReply[] = [
    { label: t(lang, 'chip.yes'), text: t(rule, 'chip.yes') },
    { label: t(lang, 'chip.no'), text: t(rule, 'chip.no') },
  ]
  // a worry was just said: the danger signs first, each sending a phrase the rules already read (so the SOS offer follows as usual)
  if (s.triage) {
    const w = (hindi: string, english: string) => (rule === 'hi' ? hindi : english)
    return [
      { label: tx(lang, 'tri.bleeding'), text: w('खून आ रहा है', 'bleeding') },
      { label: tx(lang, 'tri.fits'), text: w('दौरे', 'fits') },
      { label: tx(lang, 'tri.fever'), text: w('बुखार है', 'fever') },
      { label: tx(lang, 'tri.fainted'), text: w('बेहोश हो गई', 'she fainted') },
      { label: tx(lang, 'tri.pain'), text: w('तेज पेट दर्द', 'severe stomach pain') },
      { label: tx(lang, 'tri.breath'), text: w('सांस फूल रही है', 'difficulty breathing') },
      { label: tx(lang, 'tri.baby'), text: w('बच्चा नहीं हिल रहा', 'baby not moving') },
      { label: tx(lang, 'tri.water'), text: w('पानी आ रहा है', 'water broke') },
    ]
  }
  switch (s.asking) {
    case 'confirm':
      return [] // she presses Save, or tells me what to change
    case 'recheck':
    case 'discard':
    case 'mismatch':
      return yesNo
    case 'otherAsha':
      return [
        { label: t(lang, 'chip.covering', { asha: s.otherAsha?.ashaName ?? '' }), text: rule === 'hi' ? 'उनकी जगह' : 'covering' },
        { label: t(lang, 'chip.differentWoman'), text: rule === 'hi' ? 'दूसरी महिला' : 'different woman' },
      ]
    case 'extra':
      return [{ label: t(lang, 'chip.nothingMore'), text: rule === 'hi' ? 'और कुछ नहीं' : 'nothing more' }]
    case 'hb':
      return [{ label: t(lang, 'chip.notDone'), text: t(rule, 'chip.no') }]
    case 'ttDoses':
      return [
        { label: t(lang, 'chip.none'), text: t(rule, 'chip.no') },
        { label: t(lang, 'chip.one'), text: '1' },
        { label: t(lang, 'chip.two'), text: '2' },
        { label: t(lang, 'chip.booster'), text: t(rule, 'chip.booster') },
      ]
    case 'ifaStatus':
      return [
        { label: t(lang, 'chip.has'), text: rule === 'hi' ? 'है' : 'have' },
        { label: t(lang, 'chip.finished'), text: t(rule, 'chip.finished') },
        { label: t(lang, 'chip.notGiven'), text: rule === 'hi' ? 'नहीं मिली' : 'not given' },
      ]
    case 'which':
      return s.candidates.map((c: Woman, i: number) => ({
        label: [c.name, c.ward != null ? `${t(lang, 'ui.ward')} ${c.ward}` : '', c.husbandName ?? ''].filter(Boolean).join(', '),
        text: ordinal(lang, i),
      }))
    default:
      return []
  }
}

/** Which record fields differ between two visits (used to flash what was just filled). */
export function changedFields(prev: Visit, next: Visit): string[] {
  const out: string[] = []
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const check = (key: string, ...pairs: Array<[unknown, unknown]>) => {
    if (pairs.some(([a, b]) => !same(a, b))) out.push(key)
  }
  check('woman', [prev.beneficiaryId, next.beneficiaryId], [prev.ancVisitNo, next.ancVisitNo])
  check('age', [prev.age, next.age])
  check('husband', [prev.husbandName, next.husbandName])
  check('mobile', [prev.mobile, next.mobile])
  check('lmp', [prev.lmpDate, next.lmpDate])
  check('gravida', [prev.gravida, next.gravida])
  check('para', [prev.para, next.para])
  check('caesarean', [prev.previousCaesarean, next.previousCaesarean])
  check('month', [prev.gestationMonth, next.gestationMonth])
  check('bp', [prev.bpSystolic, next.bpSystolic], [prev.bpDiastolic, next.bpDiastolic])
  check('pulse', [prev.pulse, next.pulse])
  check('weight', [prev.weightKg, next.weightKg])
  check('height', [prev.heightCm, next.heightCm])
  check('hb', [prev.hbTested, next.hbTested], [prev.hb, next.hb])
  check('urine', [prev.urineTest, next.urineTest])
  check('fetal', [prev.fetalMovement, next.fetalMovement])
  check('tt', [prev.ttDoses, next.ttDoses])
  check('ifa', [prev.ifaStatus, next.ifaStatus])
  check('calcium', [prev.calciumGiven, next.calciumGiven])
  check('symptoms', [prev.symptoms, next.symptoms])
  check('delivery', [prev.placeOfDelivery, next.placeOfDelivery])
  check('transport', [prev.transportArranged, next.transportArranged])
  check('benefit', [prev.benefitRegistered, next.benefitRegistered])
  check('counselling', [prev.counselling, next.counselling])
  check('referredTo', [prev.referredTo, next.referredTo])
  check('nextVisit', [prev.nextVisitDate, next.nextVisitDate])
  check('notes', [prev.notes, next.notes])
  return out
}
