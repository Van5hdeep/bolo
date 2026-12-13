import { useEffect, useState } from 'react'
import { tx } from '../data/uiExtra'
import type { DemoUser, Role } from '../data/demoUsers'
import { userById } from '../data/demoUsers'
import type { Lang } from '../domain/types'
import { login } from '../store/session'
import { Logo } from './Logo'

interface Props {
  role: Role
  lang: Lang
  onLogin: (u: DemoUser) => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

/** ID then PIN, entered on a big number pad: no keyboard, no typing in a script. */
export function Login({ role, lang, onLogin }: Props) {
  const [stage, setStage] = useState<'id' | 'pin'>('id')
  const [id, setId] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  const value = stage === 'id' ? id : pin
  const setValue = stage === 'id' ? setId : setPin
  const max = 4
  const known = userById(id)

  const submit = async (fullPin: string) => {
    setChecking(true)
    const r = await login(id, fullPin, role)
    setChecking(false)
    if (r.ok) return onLogin(r.user)
    setPin('')
    if (r.reason === 'wrong-pin') return setError(tx(lang, 'login.wrongPin'))
    setStage('id')
    setError(tx(lang, r.reason === 'wrong-role' ? 'login.wrongRole' : 'login.unknown'))
  }

  const next = () => {
    if (id.length === 0) return
    const u = userById(id)
    if (!u) return setError(tx(lang, 'login.unknown'))
    if (u.role !== role) return setError(tx(lang, 'login.wrongRole'))
    setError(null)
    setStage('pin')
  }

  // The PIN is checked once its last digit is in (an effect, so quick taps are never lost).
  useEffect(() => {
    if (stage === 'pin' && pin.length === max && !checking) void submit(pin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, stage])

  const press = (k: (typeof KEYS)[number]) => {
    if (checking) return
    setError(null)
    if (k === 'clear') return setValue('')
    if (k === 'back') {
      if (value.length === 0 && stage === 'pin') return setStage('id')
      return setValue((v) => v.slice(0, -1))
    }
    setValue((v) => (v.length >= max ? v : v + k))
  }

  return (
    <main className="login" lang={lang}>
      <div className="login-card">
        <Logo />
        <h1 className="login-title">{tx(lang, role === 'asha' ? 'login.titleAsha' : 'login.titleAnm')}</h1>
        {stage === 'pin' && known && <p className="login-hello">{tx(lang, 'login.hello', { name: known.name })}</p>}
        <p className="login-prompt" id="login-prompt">
          {tx(lang, stage === 'id' ? 'login.enterId' : 'login.enterPin')}
        </p>

        <div className={`login-value${stage === 'pin' ? ' pin' : ''}`} aria-live="polite" aria-labelledby="login-prompt">
          {stage === 'id'
            ? id || ' '
            : Array.from({ length: max }, (_, i) => <span key={i} className={`dot${i < pin.length ? ' on' : ''}`} />)}
        </div>

        {error && (
          <p className="login-error" role="alert">
            <span aria-hidden="true">!</span> {error}
          </p>
        )}

        <div className="keypad" role="group" aria-label={tx(lang, stage === 'id' ? 'login.enterId' : 'login.enterPin')}>
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              className={`key${k === 'clear' || k === 'back' ? ' key-fn' : ''}`}
              onClick={() => press(k)}
              aria-label={k === 'clear' ? tx(lang, 'login.clear') : k === 'back' ? tx(lang, 'login.back') : k}
            >
              {k === 'clear' ? 'C' : k === 'back' ? '⌫' : k}
            </button>
          ))}
        </div>

        {stage === 'id' && (
          <button type="button" className="btn primary login-next" onClick={next} disabled={id.length === 0}>
            {tx(lang, 'login.next')}
          </button>
        )}
        <p className="login-note">{tx(lang, 'login.offlineOk')}</p>
        <p className="login-note small">{tx(lang, 'login.demoNote')}</p>
      </div>
    </main>
  )
}
