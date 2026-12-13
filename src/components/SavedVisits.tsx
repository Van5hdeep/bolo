import { useState } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import type { SavedVisit } from '../store/visits'
import type { VisitCheck } from '../domain/verify'
import { tx } from '../data/uiExtra'
import { fmtDay, visitGroups } from './visitRows'

interface Props {
  visits: SavedVisit[]
  /** the ANM's check of each visit, by visit id */
  checks?: Record<string, VisitCheck>
  lang: Lang
  onBack: () => void
  onSubmit: (ids: string[]) => void
  onDelete: (id: string) => void
}

/** A Delete button that asks once before removing the visit. */
function DeleteControl({ lang, onConfirm }: { lang: Lang; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button className="btn quiet danger-text" onClick={() => setAsking(true)}>
        {t(lang, 'ui.delete')}
      </button>
    )
  }
  return (
    <span className="delete-ask" role="group" aria-label={t(lang, 'ui.deleteAsk')}>
      <span className="delete-ask-text">{t(lang, 'ui.deleteAsk')}</span>
      <button className="btn danger" onClick={onConfirm}>
        {t(lang, 'ui.delete')}
      </button>
      <button className="btn" onClick={() => setAsking(false)}>
        {t(lang, 'ui.cancel')}
      </button>
    </span>
  )
}

export function SavedVisits({ visits, checks = {}, lang, onBack, onSubmit, onDelete }: Props) {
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
                  <th scope="col">
                    <span className="sr-only">{t(lang, 'ui.delete')}</span>
                  </th>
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
                      {checks[v.id]?.verified && <span className="flagpill ok">{tx(lang, 'chk.verified')}</span>}
                      {checks[v.id]?.sentBack && <span className="flagpill warn">{tx(lang, 'chk.sentBack', { note: checks[v.id]?.sentBack?.note ?? '' })}</span>}
                    </td>
                    <td className="r">
                      <DeleteControl
                        key={v.id}
                        lang={lang}
                        onConfirm={() => {
                          if (v.id === openId) setOpenId(null)
                          onDelete(v.id)
                        }}
                      />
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
              <div className="detail-delete">
                <DeleteControl
                  key={open.id}
                  lang={lang}
                  onConfirm={() => {
                    setOpenId(null)
                    onDelete(open.id)
                  }}
                />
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
