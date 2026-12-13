/**
 * The ANM's check of a visit, kept in the `review` of its register record (no table change).
 * A check is after the fact, never a gate: visits reach the ANM when they sync, and she marks each one
 * Verified or Sent back later.
 *
 * A visit counts as verified (or sent back) only while the check was made on the copy the register holds now:
 * `verifiedFor` is the visit's `updatedAt` at that moment, so if the ASHA's copy changes the tick drops by itself.
 *
 * Only `import type` here: the server loads this file with plain Node too.
 */
import type { Finding } from './compare'

export interface Review {
  setAsideAt?: string
  setAsideBy?: string
  verifiedAt?: string
  verifiedBy?: string
  /** the visit's updatedAt when it was verified */
  verifiedFor?: string
  sentBackAt?: string
  sentBackBy?: string
  sentBackNote?: string
  /** the visit's updatedAt when it was sent back */
  sentBackFor?: string
}

export interface Reviewable {
  updatedAt: string
  review?: Review | null
}

/** Compared as moments, not text: Supabase writes the same instant as `…+00:00`, the phone as `…Z`. */
const sameMoment = (a: string | undefined, b: string | undefined): boolean => {
  if (!a || !b) return false
  const x = Date.parse(a)
  const y = Date.parse(b)
  return Number.isFinite(x) && Number.isFinite(y) && x === y
}

export const isSetAside = (r: Reviewable): boolean => !!r.review?.setAsideAt
export const isVerified = (r: Reviewable): boolean => !!r.review?.verifiedAt && sameMoment(r.review.verifiedFor, r.updatedAt)
export const isSentBack = (r: Reviewable): boolean => !!r.review?.sentBackAt && sameMoment(r.review.sentBackFor, r.updatedAt)

/** Safe for "Verify all": nothing to resolve first, and not already decided or set aside. */
export function isClean(findings: Finding[], r: Reviewable): boolean {
  return findings.length === 0 && !isSetAside(r) && !isVerified(r) && !isSentBack(r)
}

/** `null` when nothing is left, so a plain visit has no review at all. */
const tidy = (r: Review): Review | null => (Object.keys(r).length ? r : null)

const without = <K extends keyof Review>(r: Review, keys: K[]): Review => {
  const next = { ...r }
  for (const k of keys) delete next[k]
  return next
}
const VERIFIED_KEYS = ['verifiedAt', 'verifiedBy', 'verifiedFor'] as const
const SENT_BACK_KEYS = ['sentBackAt', 'sentBackBy', 'sentBackNote', 'sentBackFor'] as const
const SET_ASIDE_KEYS = ['setAsideAt', 'setAsideBy'] as const

/** Every change merges into what is there: a verification is never wiped by a set-aside, or the reverse. */
export function withVerified(review: Review | null | undefined, now: string, by: string, updatedAt: string): Review {
  return { ...without(review ?? {}, [...SENT_BACK_KEYS]), verifiedAt: now, verifiedBy: by, verifiedFor: updatedAt }
}
export function withSentBack(review: Review | null | undefined, now: string, by: string, note: string, updatedAt: string): Review {
  return { ...without(review ?? {}, [...VERIFIED_KEYS]), sentBackAt: now, sentBackBy: by, sentBackNote: note, sentBackFor: updatedAt }
}
export function withSetAside(review: Review | null | undefined, now: string, by: string): Review {
  return { ...(review ?? {}), setAsideAt: now, setAsideBy: by }
}
export function withoutSetAside(review: Review | null | undefined): Review | null {
  return tidy(without(review ?? {}, [...SET_ASIDE_KEYS]))
}

// ---------- what the ASHA's phone is told

/** One of her visits as the register holds it, with the ANM's check. */
export interface VisitCheck {
  id: string
  visitDate: string | null
  verified: boolean
  sentBack: { at: string; note: string } | null
}

export function checkOf(id: string, visitDate: unknown, r: Reviewable): VisitCheck {
  return {
    id,
    visitDate: typeof visitDate === 'string' && visitDate ? visitDate : null,
    verified: isVerified(r),
    sentBack: isSentBack(r) ? { at: r.review?.sentBackAt ?? '', note: r.review?.sentBackNote ?? '' } : null,
  }
}

export interface CheckSummary {
  /** visits dated this month */
  visits: number
  verified: number
  /** all her visits the ANM has sent back, whatever month */
  sentBack: number
}

/** The Dashboard's numbers. `monthKey` is YYYY-MM. */
export function summariseChecks(checks: VisitCheck[], monthKey: string): CheckSummary {
  const month = checks.filter((c) => c.visitDate?.startsWith(monthKey))
  return { visits: month.length, verified: month.filter((c) => c.verified).length, sentBack: checks.filter((c) => c.sentBack).length }
}
