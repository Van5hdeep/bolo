import { describe, expect, it } from 'vitest'
import { buildSeed, womanIdFor as seedWomanId } from '../scripts/seed-data.ts'
import { womanIdFor } from '../src/domain/register'
import { emptyVisit } from '../src/domain/schema'
import { groupWomen } from '../src/components/AnmWomen'
import { summariseWomen } from '../server/registryRoutes.ts'
import type { RegistryRecord } from '../server/registry.ts'

const NOW = new Date(2026, 11, 13, 12, 0, 0)
const asRecords = () => buildSeed(NOW).map((r) => ({ ...r, receivedAt: r.updatedAt, ackAt: null, ackBy: null, review: null }) as RegistryRecord)

describe('demo seed', () => {
  it('uses the same woman ids as the app', () => {
    expect(seedWomanId('Sunita Devi', 4)).toBe(womanIdFor('Sunita Devi', 4))
    expect(seedWomanId('Anita Kumari', 5)).toBe(womanIdFor('Anita Kumari', 5))
  })

  it('has four women, three visits, one CLOSED emergency (to rate) and no notes', () => {
    const recs = buildSeed(NOW)
    expect(recs.filter((r) => r.kind === 'woman')).toHaveLength(4)
    expect(recs.filter((r) => r.kind === 'visit')).toHaveLength(3)
    expect(recs.filter((r) => r.kind === 'sos')).toHaveLength(1)
    expect(recs.some((r) => r.kind === 'message')).toBe(false)
    expect(new Set(recs.map((r) => r.id)).size).toBe(recs.length)
  })

  it('every visit carries every field of a real visit', () => {
    for (const r of buildSeed(NOW).filter((x) => x.kind === 'visit')) {
      for (const k of Object.keys(emptyVisit())) expect(r.data, k).toHaveProperty(k)
    }
  })

  it('Pooja is high risk (Hb 8.9), Sunita and Kamla are not', () => {
    const visit = (id: string) => buildSeed(NOW).find((r) => r.id === id)?.data as { highRisk: boolean; riskFactors: string[] }
    expect(visit('seed-v-pooja').highRisk).toBe(true)
    expect(visit('seed-v-pooja').riskFactors).toContain('anaemia')
    expect(visit('seed-v-sunita').highRisk).toBe(false)
    expect(visit('seed-v-kamla').highRisk).toBe(false)
  })

  it('the phones hear of all four women; Anita has no visit, Kamla is Rekha\'s', () => {
    const women = summariseWomen(asRecords())
    expect(women.map((w) => w.name).sort()).toEqual(['Anita Kumari', 'Kamla Devi', 'Pooja Kumari', 'Sunita Devi'])
    const by = (n: string) => women.find((w) => w.name === n)
    expect(by('Anita Kumari')).toMatchObject({ ashaId: '1101', visitCount: 0, lastVisitDate: null })
    expect(by('Kamla Devi')).toMatchObject({ ashaId: '1102', visitCount: 1, lastVisitDate: '2026-12-10' })
    expect(by('Sunita Devi')?.lastVisitDate).toBe('2026-11-23')
    expect(by('Pooja Kumari')?.lastVisitDate).toBe('2026-12-03')
    // the phone must be told she is high risk, so the Logbook can show it
    expect(by('Pooja Kumari')?.lastVisit).toMatchObject({ highRisk: true })
  })

  it('the ANM sees all four women, Anita with no visit', () => {
    const groups = groupWomen(asRecords())
    expect(groups.map((g) => g.name).sort()).toEqual(['Anita Kumari', 'Kamla Devi', 'Pooja Kumari', 'Sunita Devi'])
    expect(groups.find((g) => g.name === 'Anita Kumari')).toMatchObject({ active: [], hasRecord: true, ashaId: '1101' })
  })
})

describe('the seed script loads under plain Node', () => {
  it('scripts/seed-data.ts imports without a bundler (extensionless imports would break node scripts/seed-demo.ts)', async () => {
    const { execFileSync } = await import('node:child_process')
    const out = execFileSync(process.execPath, ['-e', "import('./scripts/seed-data.ts').then((m) => console.log(m.buildSeed().length))"], { cwd: process.cwd(), encoding: 'utf8' })
    expect(out.trim()).toBe('8')
  })
})

describe('the seeded closed emergency is ready to rate', () => {
  const sos = () => buildSeed(NOW).find((r) => r.kind === 'sos') as ReturnType<typeof buildSeed>[number]
  it('belongs to a demo ASHA and is closed as admitted, not open', () => {
    expect(sos()).toMatchObject({ ashaId: '1101', anmId: '2001' })
    expect(sos().data).toMatchObject({ outcome: 'admitted', beneficiaryId: seedWomanId('Pooja Kumari', 2), womanName: 'Pooja Kumari', called: '108' })
    expect(typeof sos().data.closedAt).toBe('string')
  })
  it('has no device-only fields, and updatedAt equals closedAt', () => {
    for (const k of ['syncState', 'ackAt', 'ackBy']) expect(sos().data).not.toHaveProperty(k)
    expect(sos().updatedAt).toBe(sos().data.closedAt)
  })
  it('help arrived 14 minutes after the call, so the ANM card shows it green', () => {
    const steps = sos().data.steps as Record<string, string>
    expect(Math.round((Date.parse(steps.arrived) - Date.parse(steps.called)) / 60000)).toBe(14)
  })
  it('can be rated through the same rules the server uses', async () => {
    const { isRatableCase } = await import('../src/domain/rating')
    expect(isRatableCase(sos().data as { closedAt: string; outcome: string }, sos().ashaId)).toBe(true)
  })
})
