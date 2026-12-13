import { reasonText, riskText, t } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { CheckSummary } from '../domain/verify'
import type { RatingSummary } from '../domain/rating'
import { NOW_CODES, TODAY_CODES } from '../domain/emergency'
import type { Stats } from '../domain/stats'
import type { Lang } from '../domain/types'
import { fmtDay } from './visitRows'

interface Props {
  stats: Stats
  lang: Lang
  onOpenSaved: () => void
  /** the ANM's check of her visits: this month's count, verified, and any sent back */
  checks?: CheckSummary
  /** the notes (a sent-back visit's note arrives there) */
  onOpenInbox?: () => void
  /** how the ANM rated her care after closed emergencies */
  rating?: RatingSummary
}

/** "Your care rating: ★ 4.5 from 3 families", and the newest comment in quotes. Nothing until she has a rating. */
function RatingLine({ rating, lang }: { rating?: RatingSummary; lang: Lang }) {
  if (!rating || rating.count === 0 || rating.average === null) return null
  const avg = rating.average.toFixed(1)
  return (
    <div className="check-lines rating-lines">
      <p className="check-line">{rating.count === 1 ? tx(lang, 'dash.rating.one', { avg }) : tx(lang, 'dash.rating', { avg, n: rating.count })}</p>
      {rating.latest?.comment && <blockquote className="rate-quote">“{rating.latest.comment}”</blockquote>}
    </div>
  )
}

/** "This month: n visits · v verified by ANM", and a line for any sent back. Shown even before she has saved a visit on this phone. */
function CheckLines({ checks, lang, onOpenInbox }: { checks?: CheckSummary; lang: Lang; onOpenInbox?: () => void }) {
  if (!checks || (checks.visits === 0 && checks.sentBack === 0)) return null
  return (
    <div className="check-lines">
      <p className="check-line">{tx(lang, 'dash.checked', { n: checks.visits, v: checks.verified })}</p>
      {checks.sentBack > 0 && (
        <button type="button" className="check-line sent-back" onClick={onOpenInbox}>
          ! {tx(lang, 'dash.sentBack', { n: checks.sentBack })}
        </button>
      )}
    </div>
  )
}

function Tile({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: 'danger' | 'warn' }) {
  return (
    <div className={`tile${tone ? ` ${tone}` : ''}`}>
      <p className="tile-label">{label}</p>
      <p className="tile-value">{value}</p>
      {sub && <p className="tile-sub">{sub}</p>}
    </div>
  )
}

const isReason = (code: string) => [...NOW_CODES, ...TODAY_CODES].some((c) => c === code)
const reasonOrRisk = (lang: Lang, code: string) => (isReason(code) ? reasonText(lang, code) : riskText(lang, code))

