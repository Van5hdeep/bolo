import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import { womanName } from '../engine/conversation'
import type { SavedVisit } from '../store/visits'

interface Props {
  visits: SavedVisit[]
  lang: Lang
  onBack: () => void
}

export function SavedVisits({ visits, lang, onBack }: Props) {
  return (
    <div className="screen">
      <div className="saved-head">
        <button className="link-btn" onClick={onBack}>
          ← {t(lang, 'ui.back')}
        </button>
        <h2>{t(lang, 'ui.savedVisits')}</h2>
      </div>
      {visits.length === 0 && <p className="empty">{t(lang, 'ui.noVisits')}</p>}
      <ul className="saved-list">
        {visits.map((v) => (
          <li key={v.id} className="card saved-item">
            <div className="saved-top">
              <strong>{womanName(v, lang)}</strong>
              {v.referral.needed ? (
                <span className="badge red">⚠ {t(lang, 'ui.referral')}</span>
              ) : (
                <span className="badge green">✓ {t(lang, 'ui.noReferral')}</span>
              )}
            </div>
            <div className="saved-meta">
              {v.visitDate} · {t(lang, 'ui.month')} {v.gestationMonth} · BP {v.bpSystolic}/{v.bpDiastolic}
              {v.hbTested && v.hb != null ? ` · Hb ${v.hb}` : ''}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
