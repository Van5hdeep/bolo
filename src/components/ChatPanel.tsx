import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import type { QuickReply } from '../engine/quickReplies'
import { LogoMark } from './Logo'
import { MicButton } from './MicButton'

export interface Message {
  id: number
  who: 'app' | 'her'
  text: string
  /** HH:MM, local time */
  at: string
  /** an emergency offer or an emergency card instead of plain text */
  kind?: 'sos-offer' | 'sos' | 'sos-close'
  sosId?: string
  /** sos-close: the emergency to close, and how it ended if that was said */
  closeSosId?: string
  outcome?: 'admitted' | 'referred_higher' | 'sent_home' | 'delivered' | null
  level?: 'now' | 'today'
  signs?: string[]
  /** the offer was answered */
  used?: boolean
}

export type Status = 'ready' | 'listening' | 'speaking' | 'thinking'

interface Props {
  lang: Lang
  messages: Message[]
  quick: QuickReply[]
  status: Status
  interim: string
  notices: string[]
  micSupported: boolean
  listening: boolean
  blocked: boolean
  soundOn: boolean
  /** typed input is paused while a reply is being worked out */
  busy: boolean
  onSound: () => void
  onSend: (text: string) => void
  onStart: () => void
  onStop: () => void
  /** she let go almost at once: tell her to hold the button while she speaks */
  onTooShort: () => void
  /** every required field is filled and the visit is not saved yet */
  canSave?: boolean
  onSave?: () => void
  /** draws card messages (emergencies) */
  renderCard?: (m: Message) => ReactNode
}

const STATUS_KEY = {
  ready: 'ui.statusReady',
  listening: 'ui.statusListening',
  speaking: 'ui.statusSpeaking',
  thinking: 'ui.statusThinking',
} as const

export function ChatPanel(p: Props) {
  const { lang } = p
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [p.messages])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || p.busy) return
    p.onSend(text)
    setDraft('')
  }

  return (
    <section className="chat" aria-label={t(lang, 'ui.conversation')}>
      <div className="panel-head">
        <h2 className="panel-title">{t(lang, 'ui.conversation')}</h2>
        <span className={`status ${p.status}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          {t(lang, STATUS_KEY[p.status])}
        </span>
      </div>

      <div className="messages" aria-live="polite">
        {p.messages.map((m) => (
          <article key={m.id} className={`msg ${m.who === 'app' ? 'from-app' : 'from-her'}`}>
            <header className="msg-head">
              {m.who === 'app' && <LogoMark size={18} />}
              <span className="msg-who">{m.who === 'app' ? t(lang, 'ui.appName') : t(lang, 'ui.you')}</span>
              <time className="msg-time">{m.at}</time>
            </header>
            {m.kind && p.renderCard ? <div id={m.sosId ? `sos-${m.sosId}` : undefined}>{p.renderCard(m)}</div> : <p className="msg-text">{m.text}</p>}
          </article>
        ))}
        <div ref={endRef} />
      </div>

      <div className="composer">
        {p.notices.map((n) => (
          <p key={n} className="notice" role="status">
            {n}
          </p>
        ))}

        {p.listening && (
          <p className="heard" aria-live="polite">
            <span className="heard-label">{t(lang, 'ui.hearing')}</span> {p.interim || '…'}
          </p>
        )}

        {p.canSave && p.onSave && (
          <div className="chat-save">
            <span className="chat-save-note">
              <span aria-hidden="true">◷</span> {t(lang, 'ui.notSavedYet')}
            </span>
            <button type="button" className="btn primary chat-save-btn" onClick={p.onSave}>
              {t(lang, 'ui.save')}
            </button>
          </div>
        )}

        {p.quick.length > 0 && !p.busy && (
          <div className="quick" role="group" aria-label="Quick replies">
            {p.quick.map((q) => (
              <button key={q.label} className="chip" onClick={() => p.onSend(q.text)}>
                {q.label}
              </button>
            ))}
          </div>
        )}

        <form className="compose-row" onSubmit={submit}>
          <input
            id="message"
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t(lang, 'ui.placeholder')}
            aria-label={t(lang, 'ui.placeholder')}
            autoComplete="off"
            disabled={p.busy}
            lang={lang}
          />
          <button type="submit" className="btn primary" disabled={p.busy || !draft.trim()}>
            {t(lang, 'ui.send')}
          </button>
        </form>

        <div className="speak-row">
          <MicButton
            lang={lang}
            unsupported={!p.micSupported}
            listening={p.listening}
            blocked={p.blocked}
            onStart={p.onStart}
            onStop={p.onStop}
            onTooShort={p.onTooShort}
          />
          <button className="btn quiet" onClick={p.onSound} aria-pressed={p.soundOn}>
            {t(lang, 'ui.sound')}: {t(lang, p.soundOn ? 'ui.on' : 'ui.off')}
          </button>
        </div>
      </div>
    </section>
  )
}
