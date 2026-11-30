import { emptyVisit } from '../domain/schema'
import type { Visit } from '../domain/types'

const KEY = 'bolo.visits.v2'
/** Earlier versions stored demo visits for sample women; they are removed, never shown. */
const OLD_KEYS = ['bolo.visits.v1']

export type VisitStatus = 'saved' | 'submitted'

export interface SavedVisit extends Visit {
  /** unique id for the saved record */
  id: string
  /** ISO timestamp */
  savedAt: string
  status: VisitStatus
  /** ISO timestamp, set when marked submitted */
  submittedAt: string | null
}

function read(): SavedVisit[] {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k)
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    // fill any field a record saved before a newer version does not have
    return (parsed as Partial<SavedVisit>[]).map((p) => ({
      ...emptyVisit(),
      ...p,
      id: p.id ?? `v${Math.random().toString(36).slice(2, 10)}`,
      savedAt: p.savedAt ?? new Date().toISOString(),
      status: p.status === 'submitted' ? 'submitted' : 'saved',
      submittedAt: p.submittedAt ?? null,
    }))
  } catch {
    return []
  }
}

function write(list: SavedVisit[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

/** Newest first. */
export function listVisits(): SavedVisit[] {
  return read().sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

export function saveVisit(visit: Visit): SavedVisit {
  const record: SavedVisit = {
    ...visit,
    id: `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    savedAt: new Date().toISOString(),
    status: 'saved',
    submittedAt: null,
  }
  write([...read(), record])
  return record
}

/** Mark visits submitted (ready to send to the ANM). Nothing leaves the device. */
export function submitVisits(ids: string[]): void {
  const now = new Date().toISOString()
  write(read().map((v) => (ids.includes(v.id) && v.status === 'saved' ? { ...v, status: 'submitted', submittedAt: now } : v)))
}

/** Remove one saved visit for good. */
export function deleteVisit(id: string): void {
  write(read().filter((v) => v.id !== id))
}

export function clearVisits(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
}
