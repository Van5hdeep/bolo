import { useEffect, useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'

interface Props {
  lang: Lang
  /** the browser has no speech recognition */
  unsupported?: boolean
  listening: boolean
  /** the app is talking or thinking: the mic is off so it does not hear itself */
  blocked: boolean
  /** called when she presses down */
  onStart: () => void
  /** called when she lets go */
  onStop: () => void
  /** called when she let go almost at once: she tapped instead of holding */
  onTooShort: () => void
}

/** A hold shorter than this was a tap, not speech. */
const SHORTEST_HOLD_MS = 400

/**
 * Hold to talk. The microphone is open for exactly as long as the button is held,
 * so a long answer is never cut off and a pause in the middle does not end it.
 */
export function MicButton({ lang, unsupported, listening, blocked, onStart, onStop, onTooShort }: Props) {
  const downAt = useRef(0)
  const holding = useRef(false)
  const disabled = !!unsupported || blocked
  // the parent re-renders while she holds; the handlers below must always call the latest callbacks
  const latest = useRef({ onStart, onStop, onTooShort })
  latest.current = { onStart, onStop, onTooShort }

  const begin = () => {
    if (holding.current || disabled) return
    holding.current = true
    downAt.current = Date.now()
    latest.current.onStart()
  }

  const end = () => {
    if (!holding.current) return
    holding.current = false
    latest.current.onStop()
    if (Date.now() - downAt.current < SHORTEST_HOLD_MS) latest.current.onTooShort()
  }
  const endRef = useRef(end)
  endRef.current = end

  // Let go if the window loses focus, the finger slides off and the release is missed, or the button goes away.
  useEffect(() => {
    const letGo = () => endRef.current()
    window.addEventListener('blur', letGo)
    window.addEventListener('pointerup', letGo)
    return () => {
      window.removeEventListener('blur', letGo)
      window.removeEventListener('pointerup', letGo)
      letGo()
    }
  }, [])

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    try {
      // keeps the release coming to this button even if the finger slides off it
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // not every pointer can be captured; the window-level release below still ends the hold
    }
    begin()
  }

  // Keyboard: hold Space or Enter to talk, release to finish.
  const keyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (!e.repeat) begin()
  }
  const keyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    end()
  }

  const label = unsupported
    ? t(lang, 'ui.micUnsupported')
    : listening
      ? t(lang, 'ui.listening')
      : blocked
        ? t(lang, 'ui.wait')
        : t(lang, 'ui.hold')

  return (
    <button
      type="button"
      className={`speak${listening ? ' listening' : ''}`}
      disabled={unsupported || (blocked && !listening)}
      aria-pressed={listening}
      onPointerDown={down}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={keyDown}
      onKeyUp={keyUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="speak-label">{label}</span>
    </button>
  )
}
