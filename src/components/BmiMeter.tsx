import { t } from '../data/prompts'
import { BMI_EDGES, bmiOf, bmiScale } from '../domain/bmi'
import type { Lang } from '../domain/types'

interface Props {
  weightKg: number | null
  heightCm: number | null
  gestationMonth: number | null
  lang: Lang
}

const ICON = { under: '▼', normal: '✓', over: '▲', obese: '!' } as const

/**
 * BMI beside the weight: the value, its band in words with an icon (never colour alone), and a
 * bar with the four bands and a marker. Asks for her height if only the weight is known.
 */
export function BmiMeter({ weightKg, heightCm, gestationMonth, lang }: Props) {
  if (weightKg == null) return null
  const bmi = bmiOf(weightKg, heightCm)
  if (!bmi) return <p className="bmi-missing">{t(lang, 'bmi.needsHeight')}</p>
  const [a, b, c] = BMI_EDGES.map((e) => `${e * 100}%`)
  return (
    <div className={`bmi bmi-${bmi.band}`}>
      <div className="bmi-line">
        <span className="bmi-chip">
          <span aria-hidden="true">{ICON[bmi.band]}</span> BMI {bmi.value} · {t(lang, `bmi.${bmi.band}`)}
        </span>
      </div>
      <div className="bmi-bar" aria-hidden="true" style={{ ['--a' as string]: a, ['--b' as string]: b, ['--c' as string]: c }}>
        <span className="bmi-marker" style={{ left: `${bmiScale(bmi.value) * 100}%` }} />
      </div>
      <div className="bmi-ticks" aria-hidden="true">
        <span style={{ left: a }}>18.5</span>
        <span style={{ left: b }}>23</span>
        <span style={{ left: c }}>25</span>
      </div>
      {gestationMonth != null && gestationMonth > 3 && <p className="bmi-note">{t(lang, 'bmi.pregnancyNote')}</p>}
    </div>
  )
}
