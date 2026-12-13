/**
 * The clean demo set for ANM 2001 (Rampur). Pure: builds the records, writes nothing.
 * Shaped like what /api/sync stores: a `woman` record per woman, and a `visit` record per visit
 * (a saved visit without its device-only fields). Imports use explicit .ts paths so plain Node can load this.
 */
import { evaluateDanger } from '../src/domain/dangerRules.ts'
import { emptyVisit } from '../src/domain/schema.ts'
import type { Visit } from '../src/domain/types.ts'
import { womanRecordId } from '../server/registry.ts'
import type { NewRecord } from '../server/registry.ts'

export const SEED_ANM = '2001'

/** Same rule as womanIdFor in src/domain/register.ts (a test keeps the two equal). */
export function womanIdFor(name: string, ward: number | null): string {
  const slug =
    name
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'woman'
  return `w:${slug}:${ward ?? ''}`
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysBefore = (now: Date, n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 10, 0, 0)
const daysAfter = (now: Date, n: number) => daysBefore(now, -n)

interface Seed {
  key: string
  name: string
  ward: number
  husband: string
  asha: string
  /** a visit this many days ago, or none */
  visit?: { daysAgo: number; month: number; fields: Partial<Visit> }
}

const SEEDS: Seed[] = [
  {
    key: 'sunita',
    name: 'Sunita Devi',
    ward: 4,
    husband: 'Ramesh Kumar',
    asha: '1101',
    visit: {
      daysAgo: 20,
      month: 5,
      fields: { age: 24, gravida: 2, para: 1, previousCaesarean: false, bpSystolic: 112, bpDiastolic: 72, weightKg: 58, heightCm: 156, hbTested: true, hb: 11.8, urineTest: 'normal', ttDoses: '2', ifaStatus: 'has_tablets', fetalMovement: 'felt', placeOfDelivery: 'govt_hospital' },
    },
  },
  {
    key: 'pooja',
    name: 'Pooja Kumari',
    ward: 2,
    husband: 'Sanjay Singh',
    asha: '1101',
    visit: {
      daysAgo: 10,
      month: 7,
      // Hb 8.9: the danger rules mark her high risk (anaemia), so the Logbook and dashboard show a red chip
      fields: { age: 22, gravida: 1, para: 0, previousCaesarean: false, bpSystolic: 118, bpDiastolic: 76, weightKg: 52, heightCm: 150, hbTested: true, hb: 8.9, urineTest: 'normal', ttDoses: '2', ifaStatus: 'finished', fetalMovement: 'felt', placeOfDelivery: 'phc_chc' },
    },
  },
  {
    key: 'kamla',
    name: 'Kamla Devi',
    ward: 3,
    husband: 'Vijay Yadav',
    asha: '1102',
    visit: {
      daysAgo: 3,
      month: 6,
      // Td 2 doses: when Kavita covers for Rekha and records fewer, the check against her last visit fires
      fields: { age: 28, gravida: 3, para: 2, previousCaesarean: false, bpSystolic: 110, bpDiastolic: 70, weightKg: 61, heightCm: 155, hbTested: true, hb: 11.2, urineTest: 'normal', ttDoses: '2', ifaStatus: 'has_tablets', fetalMovement: 'felt', placeOfDelivery: 'govt_hospital' },
    },
  },
  { key: 'anita', name: 'Anita Kumari', ward: 5, husband: 'Mohan Lal', asha: '1101' },
]

/** About the middle of month `m`, counted back from the visit date. */
const lmpFor = (visit: Date, m: number) => isoDay(new Date(visit.getFullYear(), visit.getMonth(), visit.getDate() - ((m - 1) * 30 + 15)))

/** Pooja's emergency three days ago: help came in 14 min, she was admitted and it was closed two days ago, so the ANM can rate her ASHA. */
export const SEED_SOS_ID = 'seed-s-pooja'

function closedCase(now: Date): NewRecord {
  const at = daysBefore(now, 3)
  const plus = (min: number) => new Date(at.getTime() + min * 60_000).toISOString()
  const closedAt = daysBefore(now, 2).toISOString()
  const ward = 2
  return {
    id: SEED_SOS_ID,
    kind: 'sos',
    ashaId: '1101',
    anmId: SEED_ANM,
    updatedAt: closedAt,
    // the same fields the phone sends for an emergency (without its device-only ones)
    data: {
      id: SEED_SOS_ID,
      ashaId: '1101',
      beneficiaryId: womanIdFor('Pooja Kumari', ward),
      visitId: 'seed-v-pooja',
      womanName: 'Pooja Kumari',
      ward,
      gestationMonth: 7,
      bp: '118/76',
      hb: 8.9,
      signs: ['bleeding'],
      level: 'now',
      createdAt: plus(0),
      steps: { called: plus(2), arrived: plus(16), left: plus(25), reached: plus(60), seen: plus(90) },
      called: '108',
      facility: 'district',
      outcome: 'admitted',
      closedAt,
      updatedAt: closedAt,
    },
  }
}

export function buildSeed(now: Date = new Date()): NewRecord[] {
  const out: NewRecord[] = []
  const stamp = now.toISOString()
  for (const s of SEEDS) {
    const beneficiaryId = womanIdFor(s.name, s.ward)
    out.push({
      id: womanRecordId(beneficiaryId),
      kind: 'woman',
      ashaId: s.asha,
      anmId: SEED_ANM,
      updatedAt: stamp,
      data: { beneficiaryId, name: s.name, ward: s.ward, husbandName: s.husband, status: 'confirmed', createdBy: s.asha, createdAt: stamp },
    })
    if (!s.visit) continue
    const at = daysBefore(now, s.visit.daysAgo)
    const base: Visit = {
      ...emptyVisit(),
      beneficiaryId,
      spokenName: s.name,
      spokenWard: s.ward,
      visitDate: isoDay(at),
      ancVisitNo: 1,
      husbandName: s.husband,
      lmpDate: lmpFor(at, s.visit.month),
      gestationMonth: s.visit.month,
      nextVisitDate: isoDay(daysAfter(now, 30 - s.visit.daysAgo)),
      ...s.visit.fields,
    }
    // the same rules a real save runs
    const danger = evaluateDanger(base)
    const visit: Visit = { ...base, referral: danger.referral, highRisk: danger.highRisk, riskFactors: danger.riskFactors }
    const savedAt = at.toISOString()
    out.push({
      id: `seed-v-${s.key}`,
      kind: 'visit',
      ashaId: s.asha,
      anmId: SEED_ANM,
      updatedAt: savedAt,
      data: { ...visit, id: `seed-v-${s.key}`, savedAt, status: 'submitted', submittedAt: savedAt, ashaId: s.asha, updatedAt: savedAt },
    })
  }
  out.push(closedCase(now))
  return out
}
