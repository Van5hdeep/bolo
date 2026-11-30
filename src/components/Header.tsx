import type { Lang } from '../domain/types'
import { t } from '../data/prompts'

interface Props {
  lang: Lang
  onLang: (l: Lang) => void
  onSaved: () => void
  onNewVisit: () => void
  savedCount: number
}

export function Header({ lang, onLang, onSaved, onNewVisit, savedCount }: Props) {
  return (
    <header className="header">
      <h1 className="title">Bolo Register</h1>
      <div className="header-actions">
        <div className="lang-toggle" role="group" aria-label="Language">
          <button className={lang === 'hi' ? 'on' : ''} onClick={() => onLang('hi')} aria-pressed={lang === 'hi'}>
            हिं
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => onLang('en')} aria-pressed={lang === 'en'}>
            EN
          </button>
        </div>
        <button className="icon-btn" onClick={onNewVisit} aria-label={t(lang, 'ui.newVisit')} title={t(lang, 'ui.newVisit')}>
          ＋
        </button>
        <button className="icon-btn" onClick={onSaved} aria-label={t(lang, 'ui.savedVisits')} title={t(lang, 'ui.savedVisits')}>
          📋{savedCount > 0 && <span className="badge-count">{savedCount}</span>}
        </button>
      </div>
    </header>
  )
}
