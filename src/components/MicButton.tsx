import { useRef } from 'react'
import type { PointerEvent, KeyboardEvent } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'

interface Props {
  lang: Lang
  /** the browser has no speech recognition */
  unsupported?: boolean
  listening: boolean
  /** the app is talking (or thinking): the mic is off so it does not hear itself */
  blocked: boolean
  /** called when she presses */
  onStart: () => void
  /** called when she lets go after a hold, or taps to stop */
  onStop: () => void
  /** called when a press turns out to be a quick tap: keep listening until she taps again */
  onTapMode: () => void
}

/** A press shorter than this is a tap (tap to start, tap again to stop); longer is hold-to-talk. */
const TAP_MS = 350

export function MicButton({ lang, unsupported, listening, blocked, onStart, onStop, onTapMode }: Props) {
  const downAt = useRef(0)
  const mode = useRef<'idle' | 'hold' | 'stopTap'>('idle')
  const disabled = !!unsupported || blocked

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled && !listening) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    downAt.current = Date.now()
    if (listening) {
      mode.current = 'stopTap'
      onStop()
    } else {
      mode.current = 'hold'
      onStart()
    }
  }

  const up = () => {
    if (mode.current === 'hold') {
      if (Date.now() - downAt.current < TAP_MS) onTapMode()
      else onStop()
    }
    mode.current = 'idle'
  }

  const cancel = () => {
    if (mode.current === 'hold' && Date.now() - downAt.current >= TAP_MS) onStop()
    mode.current = 'idle'
  }

  // Keyboard users: Space or Enter toggles listening (tap mode).
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (e.repeat) return
    if (listening) onStop()
    else if (!disabled) {
      onStart()
      onTapMode()
    }
  }

  const label = unsupported
    ? t(lang, 'ui.micUnsupported')
    : listening
      ? t(lang, 'ui.listening')
      : blocked
        ? t(lang, 'ui.wait')
        : t(lang, 'ui.mic')

  return (
    <button
      type="button"
      className={`mic${listening ? ' listening' : ''}`}
      disabled={unsupported || (blocked && !listening)}
      aria-label={label}
      aria-pressed={listening}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="mic-icon" aria-hidden="true">
        {listening ? '■' : '🎤'}
      </span>
      <span className="mic-label">{label}</span>
    </button>
  )
}
