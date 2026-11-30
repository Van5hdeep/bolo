import type { Visit } from '../domain/types'

const KEY = 'bolo.visits.v1'

export interface SavedVisit extends Visit {
  /** unique id for the saved record */
  id: string
  /** ISO timestamp */
  savedAt: string
}

function read(): SavedVisit[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as SavedVisit[]) : []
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
  }
  write([...read(), record])
  return record
}

export function clearVisits(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
}
