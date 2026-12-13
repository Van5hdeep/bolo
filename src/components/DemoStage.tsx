import { useEffect, useState } from 'react'
import { tx } from '../data/uiExtra'
import { demoOffline, setDemoOffline } from '../store/sync'

const PHONE_W = 360
const PHONE_H = 780
const BEZEL = 14
const STATUS_H = 28

/**
 * Laptop demo: the real ASHA app in a phone-sized frame on the left, the ANM register on the
 * right. Both are the live app in frames; the ANM side reads only from the server.
 * The phone's network icon is a switch that makes the ASHA app behave as if it had no network
 * (a backup: turning the laptop's Wi-Fi off is the real test).
 */
export function DemoStage() {
  const [off, setOff] = useState(demoOffline)
  const [netOnline, setNetOnline] = useState(() => navigator.onLine)
  const [scale, setScale] = useState(1)
  const [clock, setClock] = useState(() => new Date())

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 40) / (PHONE_H + STATUS_H + BEZEL * 2)))
    const net = () => setNetOnline(navigator.onLine)
    const tick = setInterval(() => setClock(new Date()), 15000)
    fit()
    window.addEventListener('resize', fit)
    window.addEventListener('online', net)
    window.addEventListener('offline', net)
    return () => {
      clearInterval(tick)
      window.removeEventListener('resize', fit)
      window.removeEventListener('online', net)
      window.removeEventListener('offline', net)
    }
  }, [])

  useEffect(() => {
    // keyboard backup for the switch: N
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const toggle = () => {
    const next = !demoOffline()
    setDemoOffline(next)
    setOff(next)
  }

  const online = netOnline && !off
  const w = (PHONE_W + BEZEL * 2) * scale

  return (
    <div className="demo-stage">
      <div className="demo-phone-slot" style={{ width: w }}>
        <div
          className="demo-phone"
          style={{ width: PHONE_W + BEZEL * 2, height: PHONE_H + STATUS_H + BEZEL * 2, transform: `scale(${scale})`, padding: BEZEL }}
        >
          <div className="demo-statusbar" style={{ height: STATUS_H }}>
            <span>{clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
            <button
              type="button"
              className={`demo-signal${online ? '' : ' off'}`}
              onClick={toggle}
              title={tx('en', online ? 'demo.signalOn' : 'demo.signalOff')}
              aria-pressed={!online}
            >
              {online ? '▂▄▆█ 4G' : '✕ No network'}
            </button>
            <span aria-hidden="true">▮ 62%</span>
          </div>
          <iframe className="demo-screen" title="ASHA phone" src="/" style={{ width: PHONE_W, height: PHONE_H }} allow="microphone; geolocation" />
        </div>
      </div>
      <iframe className="demo-anm" title="ANM register" src="/?view=anm" />
    </div>
  )
}
