import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'
import { LANGUAGES } from '../engine/language'

interface Props {
  lang: Lang
  /** true: the conversation follows the language she speaks */
  auto: boolean
  /** the language of the form and screens */
  onLang: (l: Lang) => void
  onAuto: (auto: boolean) => void
}

/** The translate glyph (a character and a Latin A): the usual sign for "change language". */
function TranslateIcon() {
  return (
    <svg className="lang-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0014.07 6H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"
      />
    </svg>
  )
}

export function LanguageMenu({ lang, auto, onLang, onAuto }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[1]

  // close on a click elsewhere or Escape
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('touchstart', away)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('touchstart', away)
    }
  }, [open])

  // put the focus on the chosen language when the menu opens
  useEffect(() => {
    if (!open) return
    const items = root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]')
    const on = root.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]')
    ;(on ?? items?.[0])?.focus()
  }, [open])

  const choose = (l: Lang) => {
    setOpen(false)
    button.current?.focus()
    onLang(l)
  }

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      setOpen(false)
      button.current?.focus()
      return
    }
    const items = Array.from(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => {
      e.preventDefault()
      items[(i + items.length) % items.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
  }

  return (
    <div className="lang-menu" ref={root} onKeyDown={key}>
      <button
        ref={button}
        type="button"
        className="lang-button"
        aria-haspopup="menu"
        aria-expanded={open}
        title={t(lang, 'ui.language')}
        onClick={() => setOpen(!open)}
      >
        <TranslateIcon />
        <span className="lang-current">{current.native}</span>
        {auto && <span className="lang-auto" title={t(lang, 'ui.langReplyAuto')}>Auto</span>}
        <span className="sr-only">{t(lang, 'ui.language')}</span>
      </button>

      {open && (
        <div className="lang-popover" role="menu" aria-label={t(lang, 'ui.language')}>
          <button type="button" role="menuitemcheckbox" aria-checked={auto} className={`lang-item auto${auto ? ' on' : ''}`} onClick={() => onAuto(!auto)}>
            <span className="lang-name">{t(lang, 'ui.langReplyAuto')}</span>
            <span className={`lang-switch${auto ? ' on' : ''}`} aria-hidden="true" />
          </button>
          <div className="lang-rule" role="separator" />
          <p className="lang-head">{t(lang, 'ui.langForm')}</p>
          {LANGUAGES.map((l) => {
            const on = l.code === lang
            return (
              <button key={l.code} type="button" role="menuitemradio" aria-checked={on} className={`lang-item${on ? ' on' : ''}`} lang={l.code} onClick={() => choose(l.code)}>
                <span className="lang-name">{l.native}</span>
                <span className="lang-english">{l.english}</span>
                {on && <span className="lang-tick" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
