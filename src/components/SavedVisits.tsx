import { useState } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import type { SavedVisit } from '../store/visits'
import { fmtDay, visitGroups } from './visitRows'

interface Props {
  visits: SavedVisit[]
  lang: Lang
  onBack: () => void
  onSubmit: (ids: string[]) => void
}

export function SavedVisits({ visits, lang, onBack, onSubmit }: Props) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = visits.find((v) => v.id === openId) ?? null
  const pending = visits.filter((v) => v.status === 'saved')

  return (
    <section className="saved" aria-label={t(lang, 'ui.savedVisits')}>
      <header className="saved-head">
        <h1 className="saved-title">{t(lang, 'ui.savedVisits')}</h1>
        <div className="saved-actions">
          {pending.length > 0 && (
            <button className="btn primary" onClick={() => onSubmit(pending.map((v) => v.id))}>
              {t(lang, 'ui.submitAll', { n: pending.length })}
            </button>
          )}
          <button className="btn" onClick={onBack}>
            {t(lang, 'ui.back')}
          </button>
        </div>
      </header>

      {visits.length === 0 ? (
        <p className="saved-empty">{t(lang, 'ui.noVisits')}</p>
      ) : (
        <div className={`saved-body${open ? ' with-detail' : ''}`}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t(lang, 'ui.col.woman')}</th>
                  <th scope="col">{t(lang, 'ui.col.date')}</th>
                  <th scope="col" className="r">
                    {t(lang, 'ui.col.visit')}
                  </th>
                  <th scope="col" className="r">
                    {t(lang, 'ui.col.bp')}
                  </th>
                  <th scope="col">{t(lang, 'ui.col.risk')}</th>
                  <th scope="col">{t(lang, 'ui.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => (
                  <tr key={v.id} className={v.id === openId ? 'selected' : ''}>
                    <th scope="row">
                      <button className="row-link" onClick={() => setOpenId(v.id === openId ? null : v.id)} aria-expanded={v.id === openId}>
                        {v.spokenName}
                        {v.spokenWard != null && <span className="muted"> · {t(lang, 'ui.ward')} {v.spokenWard}</span>}
                      </button>
                    </th>
                    <td>{fmtDay(v.visitDate, lang)}</td>
                    <td className="r mono">{v.ancVisitNo ?? ''}</td>
                    <td className="r mono">
                      {v.bpSystolic}/{v.bpDiastolic}
                    </td>
                    <td>
                      {v.referral.needed ? (
                        <span className="flagpill danger">{t(lang, 'ui.referral')}</span>
                      ) : v.highRisk ? (
                        <span className="flagpill warn">{t(lang, 'ui.riskHigh')}</span>
                      ) : (
                        <span className="muted">&mdash;</span>
                      )}
                    </td>
                    <td>
                      <span className={`statuspill ${v.status}`}>{t(lang, v.status === 'submitted' ? 'ui.status.submitted' : 'ui.status.saved')}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {open && (
            <aside className="detail" aria-label={t(lang, 'ui.detail')}>
              <div className="detail-head">
                <div>
                  <h2 className="detail-name">{open.spokenName}</h2>
                  <p className="muted">
                    {fmtDay(open.visitDate, lang)}
                    {open.ancVisitNo != null && <> · {t(lang, 'ui.visitNo', { n: open.ancVisitNo })}</>}
                  </p>
                </div>
                <button className="btn quiet" onClick={() => setOpenId(null)}>
                  {t(lang, 'ui.close')}
                </button>
              </div>
              <div className="detail-status">
                <span className={`statuspill ${open.status}`}>{t(lang, open.status === 'submitted' ? 'ui.status.submitted' : 'ui.status.saved')}</span>
                {open.status === 'submitted' && open.submittedAt ? (
                  <span className="muted">{t(lang, 'ui.submittedOn', { date: fmtDay(open.submittedAt.slice(0, 10), lang) })}</span>
                ) : (
                  <button className="btn primary" onClick={() => onSubmit([open.id])}>
                    {t(lang, 'ui.submit')}
                  </button>
                )}
              </div>
              {visitGroups(open, lang).map((g) => (
                <section key={g.title} className="detail-group">
                  <h3 className="section-title">{g.title}</h3>
                  <dl className="detail-rows">
                    {g.rows.map((r) => (
                      <div key={r.label} className="detail-row">
                        <dt>{r.label}</dt>
                        <dd>{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </aside>
          )}
        </div>
      )}

      <p className="local-note">{t(lang, 'ui.localNote')}</p>
    </section>
  )
}
