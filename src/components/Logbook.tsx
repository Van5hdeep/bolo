import { useMemo, useState } from 'react'
import { userById } from '../data/demoUsers'
import { reasonText, riskText, t } from '../data/prompts'
import { tx } from '../data/uiExtra'
import { bmiOf } from '../domain/bmi'
import { SOS_STEPS } from '../domain/emergency'
import { filterCounts, filterRows, logbookRows, timelineFor } from '../domain/logbook'
import type { LogFilter, LogRow, TimelineItem } from '../domain/logbook'
import { expectedDeliveryDate } from '../domain/schema'
import type { Lang, Woman } from '../domain/types'
import { localeOf } from '../engine/language'
import type { AnmNote, SharedWoman } from '../store/shared'
import type { SosEvent } from '../store/sos'
import type { SavedVisit } from '../store/visits'
import type { VisitCheck } from '../domain/verify'
import { starsText } from '../domain/rating'
import { facilityLabel, outcomeLabel, stepLabel } from './SosCard'
import { fmtDay } from './visitRows'

interface Props {
  lang: Lang
  /** the logged-in ASHA's id */
  me: string | null
  register: Woman[]
  visits: SavedVisit[]
  sos: SosEvent[]
  notes: AnmNote[]
  shared: SharedWoman[]
  /** the ANM's check of each visit, by visit id */
  checks?: Record<string, VisitCheck>
  /** start a visit with this woman already chosen */
  onNewVisit: (w: Woman) => void
}

const FILTERS: LogFilter[] = ['all', 'high', 'emergency', 'due']
const CHIPS = ['high', 'emergency', 'note', 'due'] as const

