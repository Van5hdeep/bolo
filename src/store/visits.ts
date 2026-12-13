/**
 * Saved visits, on the device first. Every save goes to IndexedDB at once (works with no network)
 * and is marked `pending`; the sync loop (./sync.ts) sends pending records to the ANM register
 * when the device is online and marks them `synced`. Screens read the in-memory copy, so they
 * stay synchronous.
 */
import { emptyVisit } from '../domain/schema'
import type { Visit } from '../domain/types'
import { getAll, putAll, removeAll } from './db'

/** Where visits lived before IndexedDB; moved over once, then removed. */
const LEGACY_KEY = 'bolo.visits.v2'
const OLD_KEYS = ['bolo.visits.v1']

/** saved: on this device, not yet received by the ANM. submitted: the ANM register has it. */
export type VisitStatus = 'saved' | 'submitted'
export type SyncState = 'pending' | 'synced'

export interface SavedVisit extends Visit {
  /** unique id for the saved record, made on the device */
  id: string
  /** ISO timestamp */
  savedAt: string
  status: VisitStatus
  /** ISO timestamp, set when the ANM register confirmed it */
  submittedAt: string | null
  /** the ASHA who recorded it */
  ashaId: string | null
  /** ISO timestamp of the last change, used to settle which copy is newer */
  updatedAt: string
  syncState: SyncState
  /** deleted on the device; kept until the register has been told */
  deleted?: boolean
}

const newId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

let all: SavedVisit[] = []
let owner: string | null = null
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((fn) => fn())

/** Fill any field a record saved by an older version does not have. */
function normalise(p: Partial<SavedVisit>): SavedVisit {
  const savedAt = p.savedAt ?? new Date().toISOString()
  return {
    ...emptyVisit(),
    ...p,
    id: p.id ?? newId(),
    savedAt,
    status: p.status === 'submitted' ? 'submitted' : 'saved',
    submittedAt: p.submittedAt ?? null,
    ashaId: p.ashaId ?? null,
    updatedAt: p.updatedAt ?? savedAt,
    syncState: p.syncState === 'synced' ? 'synced' : 'pending',
  }
}

function readLegacy(): SavedVisit[] {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k)
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Partial<SavedVisit>[]).map(normalise) : []
  } catch {
    return []
  }
}

function persist(records: SavedVisit[]) {
  void putAll('visits', records)
}

/** Load saved visits from IndexedDB, moving any from the old localStorage store first. */
export async function initVisits(): Promise<void> {
  const stored = (await getAll<Partial<SavedVisit>>('visits')).map(normalise)
  const legacy = readLegacy().filter((l) => !stored.some((s) => s.id === l.id))
  if (legacy.length) {
    const ok = await putAll('visits', legacy)
    if (ok) {
      try {
        localStorage.removeItem(LEGACY_KEY)
      } catch {
        // storage unavailable: the copy in IndexedDB is the one used from now on
      }
    }
  }
  all = [...stored, ...legacy]
  emit()
}

/** The logged-in ASHA. Visits saved before login existed are given to the first ASHA who logs in. */
export function setVisitOwner(ashaId: string | null): void {
  owner = ashaId
  if (!ashaId) return emit()
  const unowned = all.filter((v) => v.ashaId === null)
  if (unowned.length) {
    all = all.map((v) => (v.ashaId === null ? { ...v, ashaId, syncState: 'pending' } : v))
    persist(all.filter((v) => v.ashaId === ashaId && unowned.some((u) => u.id === v.id)))
  }
  emit()
}

export function onVisitsChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const visible = (v: SavedVisit) => !v.deleted && (owner === null || v.ashaId === owner)

/** Newest first. */
export function listVisits(): SavedVisit[] {
  return all.filter(visible).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

export function saveVisit(visit: Visit): SavedVisit {
  const now = new Date().toISOString()
  const record: SavedVisit = {
    ...visit,
    id: newId(),
    savedAt: now,
    status: 'saved',
    submittedAt: null,
    ashaId: owner,
    updatedAt: now,
    syncState: 'pending',
  }
  all = [...all, record]
  persist([record])
  emit()
  return record
}

/** Records the register has not got yet (including deletions it must hear about). */
export function pendingVisits(): SavedVisit[] {
  return all.filter((v) => v.syncState === 'pending' && (owner === null || v.ashaId === owner))
}

/** The register confirmed these ids. A change made while sending stays pending. */
export function markVisitsSynced(sent: { id: string; updatedAt: string }[], at: string): void {
  const done = new Map(sent.map((s) => [s.id, s.updatedAt]))
  const changed: SavedVisit[] = []
  const gone: string[] = []
  all = all.flatMap((v) => {
    if (done.get(v.id) !== v.updatedAt) return [v]
    if (v.deleted) {
      gone.push(v.id)
      return []
    }
    const next: SavedVisit = { ...v, syncState: 'synced', status: 'submitted', submittedAt: v.submittedAt ?? at }
    changed.push(next)
    return [next]
  })
  persist(changed)
  void removeAll('visits', gone)
  emit()
}

/**
 * "Send to ANM": visits are sent by themselves when online; this only makes sure the chosen
 * ones are queued. Kept for the Saved screen's button.
 */
export function submitVisits(ids: string[]): void {
  const changed: SavedVisit[] = []
  all = all.map((v) => {
    if (!ids.includes(v.id) || v.syncState === 'pending') return v
    const next: SavedVisit = { ...v, syncState: 'pending' }
    changed.push(next)
    return next
  })
  persist(changed)
  emit()
}

/** Remove one saved visit. If the register already has it, it is told on the next sync. */
export function deleteVisit(id: string): void {
  const v = all.find((x) => x.id === id)
  if (!v) return
  if (v.status === 'saved' && v.submittedAt === null && v.syncState === 'pending' && !v.deleted) {
    // never reached the register: just drop it
    all = all.filter((x) => x.id !== id)
    void removeAll('visits', [id])
  } else {
    const next: SavedVisit = { ...v, deleted: true, syncState: 'pending', updatedAt: new Date().toISOString() }
    all = all.map((x) => (x.id === id ? next : x))
    persist([next])
  }
  emit()
}

export function clearVisits(): void {
  void removeAll(
    'visits',
    all.map((v) => v.id),
  )
  all = []
  try {
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
  emit()
}
