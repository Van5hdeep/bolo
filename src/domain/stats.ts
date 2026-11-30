/** Dashboard numbers, worked out from the worker's saved visits. Pure, so it is easy to test. */
import { buildRegister } from './register'
import type { Visit } from './types'

export interface StatVisit extends Visit {
  id: string
  savedAt: string
  status: 'saved' | 'submitted'
}

export interface FollowUp {
  womanId: string
  name: string
  ward: number | null
  /** the date she was asked to come back (YYYY-MM-DD) */
  date: string
  daysFromToday: number
}

export interface AttentionItem {
  womanId: string
  name: string
  ward: number | null
  /** reason codes: referral reasons first, then risk factors */
  reasons: string[]
  referral: boolean
  visitDate: string
}

export interface Stats {
  total: number
  thisMonth: { recorded: number; submitted: number; pending: number; referrals: number }
  submissionRate: number | null
  women: number
  highRiskWomen: number
  /** women with four or more recorded visits */
  fullAnc: number
  /** women whose first recorded visit was in months 1 to 3 */
  firstTrimester: number
  /** visits saved on each of the last 7 days, oldest first */
  last7: Array<{ date: string; count: number }>
  attention: AttentionItem[]
  followUps: FollowUp[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNum = (s: string) => Math.floor(new Date(`${s}T00:00:00Z`).getTime() / 86_400_000)

export function computeStats(visits: StatVisit[], now: Date = new Date()): Stats {
  const todayIso = iso(now)
  const monthKey = todayIso.slice(0, 7)
  const inMonth = visits.filter((v) => v.visitDate.startsWith(monthKey))
  const submitted = inMonth.filter((v) => v.status === 'submitted').length

  const register = buildRegister(visits)
  const byWoman = new Map<string, StatVisit[]>()
  for (const v of visits) {
    if (!v.beneficiaryId) continue
    byWoman.set(v.beneficiaryId, [...(byWoman.get(v.beneficiaryId) ?? []), v])
  }
  const latest = (list: StatVisit[]) => [...list].sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0]
  const earliest = (list: StatVisit[]) => [...list].sort((a, b) => a.savedAt.localeCompare(b.savedAt))[0]

  let highRisk = 0
  let firstTrimester = 0
  const attention: AttentionItem[] = []
  const followUps: FollowUp[] = []
  for (const w of register) {
    const list = byWoman.get(w.id) ?? []
    const last = latest(list)
    if (last.highRisk) {
      highRisk += 1
      attention.push({
        womanId: w.id,
        name: w.name,
        ward: w.ward,
        reasons: [...last.referral.reasons, ...last.riskFactors],
        referral: last.referral.needed,
        visitDate: last.visitDate,
      })
    }
    const first = earliest(list)
    if (first.gestationMonth != null && first.gestationMonth <= 3) firstTrimester += 1
    if (last.nextVisitDate) {
      followUps.push({
        womanId: w.id,
        name: w.name,
        ward: w.ward,
        date: last.nextVisitDate,
        daysFromToday: dayNum(last.nextVisitDate) - dayNum(todayIso),
      })
    }
  }
  attention.sort((a, b) => Number(b.referral) - Number(a.referral) || b.visitDate.localeCompare(a.visitDate))
  followUps.sort((a, b) => a.daysFromToday - b.daysFromToday)

  const last7: Stats['last7'] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const key = iso(d)
    last7.push({ date: key, count: visits.filter((v) => v.savedAt.startsWith(key) || (!v.savedAt && v.visitDate === key)).length })
  }

  return {
    total: visits.length,
    thisMonth: {
      recorded: inMonth.length,
      submitted,
      pending: inMonth.length - submitted,
      referrals: inMonth.filter((v) => v.referral.needed).length,
    },
    submissionRate: inMonth.length ? submitted / inMonth.length : null,
    women: register.length,
    highRiskWomen: highRisk,
    fullAnc: register.filter((w) => w.visitCount >= 4).length,
    firstTrimester,
    last7,
    attention,
    followUps,
  }
}
