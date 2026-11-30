import { t } from '../data/prompts'
import type { Lang, Visit } from '../domain/types'
import { beneficiaryOf, womanName } from '../engine/conversation'

interface Props {
  visit: Visit
  lang: Lang
  onChange: () => void
}

export function BeneficiaryChip({ visit, lang, onChange }: Props) {
  const b = beneficiaryOf(visit)
  const isNew = visit.beneficiaryId?.startsWith('new:')
  const name = womanName(visit, lang)
  const ward = b?.ward ?? visit.spokenWard

  return (
    <div className={`chip ${visit.beneficiaryId ? 'ok' : 'needed'}`}>
      <span className="chip-name">
        {visit.beneficiaryId ? (
          <>
            {name}
            {ward != null && <> · {lang === 'hi' ? 'वार्ड' : 'Ward'} {ward}</>}
            {isNew && <> · {lang === 'hi' ? 'नई' : 'new'}</>}
          </>
        ) : (
          t(lang, 'ui.noWoman')
        )}
      </span>
      {visit.beneficiaryId && (
        <button className="link-btn" onClick={onChange}>
          [{t(lang, 'ui.change')}]
        </button>
      )}
    </div>
  )
}
