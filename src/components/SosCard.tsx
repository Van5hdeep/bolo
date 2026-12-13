import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { reasonText } from '../data/prompts'
import { tx } from '../data/uiExtra'
import type { ExtraKey } from '../data/uiExtra'
import { userById } from '../data/demoUsers'
import { FACILITIES, LATE_AFTER_MIN, OUTCOMES, SOS_STEPS } from '../domain/emergency'
import type { Facility, Outcome, SosStep } from '../domain/emergency'
import type { Lang } from '../domain/types'
import { getSos, onSosChange, updateSos } from '../store/sos'
import type { SosEvent } from '../store/sos'
import { getSyncStatus, onSyncChange, syncNow } from '../store/sync'

/** In the laptop demo the app runs inside the phone frame: never dial a real number there. */
export const inDemoFrame = () => {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/** Demo only: the simulated tracking card says the ambulance is about this many minutes away. */
const SIM_ETA_MIN = 12

const minutesSince = (iso: string | undefined) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 60000) : 0)
/** In the demo the "ambulance late?" question comes after 1 minute instead of 30, so it can be shown. */
const lateAfter = () => (inDemoFrame() ? 1 : LATE_AFTER_MIN)

const signsText = (lang: Lang, signs: string[]) =>
  signs
    .map((c) => {
      try {
        return reasonText(lang, c)
      } catch {
        return c.replace(/_/g, ' ')
      }
    })
    .join(', ')

/** What to say to the 108/102 call-taker, built from what the ASHA has recorded. */
export function callScript(lang: Lang, ev: SosEvent, village: string, ashaName: string): string {
  const parts = [
    ev.gestationMonth != null ? tx(lang, 'sos.s.pregnant', { n: ev.gestationMonth }) : tx(lang, 'sos.s.pregnantNoMonth'),
    ev.signs.length ? `${signsText(lang, ev.signs)}.` : '',
    ev.bp ? tx(lang, 'sos.s.bp', { bp: ev.bp }) : '',
    ev.womanName
      ? ev.ward != null
        ? tx(lang, 'sos.s.where', { name: ev.womanName, ward: ev.ward, village })
        : tx(lang, 'sos.s.whereNoWard', { name: ev.womanName, village })
      : '',
    tx(lang, 'sos.s.me', { asha: ashaName }),
  ]
  return parts.filter(Boolean).join(' ')
}

const STEP_KEY: Record<SosStep, ExtraKey> = {
  called: 'sos.step.called',
  arrived: 'sos.step.arrived',
  left: 'sos.step.left',
  reached: 'sos.step.reached',
  seen: 'sos.step.seen',
}
const FAC_KEY: Record<Facility, ExtraKey> = { phc: 'sos.fac.phc', chc: 'sos.fac.chc', fru: 'sos.fac.fru', district: 'sos.fac.district', private: 'sos.fac.private' }
const OUT_KEY: Record<Outcome, ExtraKey> = {
  admitted: 'sos.out.admitted',
  referred_higher: 'sos.out.referred_higher',
  sent_home: 'sos.out.sent_home',
  delivered: 'sos.out.delivered',
  false_alarm: 'sos.out.false_alarm',
}
export const stepLabel = (lang: Lang, s: SosStep) => tx(lang, STEP_KEY[s])
export const facilityLabel = (lang: Lang, f: Facility) => tx(lang, FAC_KEY[f])
export const outcomeLabel = (lang: Lang, o: Outcome) => tx(lang, OUT_KEY[o])

interface CardProps {
  id: string
  lang: Lang
  village: string
  ashaName: string
  /** speak a line aloud (and show it in the chat) */
  onSay: (text: string) => void
  /** read text aloud without adding it to the chat */
  onRead: (text: string) => void
  /** the emergency was closed from this card: go back to the visit */
  onClosed?: () => void
}

