import { ifaText, t, ttText } from '../data/prompts'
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
    <section className="saved" aria-label={t(lang, 'ui.savedVisits')}>
      <header className="saved-head">
        <h1 className="saved-title">{t(lang, 'ui.savedVisits')}</h1>
        <button className="btn" onClick={onBack}>
          {t(lang, 'ui.back')}
        </button>
      </header>

      {visits.length === 0 ? (
        <p className="saved-empty">{t(lang, 'ui.noVisits')}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t(lang, 'ui.col.woman')}</th>
                <th scope="col">{t(lang, 'ui.col.date')}</th>
                <th scope="col" className="r">
                  {t(lang, 'ui.col.month')}
                </th>
                <th scope="col" className="r">
                  {t(lang, 'ui.col.bp')}
                </th>
                <th scope="col" className="r">
                  {t(lang, 'ui.col.hb')}
                </th>
                <th scope="col">{t(lang, 'ui.col.tt')}</th>
                <th scope="col">{t(lang, 'ui.col.ifa')}</th>
                <th scope="col">{t(lang, 'ui.col.referral')}</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => (
                <tr key={v.id}>
                  <th scope="row">{womanName(v, lang)}</th>
                  <td>{v.visitDate}</td>
                  <td className="r mono">{v.gestationMonth}</td>
                  <td className="r mono">
                    {v.bpSystolic}/{v.bpDiastolic}
                  </td>
                  <td className="r mono">{v.hbTested ? (v.hb ?? '') : t(lang, 'ui.notTested')}</td>
                  <td>{v.ttDoses ? ttText(lang, v.ttDoses) : ''}</td>
                  <td>{v.ifaStatus ? ifaText(lang, v.ifaStatus) : ''}</td>
                  <td>
                    {v.referral.needed ? (
                      <span className="flagpill danger">{t(lang, 'ui.referral')}</span>
                    ) : (
                      <span className="muted">{t(lang, 'ui.noReferral')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
