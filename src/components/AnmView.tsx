import { useCallback, useEffect, useRef, useState } from 'react'
import { isRatableCase, starsText } from '../domain/rating'
import { reasonText, symptomText, t } from '../data/prompts'
import { fetchHealth } from '../voice/api'
import { ERROR_NOTICE } from '../voice/errors'
import { canRecord, createServerRecognizer } from '../voice/serverStt'
import { createRecognizer, sttSupported } from '../voice/stt'
import type { Recognizer, RecognizerHandlers, SpeechErrorKind } from '../voice/stt'
import { hasServerVoice } from '../engine/language'
import { MicButton } from './MicButton'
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

/** The rating already given for this case, from the messages (the case record itself is re-sent whole by the phone). */
function ratedOf(records: RegistryRecord[], caseId: string): { stars: number; comment: string | null } | null {
  for (const m of records) {
    const g = m.kind === 'message' ? (m.data.rating as { sosId?: string; stars?: number; comment?: string | null } | undefined) : undefined
    if (g && g.sosId === caseId && typeof g.stars === 'number') return { stars: g.stars, comment: g.comment ?? null }
  }
  return null
}

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/**
 * Rate the ASHA's care on a closed emergency, a few days after discharge. Its own component, keyed by the case, so a half-typed
 * comment survives the list refreshing every few seconds.
 */
function RateBlock({ caseId, user, lang, rated, onDone }: { caseId: string; user: DemoUser; lang: Lang; rated: { stars: number; comment: string | null } | null; onDone: () => void }) {
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  // speaking her words: the browser's own recogniser (typing, or Windows voice typing, always works too)
  const rec = useRef<Recognizer | null>(null)
  const [listening, setListening] = useState(false)
  const [micNote, setMicNote] = useState<string | null>(null)
  // our own voice server (Gnani) is tried first, like the chat: the browser's recogniser often fails in embedded browsers
  const [serverVoice, setServerVoice] = useState(false)
  useEffect(() => () => rec.current?.abort(), [])
  useEffect(() => {
    let live = true
    fetchHealth()
      .then((h) => live && setServerVoice(h.stt && canRecord() && hasServerVoice(lang)))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [lang])
  const micStart = () => {
    if (rec.current) return
    setMicNote(null)
    // 'auto': the voice server works out the language she speaks and writes it in that script (the screen's language is not hers)
    const handlers: RecognizerHandlers = {
      onInterim: () => {},
      // what she said is added to the box, and she can edit it before saving
      onResult: (res) => {
        const said = (res.text ?? '').trim()
        if (said) setComment((c) => (c.trim() ? `${c.trim()} ${said}` : said))
      },
      onError: (kind: SpeechErrorKind) => setMicNote(t(lang, ERROR_NOTICE[kind])),
      onEnd: () => {
        rec.current = null
        setListening(false)
      },
    }
    const r = (serverVoice ? createServerRecognizer('auto', [], handlers) : null) ?? createRecognizer(lang, handlers)
    if (!r) return
    rec.current = r
    setListening(true)
    r.start()
  }

  if (rated) {
    return (
      <div className="rate-block rated">
        <p>
          <b aria-label={tx(lang, 'anm.rate.stars', { n: rated.stars })}>{tx(lang, 'anm.rate.rated', { stars: starsText(rated.stars) })}</b>
        </p>
        {rated.comment && <blockquote className="rate-quote">“{rated.comment}”</blockquote>}
      </div>
    )
  }

  const save = async () => {
    setBusy(true)
    setError(false)
    try {
      const res = await fetch('/api/anm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anmId: user.id, action: 'rate', sosId: caseId, stars, comment: comment.trim() || undefined, lang }),
      })
      // 409: it was rated meanwhile (another screen): reload shows the rated view
      if (res.ok || res.status === 409) onDone()
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="rate-block"
      onSubmit={(e) => {
        e.preventDefault()
        if (stars > 0 && !busy) void save()
      }}
    >
      <p className="rate-title">{tx(lang, 'anm.rate.title')}</p>
      <p className="muted small">{tx(lang, 'anm.rate.hint')}</p>
      <div className="rate-stars" role="radiogroup" aria-label={tx(lang, 'anm.rate.title')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={tx(lang, 'anm.rate.stars', { n })} className={n <= stars ? 'on' : ''} onClick={() => setStars(n)}>
            {n <= stars ? '★' : '☆'}
          </button>
        ))}
      </div>
      <textarea
        rows={3}
        value={comment}
        maxLength={500}
        placeholder={tx(lang, 'anm.rate.comment')}
        aria-label={tx(lang, 'anm.rate.comment')}
        onChange={(e) => setComment(e.target.value)}
      />
      {(serverVoice || sttSupported()) && (
        <div className="rate-mic">
          <MicButton lang={lang} listening={listening} blocked={busy} onStart={micStart} onStop={() => rec.current?.stop()} onTooShort={() => setMicNote(t(lang, 'ui.holdHint'))} />
          {micNote && <p className="muted small">{micNote}</p>}
        </div>
      )}
      {error && (
        <p className="rate-error" role="alert">
          {tx(lang, 'anm.rate.error')}
        </p>
      )}
      <button type="submit" className="btn primary" disabled={stars === 0 || busy}>
        {tx(lang, 'anm.rate.save')}
      </button>
    </form>
  )
}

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
                {isRatableCase(d, r.ashaId) && (
                  <RateBlock
                    key={r.id}
                    caseId={r.id}
                    user={user}
                    lang={lang}
                    rated={ratedOf(records, r.id)}
                    onDone={() => void load()}
                  />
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
