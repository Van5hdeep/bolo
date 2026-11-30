import { t } from '../data/prompts'
import type { Lang } from '../domain/types'

interface Props {
  lang: Lang
  /** Plan 1 has no voice yet; Plan 2 wires hold-to-talk here. */
  disabled?: boolean
}

export function MicButton({ lang, disabled = true }: Props) {
  return (
    <button
      className="mic"
      disabled={disabled}
      aria-label={t(lang, 'ui.mic')}
      title={disabled ? t(lang, 'ui.micSoon') : t(lang, 'ui.mic')}
    >
      <span aria-hidden="true">🎤</span>
      <span className="mic-label">{disabled ? t(lang, 'ui.micSoon') : t(lang, 'ui.mic')}</span>
    </button>
  )
}
