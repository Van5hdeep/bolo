/**
 * Emergencies, kept on the device first like visits and sent to the ANM register when online.
 * The ANM's acknowledgement comes back in the sync reply.
 */
import type { EmergencyLevel, Facility, Outcome, SosStep } from '../domain/emergency'
import { getAll, putAll } from './db'

export type { SosStep }

export interface SosEvent {
  id: string
  ashaId: string | null
  /** the woman's register id, if known */
  beneficiaryId: string | null
  /** the visit it came from, if saved */
  visitId: string | null
  womanName: string
  ward: number | null
  gestationMonth: number | null
  bp: string | null
  hb: number | null
  /** danger-rule reason codes */
  signs: string[]
  level: EmergencyLevel
  createdAt: string
  /** when each step happened */
  steps: Partial<Record<SosStep, string>>
  /** the number she called: 108, 102 or 112; 'other' when she went by other vehicle */
  called: '108' | '102' | '112' | 'other' | null
  facility: Facility | null
  outcome: Outcome | null
  closedAt: string | null
  /** set by the ANM */
  ackAt: string | null
  ackBy: string | null
  updatedAt: string
  syncState: 'pending' | 'synced'
}

let all: SosEvent[] = []
let owner: string | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

/** Fill fields an older record does not have. */
const DEFAULTS: Partial<SosEvent> = { beneficiaryId: null, visitId: null, level: 'now', called: null, facility: null, outcome: null, closedAt: null, ackAt: null, ackBy: null, steps: {} }
const normalise = (s: Partial<SosEvent>): SosEvent => ({ ...DEFAULTS, ...s }) as SosEvent

export async function initSos(): Promise<void> {
  all = (await getAll<Partial<SosEvent>>('sos')).map(normalise)
  emit()
}

export function setSosOwner(ashaId: string | null): void {
  owner = ashaId
  emit()
}

export function onSosChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Newest first. */
export function listSos(): SosEvent[] {
  return all.filter((s) => owner === null || s.ashaId === owner).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export const openSos = (): SosEvent[] => listSos().filter((s) => !s.closedAt)

export function getSos(id: string): SosEvent | undefined {
  return all.find((s) => s.id === id)
}

function put(next: SosEvent) {
  all = [...all.filter((s) => s.id !== next.id), next]
  void putAll('sos', [next])
  emit()
}

export type NewSos = Pick<SosEvent, 'beneficiaryId' | 'visitId' | 'womanName' | 'ward' | 'gestationMonth' | 'bp' | 'hb' | 'signs' | 'level'>

export function raiseSos(data: NewSos): SosEvent {
  const now = new Date().toISOString()
  const ev: SosEvent = {
    ...data,
    id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    ashaId: owner,
    createdAt: now,
    steps: {},
    called: null,
    facility: null,
    outcome: null,
    closedAt: null,
    ackAt: null,
    ackBy: null,
    updatedAt: now,
    syncState: 'pending',
  }
  put(ev)
  return ev
}

/** Change an emergency (a step, the number called, the facility, the outcome). */
export function updateSos(id: string, change: Partial<Pick<SosEvent, 'called' | 'facility' | 'outcome' | 'closedAt'>> & { step?: SosStep }): void {
  const ev = getSos(id)
  if (!ev) return
  const now = new Date().toISOString()
  const { step, ...rest } = change
  const steps = step && !ev.steps[step] ? { ...ev.steps, [step]: now } : ev.steps
  put({ ...ev, ...rest, steps, updatedAt: now, syncState: 'pending' })
}

/** Back-compat name used by older code. */
export const markSosStep = (id: string, step: SosStep) => updateSos(id, { step })

export function pendingSos(): SosEvent[] {
  return all.filter((s) => s.syncState === 'pending' && (owner === null || s.ashaId === owner))
}

/** The register stored these; `acks` carries ANM acknowledgements for any of her events. */
export function markSosSynced(sent: { id: string; updatedAt: string }[], acks: { id: string; ackAt: string; ackBy: string | null }[]): void {
  const done = new Map(sent.map((s) => [s.id, s.updatedAt]))
  const ackMap = new Map(acks.map((a) => [a.id, a]))
  const changed: SosEvent[] = []
  all = all.map((s) => {
    let next = s
    if (done.get(s.id) === s.updatedAt) next = { ...next, syncState: 'synced' }
    const ack = ackMap.get(s.id)
    if (ack && !s.ackAt) next = { ...next, ackAt: ack.ackAt, ackBy: ack.ackBy }
    if (next !== s) changed.push(next)
    return next
  })
  if (changed.length) {
    void putAll('sos', changed)
    emit()
  }
}
