import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import { Logo } from './Logo'

interface Props {
  lang: Lang
  onLang: (l: Lang) => void
  screen: 'visit' | 'saved'
  onScreen: (s: 'visit' | 'saved') => void
  onNewVisit: () => void
  savedCount: number
}

export function TopBar({ lang, onLang, screen, onScreen, onNewVisit, savedCount }: Props) {
  return (
    <header className="topbar">
      <Logo />

      <nav className="nav" aria-label="Main">
        <button
          className={`nav-item${screen === 'visit' ? ' current' : ''}`}
          aria-current={screen === 'visit' ? 'page' : undefined}
          onClick={() => onScreen('visit')}
        >
          {t(lang, 'ui.navVisit')}
        </button>
        <button
          className={`nav-item${screen === 'saved' ? ' current' : ''}`}
          aria-current={screen === 'saved' ? 'page' : undefined}
          onClick={() => onScreen('saved')}
        >
          {t(lang, 'ui.navSaved')}
          <span className="count">{savedCount}</span>
        </button>
      </nav>

      <div className="topbar-end">
        <div className="segmented" role="group" aria-label="Language">
          <button className={lang === 'hi' ? 'on' : ''} aria-pressed={lang === 'hi'} onClick={() => onLang('hi')} lang="hi">
            हिन्दी
          </button>
          <button className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'} onClick={() => onLang('en')}>
            English
          </button>
        </div>
        <button className="btn primary" onClick={onNewVisit}>
          {t(lang, 'ui.newVisit')}
        </button>
      </div>
    </header>
  )
}