const clock = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit', hour12: false })
const dayTime = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(localeOf(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

function ago(lang: Lang, days: number | null): string {
  if (days == null) return tx(lang, 'log.never')
  if (days <= 0) return tx(lang, 'log.today')
  if (days === 1) return tx(lang, 'log.yesterday')
  return tx(lang, 'log.daysAgo', { n: days })
}

function Chips({ row, lang }: { row: LogRow; lang: Lang }) {
  return (
    <span className="log-chips">
      {CHIPS.filter((c) => row[c]).map((c) => (
        <span key={c} className={`log-chip ${c}`}>
          {tx(lang, `log.chip.${c}`)}
        </span>
      ))}
    </span>
  )
}

function VisitItem({ item, lang, check }: { item: Extract<TimelineItem, { type: 'visit' }>; lang: Lang; check?: VisitCheck }) {
  const v = item.visit
  const who = item.byMe ? tx(lang, 'log.byYou') : (userById(item.ashaId ?? '')?.name ?? item.ashaId ?? '')
  const bmi = bmiOf(typeof v.weightKg === 'number' ? v.weightKg : null, typeof v.heightCm === 'number' ? v.heightCm : null)
  const signs = [...(v.referral?.reasons ?? []).map((c) => reasonText(lang, c)), ...(v.riskFactors ?? []).map((c) => riskText(lang, c))]
  const facts: [string, string][] = []
  if (v.bpSystolic != null && v.bpDiastolic != null) facts.push([t(lang, 'ui.label.bp'), `${v.bpSystolic}/${v.bpDiastolic}`])
  if (v.hbTested && v.hb != null) facts.push([t(lang, 'ui.label.hb'), `${v.hb} g/dL`])
  if (v.weightKg != null) facts.push([t(lang, 'ui.label.weight'), `${v.weightKg} kg${bmi ? ` · BMI ${bmi.value} (${t(lang, `bmi.${bmi.band}`)})` : ''}`])
  return (
    <li className="log-item visit">
      <p className="log-item-head">
        <b>{tx(lang, 'log.visit')}</b> · {v.visitDate ? fmtDay(v.visitDate, lang) : ''} · {who}
        {v.gestationMonth != null && <span className="muted"> · {tx(lang, 'log.month', { n: v.gestationMonth })}</span>}
      </p>
      {facts.length > 0 && (
        <p className="log-facts">
          {facts.map(([k, val]) => (
            <span key={k}>
              {k}: <b>{val}</b>
            </span>
          ))}
        </p>
      )}
      {check?.verified && <p className="log-check ok">{tx(lang, 'chk.verified')}</p>}
      {check?.sentBack && <p className="log-check back">{tx(lang, 'chk.sentBack', { note: check.sentBack.note })}</p>}
      {signs.length > 0 && (
        <p className="log-signs">
          <b>{tx(lang, 'log.signs')}:</b> {signs.join(', ')}
        </p>
      )}
    </li>
  )
}

function SosItem({ s, lang }: { s: SosEvent; lang: Lang }) {
  const done = SOS_STEPS.filter((x) => s.steps[x])
  return (
    <li className="log-item sos">
      <p className="log-item-head">
        <b>{tx(lang, 'log.emergency')}</b> · {dayTime(s.createdAt, lang)} · {tx(lang, s.level === 'now' ? 'sos.level.now' : 'sos.level.today')}
      </p>
      {s.signs.length > 0 && <p className="log-signs">{s.signs.map((c) => reasonText(lang, c)).join(', ')}</p>}
      {done.length > 0 && (
        <ul className="log-steps">
          {done.map((x) => (
            <li key={x}>
              {stepLabel(lang, x)} · {clock(s.steps[x] as string, lang)}
            </li>
          ))}
        </ul>
      )}
      <p className="log-facts">
        {s.called && <span>{tx(lang, 'sos.calledNumber', { n: s.called })}</span>}
        {s.facility && <span>{tx(lang, 'sos.atFacility', { facility: facilityLabel(lang, s.facility) })}</span>}
        {s.outcome && <b>{tx(lang, 'sos.outcome', { outcome: outcomeLabel(lang, s.outcome) })}</b>}
        {s.closedAt ? <span>{tx(lang, 'sos.closedLabel')}</span> : null}
      </p>
    </li>
  )
}

const REPLY_KEY = { right: 'inbox.right', recheck: 'inbox.recheck', different: 'inbox.different' } as const

function NoteItem({ n, lang }: { n: AnmNote; lang: Lang }) {
  // a rating shows its stars and the ANM's own words (the stored text is only a one-language fallback)
  if (n.rating) {
    return (
      <li className="log-item note">
        <p className="log-item-head">
          <b>{tx(lang, 'inbox.rating.title')}</b> · {dayTime(n.createdAt, lang)}
        </p>
        <p className="rating-stars" role="img" aria-label={tx(lang, 'anm.rate.stars', { n: n.rating.stars })}>
          {starsText(n.rating.stars)}
        </p>
        {n.rating.comment && <blockquote className="rate-quote">“{n.rating.comment}”</blockquote>}
      </li>
    )
  }
  return (
    <li className="log-item note">
      <p className="log-item-head">
        <b>{tx(lang, 'log.anmNote')}</b> · {dayTime(n.createdAt, lang)}
      </p>
      <p>{n.text}</p>
      {n.reply && (
        <p className="muted">
          {tx(lang, 'inbox.youReplied')}: {tx(lang, REPLY_KEY[n.reply.code])}
        </p>
      )}
    </li>
  )
}

export function Logbook({ lang, me, register, visits, sos, notes, shared, checks = {}, onNewVisit }: Props) {
  const [filter, setFilter] = useState<LogFilter>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const rows = useMemo(() => logbookRows(register, visits, sos, notes), [register, visits, sos, notes])
  const counts = filterCounts(rows)
  const shown = filterRows(rows, filter)
  const woman = openId ? register.find((w) => w.id === openId) : undefined

  if (woman) {
    const row = rows.find((r) => r.womanId === woman.id)
    const timeline = timelineFor(woman.id, me, visits, shared.find((s) => s.id === woman.id), sos, notes)
    const details: [string, string][] = []
    if (woman.age != null) details.push([t(lang, 'ui.label.age'), `${woman.age} ${t(lang, 'ui.years')}`])
    if (woman.heightCm != null) details.push([t(lang, 'ui.label.height'), `${woman.heightCm} cm`])
    if (woman.lmpDate) {
      details.push([t(lang, 'ui.label.lmp'), fmtDay(woman.lmpDate, lang)])
      details.push([t(lang, 'ui.edd'), fmtDay(expectedDeliveryDate(woman.lmpDate), lang)])
    }
    if (woman.rchId) details.push([tx(lang, 'log.rch'), woman.rchId])
    return (
      <section className="logbook" aria-label={woman.name}>
        <header className="saved-head">
          <button className="btn log-back" onClick={() => setOpenId(null)}>
            ‹ {tx(lang, 'log.back')}
          </button>
          <button className="btn primary log-new" onClick={() => onNewVisit(woman)}>
            {tx(lang, 'log.newVisit')}
          </button>
        </header>
        <h1 className="saved-title">{woman.name}</h1>
        <p className="muted log-sub">
          {woman.ward != null && `${t(lang, 'ui.ward')} ${woman.ward} · `}
          {row && ago(lang, row.daysAgo)}
          {row && !row.mine && row.ashaName && ` · ${tx(lang, 'log.asha', { name: row.ashaName })}`}
        </p>
        {row && <Chips row={row} lang={lang} />}
        {details.length > 0 && (
          <>
            <h2 className="section-title">{tx(lang, 'log.details')}</h2>
            <dl className="log-details">
              {details.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <h2 className="section-title">{tx(lang, 'log.history')}</h2>
        {timeline.length === 0 && <p className="muted">{tx(lang, 'log.noHistory')}</p>}
        <ol className="log-timeline">
          {timeline.map((it) =>
            it.type === 'visit' ? (
              <VisitItem key={`v${it.at}${it.ashaId}`} item={it} lang={lang} check={typeof it.visit.id === 'string' ? checks[it.visit.id] : undefined} />
            ) : it.type === 'sos' ? (
              <SosItem key={it.sos.id} s={it.sos} lang={lang} />
            ) : (
              <NoteItem key={it.note.id} n={it.note} lang={lang} />
            ),
          )}
        </ol>
      </section>
    )
  }

  return (
    <section className="logbook" aria-label={tx(lang, 'log.title')}>
      <h1 className="saved-title">{tx(lang, 'log.title')}</h1>
      <div className="log-filters" role="group">
        {FILTERS.map((f) => (
          <button key={f} type="button" className={`log-filter${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {tx(lang, `log.f.${f}`)} <span className="count">{counts[f]}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 && <p className="saved-empty">{tx(lang, 'log.empty')}</p>}
      {rows.length > 0 && shown.length === 0 && <p className="muted">{tx(lang, 'log.emptyFilter')}</p>}
      <ul className="log-list">
        {shown.map((r) => (
          <li key={r.womanId}>
            <button type="button" className="log-row" onClick={() => setOpenId(r.womanId)}>
              <span className="log-row-main">
                <b className="log-name">{r.name}</b>
                <span className="muted">
                  {[r.month != null ? tx(lang, 'log.month', { n: r.month }) : null, ago(lang, r.daysAgo), !r.mine && r.ashaName ? tx(lang, 'log.asha', { name: r.ashaName }) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <Chips row={r} lang={lang} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
