import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import { LanguageMenu } from './LanguageMenu'
import { Logo } from './Logo'

export type Screen = 'visit' | 'saved' | 'dashboard'

interface Props {
  lang: Lang
  /** true: replies follow the language she speaks */
  auto: boolean
  onLang: (l: Lang) => void
  onAuto: (auto: boolean) => void
  screen: Screen
  onScreen: (s: Screen) => void
  onNewVisit: () => void
  savedCount: number
}

export function TopBar({ lang, auto, onLang, onAuto, screen, onScreen, onNewVisit, savedCount }: Props) {
  const item = (s: Screen, label: string, count?: number) => (
    <button className={`nav-item${screen === s ? ' current' : ''}`} aria-current={screen === s ? 'page' : undefined} onClick={() => onScreen(s)}>
      {label}
      {count !== undefined && <span className="count">{count}</span>}
    </button>
  )

  return (
    <header className="topbar">
      <Logo />

      <nav className="nav" aria-label="Main">
        {item('visit', t(lang, 'ui.navVisit'))}
        {item('saved', t(lang, 'ui.navSaved'), savedCount)}
        {item('dashboard', t(lang, 'ui.navDashboard'))}
      </nav>

      <div className="topbar-end">
        <LanguageMenu lang={lang} auto={auto} onLang={onLang} onAuto={onAuto} />
        <button className="btn primary" onClick={onNewVisit}>
          {t(lang, 'ui.newVisit')}
        </button>
      </div>
    </header>
  )
}
