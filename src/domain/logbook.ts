/**
 * The Logbook: "who are my women, who needs me, what happened to each". Pure, so it is easy to test.
 * Built only from what is already on the phone: the register, her saved visits, her emergencies
 * and the ANM's notes.
 */
import type { SosEvent } from '../store/sos'
import type { AnmNote, SharedWoman } from '../store/shared'
import type { Visit, Woman } from './types'

export type LogFilter = 'all' | 'high' | 'emergency' | 'due'

/** No visit for this many days: she is due. */
export const DUE_AFTER_DAYS = 30

export interface LogRow {
  womanId: string
  name: string
  ward: number | null
  /** month of pregnancy at her latest visit */
  month: number | null
  lastVisitDate: string | null
  /** whole calendar days since the latest visit; null if never visited */
  daysAgo: number | null
  /** false: she belongs to another ASHA and this worker covered for her */
  mine: boolean
  ashaName: string | null
  high: boolean
  emergency: boolean
  note: boolean
  due: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNum = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000)

/** Whole calendar days from `iso` (YYYY-MM-DD) to today, by the local date. */
export function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null
  const d = dayNum(iso)
  return Number.isFinite(d) ? dayNum(localIso(now)) - d : null
}

/** The same test the Dashboard uses: the latest visit is marked high risk. */
export function visitIsHighRisk(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false
  const x = v as { highRisk?: unknown; referral?: { needed?: unknown } }
  return x.highRisk === true || x.referral?.needed === true
}

const monthOf = (v: unknown): number | null => {
  const m = (v as { gestationMonth?: unknown } | null | undefined)?.gestationMonth
  return typeof m === 'number' ? m : null
}

export interface LogbookVisit {
  beneficiaryId: string | null
}

/**
 * One row per woman: hers first, then the ones she covered. Women of another ASHA she has never
 * visited are left out.
 */
export function logbookRows(register: Woman[], visits: LogbookVisit[], sos: SosEvent[], notes: AnmNote[], now: Date = new Date()): LogRow[] {
  const visitedByMe = new Set(visits.map((v) => v.beneficiaryId).filter((id): id is string => !!id))
  const openSos = new Set(sos.filter((s) => !s.closedAt && s.beneficiaryId).map((s) => s.beneficiaryId as string))
  const unread = new Set(notes.filter((n) => !n.readAt && n.beneficiaryId).map((n) => n.beneficiaryId as string))

  const rows: LogRow[] = []
  for (const w of register) {
    const mine = w.mine !== false
    if (!mine && !visitedByMe.has(w.id)) continue
    const daysAgo = daysSince(w.lastVisitDate, now)
    rows.push({
      womanId: w.id,
      name: w.name,
      ward: w.ward,
      month: monthOf(w.lastVisit),
      lastVisitDate: w.lastVisitDate,
      daysAgo,
      mine,
      ashaName: w.ashaName ?? null,
      high: visitIsHighRisk(w.lastVisit),
      emergency: openSos.has(w.id),
      note: unread.has(w.id),
      due: daysAgo == null || daysAgo > DUE_AFTER_DAYS,
    })
  }
  const urgency = (r: LogRow) => (r.emergency ? 3 : 0) + (r.high ? 2 : 0) + (r.due ? 1 : 0)
  return rows.sort((a, b) => Number(b.mine) - Number(a.mine) || urgency(b) - urgency(a) || a.name.localeCompare(b.name))
}

export function filterRows(rows: LogRow[], f: LogFilter): LogRow[] {
  return f === 'all' ? rows : rows.filter((r) => (f === 'high' ? r.high : f === 'emergency' ? r.emergency : r.due))
}

export function filterCounts(rows: LogRow[]): Record<LogFilter, number> {
  return {
    all: rows.length,
    high: filterRows(rows, 'high').length,
    emergency: filterRows(rows, 'emergency').length,
    due: filterRows(rows, 'due').length,
  }
}

// ---------- one woman's timeline

export type TimelineItem =
  | { type: 'visit'; at: string; visit: Partial<Visit> & { id?: string; visitDate?: string }; byMe: boolean; ashaId: string | null }
  | { type: 'sos'; at: string; sos: SosEvent }
  | { type: 'note'; at: string; note: AnmNote }

interface TimelineVisit extends Partial<Visit> {
  id?: string
  savedAt?: string
  ashaId?: string | null
}

/**
 * Her visits (the ones this worker saved, plus the latest by another ASHA if the register has it),
 * her emergencies and the ANM's notes about her, newest first.
 */
export function timelineFor(
  womanId: string,
  me: string | null,
  visits: TimelineVisit[],
  shared: SharedWoman | undefined,
  sos: SosEvent[],
  notes: AnmNote[],
): TimelineItem[] {
  const items: TimelineItem[] = []
  for (const v of visits) {
    if (v.beneficiaryId !== womanId) continue
    items.push({ type: 'visit', at: v.savedAt ?? v.visitDate ?? '', visit: v, byMe: true, ashaId: v.ashaId ?? me })
  }
  // the register's latest visit, when this phone does not hold it (another ASHA's, or one saved before a reinstall)
  const lv = shared?.lastVisit as (TimelineVisit & { savedAt?: string }) | null | undefined
  if (lv && !visits.some((v) => v.beneficiaryId === womanId && v.visitDate === lv.visitDate)) {
    items.push({ type: 'visit', at: lv.savedAt ?? lv.visitDate ?? '', visit: lv, byMe: lv.ashaId === me, ashaId: lv.ashaId ?? null })
  }
  for (const s of sos) if (s.beneficiaryId === womanId) items.push({ type: 'sos', at: s.createdAt, sos: s })
  for (const n of notes) if (n.beneficiaryId === womanId) items.push({ type: 'note', at: n.createdAt, note: n })
  return items.sort((a, b) => b.at.localeCompare(a.at))
}
