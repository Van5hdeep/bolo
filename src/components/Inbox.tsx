import { useEffect, useState } from 'react'
import { tx } from '../data/uiExtra'
import { t } from '../data/prompts'
import { FIELD_LABEL } from '../data/fieldLabels'
import { userById } from '../data/demoUsers'
import type { Lang } from '../domain/types'
import { listNotes, markNotesRead, onSharedChange, replyToNote, unreadCount } from '../store/shared'
import type { AnmNote, ReplyCode } from '../store/shared'
import { starsText } from '../domain/rating'
import { syncNow } from '../store/sync'

const REPLIES: { code: ReplyCode; key: 'inbox.right' | 'inbox.recheck' | 'inbox.different'; icon: string }[] = [
  { code: 'right', key: 'inbox.right', icon: '✓' },
  { code: 'recheck', key: 'inbox.recheck', icon: '↻' },
  { code: 'different', key: 'inbox.different', icon: '≠' },
]

/** The bell in the top bar: a count of notes she has not read or answered. */
export function Bell({ lang, onOpen }: { lang: Lang; onOpen: () => void }) {
  const [n, setN] = useState(unreadCount)
  useEffect(() => onSharedChange(() => setN(unreadCount())), [])
  return (
    <button type="button" className={`bell${n ? ' has' : ''}`} onClick={onOpen} aria-label={tx(lang, 'inbox.bell', { n })} title={tx(lang, 'inbox.bell', { n })}>
      <span aria-hidden="true">🔔</span>
      {n > 0 && <span className="bell-count">{n}</span>}
    </button>
  )
}

/**
 * "Your ANM rated your care": stars and the ANM's own words, in quotes. Built from the rating itself and labelled in the ASHA's
 * language (the note's stored text is only a fallback line). No reply buttons.
 */
function RatingCard({ n, lang, when }: { n: AnmNote; lang: Lang; when: (iso: string) => string }) {
  const rating = n.rating
  if (!rating) return null
  return (
    <article className="note rating-note">
      <header>
        <strong>{tx(lang, 'inbox.rating.title')}</strong>
      </header>
      <p className="muted">
        {n.womanName ?? '—'} · {userById(n.fromId)?.name ?? n.fromId} (ANM) · {when(n.createdAt)}
      </p>
      <p className="rating-stars" role="img" aria-label={tx(lang, 'anm.rate.stars', { n: rating.stars })}>
        {starsText(rating.stars)}
      </p>
      {rating.comment && <blockquote className="rate-quote">“{rating.comment}”</blockquote>}
    </article>
  )
}

/** Notes from the ANM, newest first, each answered with one tap. */
export function Inbox({ lang, onBack }: { lang: Lang; onBack: () => void }) {
  const [notes, setNotes] = useState(listNotes)
  useEffect(() => onSharedChange(() => setNotes(listNotes())), [])
  // opening the inbox counts as reading what is in it
  useEffect(() => {
    markNotesRead(listNotes().map((n) => n.id))
    void syncNow()
  }, [])

  const answer = (id: string, code: ReplyCode) => {
    replyToNote(id, code)
    void syncNow()
  }
  const when = (iso: string) => new Date(iso).toLocaleString(`${lang}-IN`, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })

  return (
    <section className="inbox" aria-label={tx(lang, 'inbox.title')}>
      <header className="saved-head">
        <h1 className="saved-title">{tx(lang, 'inbox.title')}</h1>
        <button className="btn" onClick={onBack}>
          {tx(lang, 'login.back')}
        </button>
      </header>
      {notes.length === 0 && <p className="saved-empty">{tx(lang, 'inbox.empty')}</p>}
      {notes.map((n) => (n.rating ? <RatingCard key={n.id} n={n} lang={lang} when={when} /> : (
        <article key={n.id} className={`note${n.reply ? ' answered' : ''}`}>
          <header>
            <strong>{n.womanName ?? '—'}</strong>
            <span className="muted">
              {' '}
              · {userById(n.fromId)?.name ?? n.fromId} (ANM) · {when(n.createdAt)}
            </span>
          </header>
          <p className="note-text">{n.text}</p>
          {n.findings.length > 0 && (
            <ul className="note-findings">
              {n.findings.map((f) => (
                <li key={f.field} className={f.severity}>
                  <span aria-hidden="true">{f.severity === 'conflict' ? '!' : '?'}</span> {FIELD_LABEL[f.field] ? t(lang, FIELD_LABEL[f.field]) : f.label}: {f.before} → {f.latest}
                </li>
              ))}
            </ul>
          )}
          {n.reply ? (
            <p className="note-replied">
              ✓ {tx(lang, 'inbox.youReplied')}: {tx(lang, REPLIES.find((r) => r.code === n.reply?.code)?.key ?? 'inbox.right')}
            </p>
          ) : (
            <div className="note-actions">
              {REPLIES.map((r) => (
                <button key={r.code} type="button" className="btn" onClick={() => answer(n.id, r.code)}>
                  <span aria-hidden="true">{r.icon}</span> {tx(lang, r.key)}
                </button>
              ))}
            </div>
          )}
        </article>
      )))}
    </section>
  )
}
