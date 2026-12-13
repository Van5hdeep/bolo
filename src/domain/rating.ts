/**
 * The ANM's rating of an ASHA's care after a closed emergency (a few days after discharge she calls the woman
 * and scores the help). Pure helpers: the stars as text, and what the ASHA's dashboard shows.
 */
import type { Lang } from './types'

export interface Rating {
  stars: number
  sosId: string
  comment: string | null
  lang: Lang
}

/** A note from the ANM that may carry a rating. */
export interface RatedNote {
  rating?: Rating | null
  womanName?: string | null
  createdAt: string
}

/** ★★★★☆ for 4. */
export const starsText = (stars: number): string => {
  const n = Math.max(0, Math.min(5, Math.round(stars)))
  return '★'.repeat(n) + '☆'.repeat(5 - n)
}

/** The outcomes that count as the woman cared for (a false alarm is not rated). */
export const RATABLE_OUTCOMES = ['admitted', 'delivered', 'referred_higher', 'sent_home'] as const
export const isRatableCase = (d: { closedAt?: unknown; outcome?: unknown }, ashaId: string | null): boolean =>
  !!ashaId && typeof d.closedAt === 'string' && (RATABLE_OUTCOMES as readonly string[]).includes(String(d.outcome))

export interface RatingSummary {
  count: number
  /** one decimal, or null with no ratings */
  average: number | null
  /** the newest rating, with the ANM's words if she gave any */
  latest: { stars: number; comment: string | null; womanName: string | null; at: string } | null
}

export function ratingSummary(notes: RatedNote[]): RatingSummary {
  const rated = notes.filter((n): n is RatedNote & { rating: Rating } => !!n.rating && Number.isFinite(n.rating.stars))
  if (!rated.length) return { count: 0, average: null, latest: null }
  const newest = [...rated].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const average = Math.round((rated.reduce((sum, n) => sum + n.rating.stars, 0) / rated.length) * 10) / 10
  return {
    count: rated.length,
    average,
    latest: { stars: newest.rating.stars, comment: newest.rating.comment?.trim() || null, womanName: newest.womanName ?? null, at: newest.createdAt },
  }
}
