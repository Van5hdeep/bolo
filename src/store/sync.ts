/**
 * Sends records saved on the device to the ANM register when there is a network.
 *
 * Every save is written to IndexedDB first and marked pending. This loop runs when the app
 * opens, when the browser says it is back online, every few seconds while online, and on demand.
 * The server stores records by id, so sending one twice is harmless.
 */
import { markSosSynced, pendingSos } from './sos'
import { markVisitsSynced, pendingVisits } from './visits'
import { applySyncReply, outgoing } from './shared'
import type { AnmNote, SharedWoman } from './shared'
import type { VisitCheck } from '../domain/verify'

const DEMO_OFFLINE_KEY = 'bolo.demo.offline'
const EVERY_MS = 5000

export interface SyncStatus {
  online: boolean
  sending: boolean
  /** records waiting to go */
  pending: number
  lastSyncAt: string | null
  /** the last attempt failed (server or register unreachable) */
  failed: boolean
}

let status: SyncStatus = { online: true, sending: false, pending: 0, lastSyncAt: null, failed: false }
let session: { ashaId: string; anmId: string } | null = null
let timer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<() => void>()

const set = (patch: Partial<SyncStatus>) => {
  status = { ...status, ...patch }
  listeners.forEach((fn) => fn())
}

/** A switch for the laptop demo: makes the app behave exactly as if it had no network. */
export function demoOffline(): boolean {
  try {
    return localStorage.getItem(DEMO_OFFLINE_KEY) === '1'
  } catch {
    return false
  }
}

export function setDemoOffline(off: boolean): void {
  try {
    if (off) localStorage.setItem(DEMO_OFFLINE_KEY, '1')
    else localStorage.removeItem(DEMO_OFFLINE_KEY)
  } catch {
    // storage unavailable
  }
  refreshOnline()
}

export function isOnline(): boolean {
  return (typeof navigator === 'undefined' || navigator.onLine !== false) && !demoOffline()
}

export function getSyncStatus(): SyncStatus {
  return status
}

export function onSyncChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Recount what is waiting; call after anything is saved. */
export function refreshPending(): void {
  set({ pending: pendingVisits().length + pendingSos().length })
}

function refreshOnline() {
  const online = isOnline()
  const wasOffline = !status.online
  set({ online })
  if (online && wasOffline) void syncNow()
}

interface SyncReply {
  visits: { id: string; updatedAt: string }[]
  sos: { id: string; updatedAt: string }[]
  acks: { id: string; ackAt: string; ackBy: string | null }[]
  women?: SharedWoman[]
  messages?: AnmNote[]
  reviews?: VisitCheck[]
  at: string
}

/** Send everything pending and collect the ANM's acknowledgements. */
export async function syncNow(): Promise<boolean> {
  refreshPending()
  if (!session || !isOnline() || status.sending) return false
  const visits = pendingVisits()
  const sos = pendingSos()
  const out = outgoing()
  set({ sending: true })
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ashaId: session.ashaId, anmId: session.anmId, visits, sos, replies: out.replies, read: out.read }),
    })
    if (!res.ok) throw new Error(String(res.status))
    const reply = (await res.json()) as SyncReply
    markVisitsSynced(reply.visits ?? [], reply.at)
    markSosSynced(reply.sos ?? [], reply.acks ?? [])
    applySyncReply(reply.women, reply.messages, out, reply.reviews)
    set({ sending: false, failed: false, lastSyncAt: reply.at })
    refreshPending()
    return true
  } catch {
    set({ sending: false, failed: true })
    refreshPending()
    return false
  }
}

const onStorage = (e: StorageEvent) => {
  if (e.key === DEMO_OFFLINE_KEY) refreshOnline()
}

export function startSync(ashaId: string, anmId: string): void {
  stopSync()
  session = { ashaId, anmId }
  window.addEventListener('online', refreshOnline)
  window.addEventListener('offline', refreshOnline)
  window.addEventListener('storage', onStorage)
  set({ online: isOnline() })
  void syncNow()
  timer = setInterval(() => {
    refreshOnline()
    void syncNow()
  }, EVERY_MS)
}

export function stopSync(): void {
  session = null
  if (timer) clearInterval(timer)
  timer = null
  window.removeEventListener('online', refreshOnline)
  window.removeEventListener('offline', refreshOnline)
  window.removeEventListener('storage', onStorage)
}
