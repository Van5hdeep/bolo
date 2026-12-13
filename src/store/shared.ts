/**
 * What the ASHA's phone learns from the ANM register on each sync, kept on the device so it
 * works offline: the sub-centre's women (who belongs to which ASHA, and each one's latest visit)
 * and the ANM's notes to this ASHA, with her replies waiting to be sent.
 */
import type { ComparableVisit, Finding } from '../domain/compare'
import type { Woman } from '../domain/types'
import type { Rating } from '../domain/rating'
import type { VisitCheck } from '../domain/verify'
import { userById } from '../data/demoUsers'

export interface SharedWoman {
  id: string
  name: string
  ward: number | null
  husbandName: string | null
  ashaId: string | null
  status: string
  visitCount: number
  lastVisitDate: string | null
  lastVisit: ComparableVisit | null
}

export type ReplyCode = 'right' | 'recheck' | 'different'

export interface AnmNote {
  id: string
  text: string
  beneficiaryId: string | null
  womanName: string | null
  visitId: string | null
  findings: Finding[]
  fromId: string
  createdAt: string
  reply: { code: ReplyCode; at: string } | null
  readAt: string | null
  /** set when the ANM rated the ASHA's care after a closed emergency; the note's text is then the ANM's own words */
  rating?: Rating | null
}

interface Saved {
  women: SharedWoman[]
  notes: AnmNote[]
  /** the ANM's check of each of her visits the register holds (the phone may not hold them all) */
  checks: VisitCheck[]
  /** replies and "read" marks not yet sent */
  outReplies: { id: string; code: ReplyCode; at: string }[]
  outRead: string[]
}

const empty = (): Saved => ({ women: [], notes: [], checks: [], outReplies: [], outRead: [] })
let owner: string | null = null
let state: Saved = empty()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
const key = (ashaId: string) => `bolo.shared.${ashaId}`

function persist() {
  if (!owner) return
  try {
    localStorage.setItem(key(owner), JSON.stringify(state))
  } catch {
    // storage full or unavailable: kept for this session only
  }
}

export function setSharedOwner(ashaId: string | null): void {
  owner = ashaId
  state = empty()
  if (ashaId) {
    try {
      const raw = localStorage.getItem(key(ashaId))
      if (raw) state = { ...empty(), ...(JSON.parse(raw) as Partial<Saved>) }
    } catch {
      state = empty()
    }
  }
  emit()
}

export function onSharedChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const sharedWomen = (): SharedWoman[] => state.women
export const visitChecks = (): VisitCheck[] => state.checks

/** Newest first; a reply she made but has not sent yet shows as made. */
export function listNotes(): AnmNote[] {
  const pending = new Map(state.outReplies.map((r) => [r.id, r]))
  const read = new Set(state.outRead)
  return state.notes
    .map((n) => ({
      ...n,
      reply: pending.has(n.id) ? { code: pending.get(n.id)!.code, at: pending.get(n.id)!.at } : n.reply,
      readAt: n.readAt ?? (read.has(n.id) ? 'pending' : null),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** A note counts until it is read and answered. A rating has no reply to give, so it counts only until it is read. */
export const unreadCount = (): number => listNotes().filter((n) => (n.rating ? !n.readAt : !n.readAt || !n.reply)).length

export function markNotesRead(ids: string[]): void {
  const fresh = ids.filter((id) => !state.outRead.includes(id) && !state.notes.find((n) => n.id === id)?.readAt)
  if (!fresh.length) return
  state = { ...state, outRead: [...state.outRead, ...fresh] }
  persist()
  emit()
}

export function replyToNote(id: string, code: ReplyCode): void {
  state = { ...state, outReplies: [...state.outReplies.filter((r) => r.id !== id), { id, code, at: new Date().toISOString() }] }
  persist()
  emit()
}

/** For the sync request. */
export const outgoing = () => ({ replies: state.outReplies, read: state.outRead })

/** The register answered: take its lists and forget what it has now got. */
export function applySyncReply(women: SharedWoman[] | undefined, notes: AnmNote[] | undefined, sent: { replies: { id: string }[]; read: string[] }, checks?: VisitCheck[]): void {
  const sentReplies = new Set(sent.replies.map((r) => r.id))
  const sentRead = new Set(sent.read)
  state = {
    women: women ?? state.women,
    notes: notes ?? state.notes,
    checks: checks ?? state.checks,
    outReplies: state.outReplies.filter((r) => !sentReplies.has(r.id)),
    outRead: state.outRead.filter((id) => !sentRead.has(id)),
  }
  persist()
  emit()
}

/**
 * Her register for matching names: her own women (from her saved visits) plus every woman of the
 * sub-centre the ANM register knows, each marked as hers or another ASHA's. A later visit by
 * someone else (a cover visit) becomes the one a new visit is checked against.
 */
const numOr = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const strOr = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

export function mergeRegister(own: Woman[], shared: SharedWoman[], me: string): Woman[] {
  const byId = new Map(own.map((w) => [w.id, { ...w }]))
  for (const s of shared) {
    const mine = !s.ashaId || s.ashaId === me
    const ashaName = s.ashaId ? (userById(s.ashaId)?.name ?? s.ashaId) : null
    const w = byId.get(s.id)
    if (w) {
      w.ashaId = s.ashaId
      w.ashaName = ashaName
      w.mine = mine
      const ownDate = typeof w.lastVisit?.visitDate === 'string' ? w.lastVisit.visitDate : ''
      if (s.lastVisit && (s.lastVisitDate ?? '') > ownDate) {
        w.lastVisit = s.lastVisit
        w.lastVisitDate = s.lastVisitDate
      }
      w.visitCount = Math.max(w.visitCount, s.visitCount)
    } else {
      const lv = s.lastVisit
      byId.set(s.id, {
        id: s.id,
        name: s.name,
        ward: s.ward,
        // her details as of her latest visit in the register, so a cover visit carries them over too
        age: numOr(lv?.age),
        husbandName: s.husbandName ?? strOr(lv?.husbandName),
        mobile: null,
        lmpDate: strOr(lv?.lmpDate),
        gravida: numOr(lv?.gravida),
        para: numOr(lv?.para),
        previousCaesarean: typeof lv?.previousCaesarean === 'boolean' ? lv.previousCaesarean : null,
        heightCm: numOr(lv?.heightCm),
        rchId: strOr(lv?.rchId),
        visitCount: s.visitCount,
        lastVisitDate: s.lastVisitDate,
        ashaId: s.ashaId,
        ashaName,
        mine,
        lastVisit: s.lastVisit,
      })
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}
