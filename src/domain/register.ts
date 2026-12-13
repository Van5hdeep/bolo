import { validLmp } from './schema'
import type { ComparableVisit } from './compare'
import type { SourceKey, Visit, Woman } from './types'

const slug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '') || 'woman'

/** Stable id for a woman: her name and ward as the worker said them. */
export function womanIdFor(name: string, ward: number | null): string {
  return `w:${slug(name)}:${ward ?? ''}`
}

/** The person-level fields a new visit may carry over from her earlier visits. */
export const CARRY_OVER = ['age', 'husbandName', 'mobile', 'lmpDate', 'gravida', 'para', 'previousCaesarean', 'heightCm', 'rchId'] as const

type RegisterVisit = Pick<Visit, 'beneficiaryId' | 'spokenName' | 'spokenWard' | 'visitDate' | 'ancVisitNo'> &
  Pick<Visit, (typeof CARRY_OVER)[number]> & { savedAt?: string }

/**
 * The worker's register, built only from visits she has saved. Each field is the latest value
 * she gave; nothing is ever filled in from anywhere else.
 */
export function buildRegister(visits: RegisterVisit[]): Woman[] {
  const byWoman = new Map<string, RegisterVisit[]>()
  for (const v of visits) {
    if (!v.beneficiaryId) continue
    byWoman.set(v.beneficiaryId, [...(byWoman.get(v.beneficiaryId) ?? []), v])
  }
  const out: Woman[] = []
  for (const [id, list] of byWoman) {
    const newestFirst = [...list].sort((a, b) => (b.savedAt ?? b.visitDate).localeCompare(a.savedAt ?? a.visitDate))
    const latest = <K extends (typeof CARRY_OVER)[number]>(k: K): RegisterVisit[K] | null => {
      for (const v of newestFirst) if (v[k] != null) return v[k]
      return null
    }
    out.push({
      id,
      name: newestFirst[0].spokenName ?? '',
      ward: newestFirst.find((v) => v.spokenWard != null)?.spokenWard ?? null,
      age: latest('age'),
      husbandName: latest('husbandName'),
      mobile: latest('mobile'),
      lmpDate: latest('lmpDate'),
      gravida: latest('gravida'),
      para: latest('para'),
      previousCaesarean: latest('previousCaesarean'),
      heightCm: latest('heightCm'),
      rchId: latest('rchId'),
      visitCount: list.length,
      lastVisitDate: newestFirst[0].visitDate,
      lastVisit: newestFirst[0] as unknown as ComparableVisit,
    })
  }
  return out.filter((w) => w.name).sort((a, b) => a.name.localeCompare(b.name))
}

/** Copy her earlier details into a new visit. They stay marked as coming from her record. */
export function carryOver(visit: Visit, woman: Woman): Visit {
  const next: Visit = structuredClone(visit)
  const mark = (k: SourceKey) => {
    next.source[k] = { source: 'record', confidence: 1 }
  }
  if (next.age == null && woman.age != null) ((next.age = woman.age), mark('age'))
  if (next.husbandName == null && woman.husbandName != null) ((next.husbandName = woman.husbandName), mark('husbandName'))
  if (next.mobile == null && woman.mobile != null) ((next.mobile = woman.mobile), mark('mobile'))
  if (next.lmpDate == null && woman.lmpDate != null && validLmp(woman.lmpDate, next.visitDate)) {
    next.lmpDate = woman.lmpDate
    mark('lmpDate')
  }
  if (next.gravida == null && woman.gravida != null) ((next.gravida = woman.gravida), mark('gravida'))
  if (next.para == null && woman.para != null) ((next.para = woman.para), mark('para'))
  if (next.heightCm == null && woman.heightCm != null) ((next.heightCm = woman.heightCm), mark('heightCm'))
  if (next.rchId == null && woman.rchId != null) ((next.rchId = woman.rchId), mark('rchId'))
  if (next.previousCaesarean == null && woman.previousCaesarean != null) {
    next.previousCaesarean = woman.previousCaesarean
    mark('previousCaesarean')
  }
  return next
}