export function Dashboard({ stats, lang, onOpenSaved, checks, onOpenInbox, rating }: Props) {
  const { thisMonth: m } = stats
  const pct = stats.submissionRate == null ? 0 : Math.round(stats.submissionRate * 100)
  const maxDay = Math.max(1, ...stats.last7.map((d) => d.count))
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(`${lang}-IN`, { weekday: 'short' }).format(new Date(`${iso}T00:00:00`))

  if (stats.total === 0) {
    return (
      <section className="dashboard" aria-label={t(lang, 'ui.dash.title')}>
        <h1 className="saved-title">{t(lang, 'ui.dash.title')}</h1>
        <CheckLines checks={checks} lang={lang} onOpenInbox={onOpenInbox} />
        <RatingLine rating={rating} lang={lang} />
        <p className="saved-empty">{t(lang, 'ui.dash.empty')}</p>
      </section>
    )
  }

  return (
    <section className="dashboard" aria-label={t(lang, 'ui.dash.title')}>
      <header className="saved-head">
        <h1 className="saved-title">{t(lang, 'ui.dash.title')}</h1>
        <button className="btn" onClick={onOpenSaved}>
          {t(lang, 'ui.navSaved')}
        </button>
      </header>

      <CheckLines checks={checks} lang={lang} onOpenInbox={onOpenInbox} />
      <RatingLine rating={rating} lang={lang} />

      <h2 className="section-title">{t(lang, 'ui.dash.month')}</h2>
      <div className="tiles">
        <Tile label={t(lang, 'ui.dash.recorded')} value={m.recorded} />
        <Tile label={t(lang, 'ui.dash.submitted')} value={m.submitted} sub={t(lang, 'ui.dash.of', { n: m.submitted, m: m.recorded })} />
        <Tile label={t(lang, 'ui.dash.pending')} value={m.pending} tone={m.pending > 0 ? 'warn' : undefined} />
        <Tile label={t(lang, 'ui.dash.referrals')} value={m.referrals} tone={m.referrals > 0 ? 'danger' : undefined} />
      </div>

      <div className="rate">
        <div className="rate-head">
          <span>{t(lang, 'ui.dash.submissionRate')}</span>
          <b className="mono">{stats.submissionRate == null ? '—' : `${pct}%`}</b>
        </div>
        <div className="rate-bar" role="img" aria-label={`${pct}%`}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>

      <h2 className="section-title">{t(lang, 'ui.dash.women')}</h2>
      <div className="tiles">
        <Tile label={t(lang, 'ui.dash.women')} value={stats.women} />
        <Tile label={t(lang, 'ui.dash.highRisk')} value={stats.highRiskWomen} tone={stats.highRiskWomen > 0 ? 'danger' : undefined} />
        <Tile label={t(lang, 'ui.dash.fullAnc')} value={stats.fullAnc} sub={t(lang, 'ui.dash.of', { n: stats.fullAnc, m: stats.women })} />
        <Tile label={t(lang, 'ui.dash.firstTrimester')} value={stats.firstTrimester} sub={t(lang, 'ui.dash.of', { n: stats.firstTrimester, m: stats.women })} />
      </div>

      <div className="dash-cols">
        <div className="dash-col">
          <h2 className="section-title">{t(lang, 'ui.dash.last7')}</h2>
          <div className="week" role="img" aria-label={t(lang, 'ui.dash.last7')}>
            {stats.last7.map((d) => (
              <div key={d.date} className="week-day">
                <span className="week-count mono">{d.count || ''}</span>
                <i style={{ height: `${(d.count / maxDay) * 100}%` }} className={d.count ? 'on' : ''} />
                <span className="week-label">{dayLabel(d.date)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-col">
          <h2 className="section-title">{t(lang, 'ui.dash.attention')}</h2>
          {stats.attention.length === 0 ? (
            <p className="muted">{t(lang, 'ui.dash.nothing')}</p>
          ) : (
            <ul className="list">
              {stats.attention.map((a) => (
                <li key={a.womanId}>
                  <div className="list-main">
                    <b>{a.name}</b>
                    {a.ward != null && <span className="muted"> · {t(lang, 'ui.ward')} {a.ward}</span>}
                    {a.referral && <span className="flagpill danger">{t(lang, 'ui.referral')}</span>}
                  </div>
                  <p className="muted small">{a.reasons.map((r) => reasonOrRisk(lang, r)).join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="dash-col">
          <h2 className="section-title">{t(lang, 'ui.dash.followups')}</h2>
          {stats.followUps.length === 0 ? (
            <p className="muted">{t(lang, 'ui.dash.nothing')}</p>
          ) : (
            <ul className="list">
              {stats.followUps.map((f) => (
                <li key={f.womanId}>
                  <div className="list-main">
                    <b>{f.name}</b>
                    {f.ward != null && <span className="muted"> · {t(lang, 'ui.ward')} {f.ward}</span>}
                    {f.daysFromToday < 0 && <span className="flagpill warn">{t(lang, 'ui.dash.overdue')}</span>}
                  </div>
                  <p className="muted small">{fmtDay(f.date, lang)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