/** The live emergency card inside the conversation: call, tell the ANM, wait, and each step to closing. */
export function SosCard({ id, lang, village, ashaName, onSay, onRead, onClosed }: CardProps) {
  const [ev, setEv] = useState(() => getSos(id))
  const [net, setNet] = useState(getSyncStatus)
  const [, tick] = useState(0)
  const [demoNumber, setDemoNumber] = useState<string | null>(null)
  // she can close an emergency at any time (it may never have had a step, or have been raised by mistake)
  const [closing, setClosing] = useState(false)
  useEffect(() => onSosChange(() => setEv(getSos(id))), [id])
  useEffect(() => onSyncChange(() => setNet(getSyncStatus())), [])
  useEffect(() => {
    // the demo's simulated tracking counts down fast, so it needs a quicker look
    const t = setInterval(() => tick((n) => n + 1), inDemoFrame() ? 5000 : 15000)
    return () => clearInterval(t)
  }, [])
  if (!ev) return null

  const script = callScript(lang, ev, village, ashaName)
  const next = SOS_STEPS.find((s) => !ev.steps[s])
  const late = !!ev.steps.called && !ev.steps.arrived && minutesSince(ev.steps.called) >= lateAfter()
  const anm = ev.ackAt
    ? { tone: 'ok', text: `✓ ${tx(lang, 'sos.anmAck', { name: userById(ev.ackBy ?? '')?.name ?? ev.ackBy ?? '' })}` }
    : ev.syncState === 'synced'
      ? { tone: 'ok', text: `✓ ${tx(lang, 'sos.anmSent')}` }
      : { tone: 'wait', text: `◷ ${tx(lang, 'sos.anmQueued')}` }

  const step = (s: SosStep, extra: { facility?: Facility } = {}) => {
    updateSos(id, { step: s, ...extra })
    const label = s === 'reached' && extra.facility ? `${stepLabel(lang, s)} (${facilityLabel(lang, extra.facility)})` : stepLabel(lang, s)
    onSay(tx(lang, 'sos.chat.step', { step: label }))
    void syncNow()
  }
  const call = (number: '108' | '102' | '112') => (e: MouseEvent<HTMLAnchorElement>) => {
    if (inDemoFrame()) {
      e.preventDefault()
      setDemoNumber(number)
    }
    if (!ev.steps.called) {
      updateSos(id, { step: 'called', called: number })
      onSay(tx(lang, 'sos.chat.step', { step: `${stepLabel(lang, 'called')} (${number})` }))
    } else updateSos(id, { called: number })
    void syncNow()
  }
  const close = (o: Outcome) => {
    updateSos(id, { outcome: o, closedAt: new Date().toISOString() })
    onSay(tx(lang, 'sos.closed', { outcome: outcomeLabel(lang, o) }))
    void syncNow()
    onClosed?.()
  }

  return (
    <div className={`sos-chat${ev.closedAt ? ' closed' : ''}`} role="region" aria-label={tx(lang, 'sos.title', { name: ev.womanName || tx(lang, 'sos.unknownWoman') })}>
      <header className="sos-chat-head">
        <span className="sos-flag">SOS</span>
        <strong>{tx(lang, 'sos.title', { name: ev.womanName || tx(lang, 'sos.unknownWoman') })}</strong>
        <span className="muted">· {tx(lang, 'sos.minAgo', { n: minutesSince(ev.createdAt) })}</span>
      </header>
      {ev.signs.length > 0 && <p className="sos-chat-signs">! {signsText(lang, ev.signs)}</p>}
      <p className={`sos-anm ${anm.tone}`}>{anm.text}</p>

      {!ev.closedAt && (
        <>
          <div className="sos-calls">
            <a className="sos-call big" href="tel:108" onClick={call('108')}>
              <span className="sos-call-num">📞 108</span>
              <span>{tx(lang, 'sos.call108').replace(/^108\s*/, '')}</span>
              <small>{tx(lang, 'sos.call108Sub')}</small>
            </a>
            <a className="sos-call" href="tel:102" onClick={call('102')}>
              <span className="sos-call-num">📞 102</span>
              <span>{tx(lang, 'sos.call102').replace(/^102\s*/, '')}</span>
              <small>{tx(lang, 'sos.call102Sub')}</small>
            </a>
          </div>
          {demoNumber && <p className="sos-demo">{tx(lang, 'sos.demoCall', { number: demoNumber })}</p>}

          <div className="sos-script">
            <p className="sos-label">{tx(lang, 'sos.sayTitle')}</p>
            <p className="sos-script-text">{script}</p>
            <button type="button" className="btn quiet" onClick={() => onRead(script)}>
              🔊 {tx(lang, 'sos.readAloud')}
            </button>
          </div>

          {!net.online && ev.syncState !== 'synced' && (
            <div className="sos-sms">
              <p className="sos-label">{tx(lang, 'sos.smsTitle')}</p>
              <a className="btn" href={`sms:?body=${encodeURIComponent(`SOS: ${script}`)}`}>
                ✉ {tx(lang, 'sos.sendSms')}
              </a>
            </div>
          )}

          {late && (
            <div className="sos-late">
              <p className="sos-label">! {tx(lang, 'sos.lateTitle', { n: lateAfter() })}</p>
              <div className="sos-row">
                <a className="btn" href={`tel:${ev.called === '102' ? '102' : '108'}`} onClick={call(ev.called === '102' ? '102' : '108')}>
                  📞 {tx(lang, 'sos.callAgain')}
                </a>
                <a className="btn" href="tel:112" onClick={call('112')}>
                  📞 112
                </a>
                <button type="button" className="btn" onClick={() => (updateSos(id, { called: 'other' }), step('arrived'))}>
                  🚗 {tx(lang, 'sos.otherVehicle')}
                </button>
              </div>
            </div>
          )}

          {inDemoFrame() && ev.steps.called && !ev.steps.arrived && (
            <div className="sos-sim" role="note">
              <span className="sos-sim-label">{tx(lang, 'sos.sim.label')}</span>
              <p>
                {(() => {
                  // 12 simulated minutes pass in 1 real minute, so the late question (1 minute in the demo) follows the countdown
                  const left = Math.max(0, SIM_ETA_MIN - Math.floor((Date.now() - Date.parse(ev.steps.called as string)) / (60000 / SIM_ETA_MIN)))
                  return left > 0 ? tx(lang, 'sos.sim.assigned', { n: left }) : tx(lang, 'sos.sim.due')
                })()}
              </p>
              <small className="muted">{tx(lang, 'sos.sim.hint')}</small>
            </div>
          )}

          {ev.steps.called && (
            <div className="sos-wait">
              <p className="sos-label">{tx(lang, 'sos.waitTitle')}</p>
              <ul>
                <li>{tx(lang, 'sos.wait1')}</li>
                <li>{tx(lang, 'sos.wait2')}</li>
                <li>{tx(lang, 'sos.wait3')}</li>
                <li>{tx(lang, 'sos.wait4')}</li>
              </ul>
              <p className="sos-review">{tx(lang, 'sos.review')}</p>
            </div>
          )}
        </>
      )}

      <ol className="sos-track">
        {SOS_STEPS.map((s) => (
          <li key={s} className={ev.steps[s] ? 'done' : s === next && !ev.closedAt ? 'next' : ''}>
            <span className="sos-dot" aria-hidden="true">
              {ev.steps[s] ? '✓' : '○'}
            </span>
            {stepLabel(lang, s)}
            {s === 'called' && ev.called && ev.called !== 'other' && ` (${ev.called})`}
            {s === 'reached' && ev.facility && ` (${facilityLabel(lang, ev.facility)})`}
            {ev.steps[s] && <span className="muted"> · {new Date(ev.steps[s] as string).toLocaleTimeString(`${lang}-IN`, { hour: '2-digit', minute: '2-digit', hour12: false })}</span>}
          </li>
        ))}
      </ol>

      {!ev.closedAt && next && next !== 'called' && (
        <div className="sos-next">
          <p className="sos-label">{next === 'reached' ? tx(lang, 'sos.whichHospital') : tx(lang, 'sos.nextStep')}</p>
          {next === 'reached' ? (
            <div className="sos-row">
              {FACILITIES.map((f) => (
                <button key={f} type="button" className="btn" onClick={() => step('reached', { facility: f })}>
                  {facilityLabel(lang, f)}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="btn primary sos-next-btn" onClick={() => step(next)}>
              ✓ {stepLabel(lang, next)}
            </button>
          )}
        </div>
      )}

      {!ev.closedAt && (ev.steps.seen || closing) && (
        <div className="sos-next">
          <p className="sos-label">{tx(lang, 'sos.outcomeTitle')}</p>
          <div className="sos-row">
            {OUTCOMES.map((o) => (
              <button key={o} type="button" className="btn" onClick={() => close(o)}>
                {outcomeLabel(lang, o)}
              </button>
            ))}
            {closing && !ev.steps.seen && (
              <button type="button" className="btn quiet" onClick={() => setClosing(false)}>
                {tx(lang, 'sos.closeNo')}
              </button>
            )}
          </div>
        </div>
      )}
      {!ev.closedAt && !ev.steps.seen && !closing && (
        <button type="button" className="btn quiet sos-close-btn" onClick={() => setClosing(true)}>
          {tx(lang, 'sos.closeBtn')}
        </button>
      )}

      {ev.closedAt && ev.outcome && <p className="sos-closed">✓ {tx(lang, 'sos.closed', { outcome: outcomeLabel(lang, ev.outcome) })}</p>}
    </div>
  )
}

/**
 * "Is the emergency over?": asked when she says it has been handled, so a stray word never closes it.
 * With the outcome known it is one tap to confirm; without, she picks how it ended.
 */
export function SosCloseConfirm({
  lang,
  name,
  outcome,
  used,
  onClose,
  onKeep,
}: {
  lang: Lang
  name: string
  outcome: Outcome | null | undefined
  used: boolean
  onClose: (o: Outcome) => void
  onKeep: () => void
}) {
  const who = name || tx(lang, 'sos.unknownWoman')
  return (
    <div className="sos-offer today sos-close-ask">
      <p className="sos-offer-text">
        {outcome ? tx(lang, 'sos.closeAsk', { name: who, outcome: outcomeLabel(lang, outcome) }) : tx(lang, 'sos.closeAskOutcome', { name: who })}
      </p>
      {!used && (
        <div className="sos-row">
          {outcome ? (
            <button type="button" className="btn primary" onClick={() => onClose(outcome)}>
              ✓ {tx(lang, 'sos.closeYes')}
            </button>
          ) : (
            OUTCOMES.map((o) => (
              <button key={o} type="button" className="btn" onClick={() => onClose(o)}>
                {outcomeLabel(lang, o)}
              </button>
            ))
          )}
          <button type="button" className="btn" onClick={onKeep}>
            {tx(lang, 'sos.closeNo')}
          </button>
        </div>
      )}
    </div>
  )
}

/** The offer that follows a danger warning: start emergency help, or not now. */
export function SosOffer({
  lang,
  level,
  signs,
  used,
  onStart,
  onDecline,
}: {
  lang: Lang
  level: 'now' | 'today'
  signs: string[]
  used: boolean
  onStart: () => void
  onDecline: () => void
}) {
  return (
    <div className={`sos-offer ${level}`}>
      <p className="sos-offer-text">
        <span className="sos-flag">{level === 'now' ? 'SOS' : '!'}</span>{' '}
        {tx(lang, level === 'now' ? 'sos.offerNow' : 'sos.offerToday', { signs: signsText(lang, signs) })}
      </p>
      {!used && (
        <div className="sos-row">
          <button type="button" className="btn danger sos-start" onClick={onStart}>
            {tx(lang, level === 'now' ? 'sos.start' : 'sos.itIsNow')}
          </button>
          <button type="button" className="btn" onClick={onDecline}>
            {tx(lang, level === 'now' ? 'sos.notNow' : 'sos.phcToday')}
          </button>
        </div>
      )}
    </div>
  )
}
