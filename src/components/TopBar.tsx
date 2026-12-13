import type { ReactNode } from 'react'
import { t } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { Lang } from '../domain/types'
import { LanguageMenu } from './LanguageMenu'
import { Logo } from './Logo'

export type Screen = 'visit' | 'saved' | 'dashboard' | 'messages' | 'logbook'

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
  /** the logged-in worker */
  userName?: string
  onLogout?: () => void
  /** sync status, shown beside the worker name */
  sync?: ReactNode
}

export function TopBar({ lang, auto, onLang, onAuto, screen, onScreen, onNewVisit, savedCount, userName, onLogout, sync }: Props) {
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
        {item('logbook', tx(lang, 'log.tab'))}
        {item('dashboard', t(lang, 'ui.navDashboard'))}
      </nav>

      <div className="topbar-end">
        {sync}
        {userName && (
          <span className="topbar-user">
            <span className="topbar-user-name">{userName}</span>
            {onLogout && (
              <button type="button" className="btn quiet" onClick={onLogout}>
                {tx(lang, 'session.logout')}
              </button>
            )}
          </span>
        )}
        <LanguageMenu lang={lang} auto={auto} onLang={onLang} onAuto={onAuto} />
        <button className="btn primary" onClick={onNewVisit}>
          {t(lang, 'ui.newVisit')}
        </button>
      </div>
    </header>
  )
}
