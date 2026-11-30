import { t } from '../data/prompts'
import type { Beneficiary, EngineState, Lang, Visit } from '../domain/types'

export interface QuickReply {
  /** what the button says */
  label: string
  /** what is sent to the engine, exactly as if she had said or typed it */
  text: string
}

const ORDINAL_TEXT: Record<Lang, string[]> = {
  hi: ['पहला', 'दूसरा', 'तीसरा', 'चौथा'],
  en: ['first', 'second', 'third', 'fourth'],
}

/**
 * One-tap answers for the question currently being asked. They go through the same
 * extractor and engine as typed or spoken input; nothing here bypasses the rules.
 */
export function quickReplies(s: EngineState): QuickReply[] {
  const { lang } = s
  const yesNo: QuickReply[] = [
    { label: t(lang, 'chip.yes'), text: t(lang, 'chip.yes') },
    { label: t(lang, 'chip.no'), text: t(lang, 'chip.no') },
  ]
  switch (s.asking) {
    case 'confirm':
    case 'recheck':
    case 'newWoman':
    case 'discard':
      return yesNo
    case 'hb':
      return [{ label: t(lang, 'chip.notDone'), text: t(lang, 'chip.no') }]
    case 'ttDoses':
      return [
        { label: t(lang, 'chip.none'), text: t(lang, 'chip.no') },
        { label: t(lang, 'chip.one'), text: '1' },
        { label: t(lang, 'chip.two'), text: '2' },
        { label: t(lang, 'chip.booster'), text: t(lang, 'chip.booster') },
      ]
    case 'ifaStatus':
      return [
        { label: t(lang, 'chip.has'), text: lang === 'hi' ? 'है' : 'have' },
        { label: t(lang, 'chip.finished'), text: t(lang, 'chip.finished') },
        { label: t(lang, 'chip.notGiven'), text: lang === 'hi' ? 'नहीं मिली' : 'not given' },
      ]
    case 'which':
      return s.candidates.map((c: Beneficiary, i: number) => ({
        label: `${lang === 'hi' ? c.nameHi : c.name}, ${t(lang, 'ui.ward')} ${c.ward}`,
        text: ORDINAL_TEXT[lang][i] ?? String(i + 1),
      }))
    default:
      return []
  }
}

/** Which record fields differ between two visits (used to flash what was just filled). */
export function changedFields(prev: Visit, next: Visit): string[] {
  const out: string[] = []
  if (prev.beneficiaryId !== next.beneficiaryId) out.push('woman')
  if (prev.gestationMonth !== next.gestationMonth) out.push('month')
  if (prev.bpSystolic !== next.bpSystolic || prev.bpDiastolic !== next.bpDiastolic) out.push('bp')
  if (prev.hbTested !== next.hbTested || prev.hb !== next.hb) out.push('hb')
  if (prev.ttDoses !== next.ttDoses) out.push('tt')
  if (prev.ifaStatus !== next.ifaStatus) out.push('ifa')
  if (prev.weightKg !== next.weightKg) out.push('weight')
  if (prev.symptoms.join() !== next.symptoms.join()) out.push('symptoms')
  if (prev.notes !== next.notes) out.push('notes')
  return out
}
