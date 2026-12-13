import { useEffect, useState } from 'react'
import { tx } from '../data/uiExtra'
import type { Lang } from '../domain/types'
import { getSyncStatus, onSyncChange, syncNow } from '../store/sync'

/** One small badge: sent, waiting for network, sending, or failed. Icon and colour together. */
export function SyncBadge({ lang }: { lang: Lang }) {
  const [s, setS] = useState(getSyncStatus)
  useEffect(() => onSyncChange(() => setS(getSyncStatus())), [])

  let state: 'ok' | 'wait' | 'busy' | 'fail'
  let text: string
  if (s.sending) {
    state = 'busy'
    text = tx(lang, 'sync.sending')
  } else if (!s.online) {
    state = 'wait'
    text = s.pending > 0 ? tx(lang, 'sync.waiting', { n: s.pending }) : tx(lang, 'sync.offline')
  } else if (s.failed && s.pending > 0) {
    state = 'fail'
    text = tx(lang, 'sync.retry')
  } else if (s.pending > 0) {
    state = 'wait'
    text = tx(lang, 'sync.waiting', { n: s.pending })
  } else {
    state = 'ok'
    text = tx(lang, 'sync.sent')
  }
  const icon = { ok: '✓', wait: '◷', busy: '↻', fail: '!' }[state]

  return (
    <button type="button" className={`syncbadge ${state}`} onClick={() => void syncNow()} title={text} aria-live="polite">
      <span className="syncbadge-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="syncbadge-text">{text}</span>
    </button>
  )
}
