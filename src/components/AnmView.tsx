import { useCallback, useEffect, useState } from 'react'
import { reasonText, symptomText } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { DemoUser } from '../data/demoUsers'
import { userById } from '../data/demoUsers'
import type { Lang, Symptom } from '../domain/types'
import { AnmWomen } from './AnmWomen'
import type { RegistryRecord } from './AnmWomen'
import { Logo } from './Logo'
import { facilityLabel, outcomeLabel, stepLabel } from './SosCard'
import { arrivalTone, minutesBetween, SOS_STEPS } from '../domain/emergency'
import type { Facility, Outcome } from '../domain/emergency'

const EVERY_MS = 3000

const time = (iso: string | null | undefined, lang: Lang) =>
  iso ? new Date(iso).toLocaleString(`${lang}-IN`, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'

/** A danger-rule reason or symptom code in words; the code itself if it has no text. */
function signText(lang: Lang, code: string): string {
  try {
    return reasonText(lang, code)
  } catch {
    try {
      return symptomText(lang, code as Symptom)
    } catch {
      return code.replace(/_/g, ' ')
    }
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/**
 * The ANM's side: emergencies first, then every visit her ASHAs' phones have sent.
 * Reads only from the server, never from this browser's own storage.
 */
export function AnmView({ user, lang, onLogout }: { user: DemoUser; lang: Lang; onLogout: () => void }) {
  const [records, setRecords] = useState<RegistryRecord[]>([])
  const [backend, setBackend] = useState<'file' | 'supabase' | null>(null)
  const [down, setDown] = useState(false)
  /** when a load last worked; null until one has, so an empty page is not mistaken for "showing the last copy" */
  const [lastGood, setLastGood] = useState<Date | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/registry?anm=${encodeURIComponent(user.id)}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { backend: 'file' | 'supabase'; records: RegistryRecord[] }
      setRecords(data.records)
      setBackend(data.backend)
      setDown(false)
      setLastGood(new Date())
    } catch {
      setDown(true)
    }
  }, [user.id])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), EVERY_MS)
    return () => clearInterval(timer)
  }, [load])

  const ack = async (id: string) => {
    try {
      await fetch('/api/sos/ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, by: user.id }) })
    } finally {
      void load()
    }
  }

  const sos = records
    .filter((r) => r.kind === 'sos')
    .sort((a, b) => Number(Boolean(a.data.closedAt)) - Number(Boolean(b.data.closedAt)) || Number(Boolean(a.ackAt)) - Number(Boolean(b.ackAt)) || b.receivedAt.localeCompare(a.receivedAt))

  return (
    <div className="anm" lang={lang}>
      <header className="anm-head">
        <Logo />
        <div className="anm-titles">
          <h1>{tx(lang, 'anm.title')}</h1>
          <p className="muted">
            {user.name} · {tx(lang, 'anm.subtitle', { place: user.subCentre })}
          </p>
        </div>
        <div className="anm-head-end">
          {backend && <span className="anm-backend">{tx(lang, backend === 'supabase' ? 'anm.backend.supabase' : 'anm.backend.file')}</span>}
          <button type="button" className="btn quiet" onClick={onLogout}>
            {tx(lang, 'session.logout')}
          </button>
        </div>
      </header>

      {down && (
        <p className="anm-down" role="status">
          <span aria-hidden="true">!</span>{' '}
          {lastGood
            ? `${tx(lang, 'anm.unreachable')} (${tx(lang, 'anm.lastUpdate', { time: lastGood.toLocaleTimeString(`${lang}-IN`, { hour: '2-digit', minute: '2-digit', hour12: false }) })})`
            : tx(lang, 'anm.unreachableYet')}
        </p>
      )}

      <section className="anm-section" aria-labelledby="anm-sos">
        <h2 id="anm-sos">{tx(lang, 'anm.sos')}</h2>
        {sos.length === 0 && <p className="muted">{tx(lang, 'anm.noSos')}</p>}
        <div className="anm-sos-list">
          {sos.map((r) => {
            const d = r.data
            const signs = Array.isArray(d.signs) ? (d.signs as string[]) : []
            const steps = (d.steps ?? {}) as Record<string, string>
            const asha = userById(r.ashaId ?? '')
            return (
              <article key={r.id} className={`sos-card${r.ackAt ? ' acked' : ''}${d.closedAt ? ' closed' : ''}`}>
                <header>
                  <span className="sos-flag" aria-hidden="true">
                    SOS
                  </span>
                  <strong>{text(d.womanName) ?? '—'}</strong>
                  {d.level === 'today' && <span className="pill warn">{tx(lang, 'sos.level.today')}</span>}
                  {num(d.ward) !== null && <span> · ward {num(d.ward)}</span>}
                  {num(d.gestationMonth) !== null && <span> · month {num(d.gestationMonth)}</span>}
                </header>
                <p className="sos-signs">{signs.map((s) => signText(lang, s)).join(', ') || '—'}</p>
                <p className="sos-vitals">
                  {text(d.bp) && <span>BP {text(d.bp)}</span>}
                  {num(d.hb) !== null && <span>Hb {num(d.hb)}</span>}
                  <span>
                    {tx(lang, 'anm.col.asha')}: {asha?.name ?? r.ashaId}
                  </span>
                  <span>{time(text(d.createdAt), lang)}</span>
                </p>
                <ol className="sos-steps">
                  {SOS_STEPS.map((s) => (
                    <li key={s} className={steps[s] ? 'done' : ''}>
                      {stepLabel(lang, s)}
                      {s === 'called' && text(d.called) && text(d.called) !== 'other' && ` (${text(d.called)})`}
                      {s === 'reached' && text(d.facility) && ` (${facilityLabel(lang, text(d.facility) as Facility)})`}
                      {steps[s] && <span className="muted"> {time(steps[s], lang)}</span>}
                    </li>
                  ))}
                </ol>
                {(() => {
                  // time from the call to help arriving, against the national target
                  const took = minutesBetween(steps.called, steps.arrived)
                  if (took !== null) return <p className={`sos-arrival ${arrivalTone(took)}`}>{tx(lang, 'anm.arrived', { n: took })}</p>
                  const waiting = !d.closedAt && steps.called ? minutesBetween(steps.called, new Date().toISOString()) : null
                  return waiting !== null ? <p className="sos-arrival wait">{tx(lang, 'anm.waiting', { n: waiting })}</p> : null
                })()}
                {text(d.outcome) && (
                  <p className="sos-outcome">
                    ✓ {tx(lang, 'sos.outcome', { outcome: outcomeLabel(lang, text(d.outcome) as Outcome) })}
                    {text(d.closedAt) && <span className="muted"> · {tx(lang, 'sos.closedLabel')} {time(text(d.closedAt), lang)}</span>}
                  </p>
                )}
                {r.ackAt ? (
                  <p className="sos-acked">✓ {tx(lang, 'anm.acked', { time: time(r.ackAt, lang) })}</p>
                ) : (
                  <button type="button" className="btn danger" onClick={() => void ack(r.id)}>
                    {tx(lang, 'anm.ack')}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <AnmWomen records={records} user={user} lang={lang} onChange={() => void load()} />
    </div>
  )
}
