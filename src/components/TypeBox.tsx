import { useState } from 'react'
import type { FormEvent } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'

interface Props {
  lang: Lang
  disabled?: boolean
  onSubmit: (text: string) => void
}

export function TypeBox({ lang, disabled, onSubmit }: Props) {
  const [text, setText] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    onSubmit(v)
    setText('')
  }

  return (
    <form className="typebox" onSubmit={submit}>
      <span className="kbd" aria-hidden="true">
        ⌨
      </span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t(lang, 'ui.typeHere')}
        aria-label={t(lang, 'ui.typeHere')}
        disabled={disabled}
        autoComplete="off"
        lang={lang === 'hi' ? 'hi' : 'en'}
      />
      <button type="submit" disabled={disabled || !text.trim()}>
        {t(lang, 'ui.send')}
      </button>
    </form>
  )
}
