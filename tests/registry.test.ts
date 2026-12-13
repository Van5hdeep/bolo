import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { handleApi } from '../server/handlers.ts'
import type { ApiRequest, ServerEnv } from '../server/handlers.ts'

const enc = new TextEncoder()
let dir: string
let env: ServerEnv

const call = async (path: string, method: string, body?: unknown, query = '') => {
  const req: ApiRequest = {
    method,
    path,
    query: new URLSearchParams(query),
    headers: {},
    body: body === undefined ? new Uint8Array() : enc.encode(JSON.stringify(body)),
  }
  const res = await handleApi(req, env)
  return { status: res.status, data: JSON.parse(typeof res.body === 'string' ? res.body : new TextDecoder().decode(res.body)) }
}

const visit = (id: string, updatedAt: string, extra: Record<string, unknown> = {}) => ({ id, updatedAt, spokenName: 'Sunita Devi', syncState: 'pending', ...extra })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bolo-reg-'))
  // a fresh file per test; the registry is cached per file path
  env = { REGISTRY_FILE: join(dir, `r${Math.random().toString(36).slice(2)}.json`) }
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('ANM register', () => {
  it('stores visits from an ASHA and shows them to her ANM only', async () => {
    const r = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T10:00:00Z')], sos: [] })
    expect(r.status).toBe(200)
    expect(r.data.visits).toEqual([{ id: 'v1', updatedAt: '2026-12-12T10:00:00Z' }])
    const mine = await call('/api/registry', 'GET', undefined, 'anm=N1')
    expect(mine.data.records).toHaveLength(1)
    expect(mine.data.records[0].data.spokenName).toBe('Sunita Devi')
    expect(mine.data.records[0].data.syncState).toBeUndefined()
    const other = await call('/api/registry', 'GET', undefined, 'anm=N2')
    expect(other.data.records).toHaveLength(0)
  })

  it('sending the same record twice keeps one copy, and an older copy never replaces a newer one', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T10:00:00Z', { hb: 9 })] })
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T09:00:00Z', { hb: 5 })] })
    const list = await call('/api/registry', 'GET', undefined, 'anm=N1')
    expect(list.data.records).toHaveLength(1)
    expect(list.data.records[0].data.hb).toBe(9)
  })

  it('a deleted visit is removed from the register', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T10:00:00Z')] })
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T11:00:00Z', { deleted: true })] })
    expect((await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records).toHaveLength(0)
  })

  it('the ANM acknowledges an SOS and the ASHA hears about it on her next sync', async () => {
    const sos = { id: 's1', updatedAt: '2026-12-12T10:00:00Z', womanName: 'Sunita Devi', signs: ['bp_very_high'] }
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', sos: [sos] })
    expect((await call('/api/sos/ack', 'POST', { id: 's1', by: 'N1' })).status).toBe(200)
    const next = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [], sos: [] })
    expect(next.data.acks).toHaveLength(1)
    expect(next.data.acks[0].id).toBe('s1')
    expect(next.data.acks[0].ackBy).toBe('N1')
  })

  it('refuses malformed requests', async () => {
    expect((await call('/api/sync', 'POST', { ashaId: 'A1' })).status).toBe(400)
    expect((await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [{ id: 'bad id!', updatedAt: 'x' }] })).status).toBe(400)
    expect((await call('/api/registry', 'GET')).status).toBe(400)
    expect((await call('/api/sos/ack', 'POST', { id: 'nope', by: 'N1' })).status).toBe(404)
  })
})

describe('women, set aside and notes', () => {
  const v = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
    id, updatedAt: `${date}T10:00:00Z`, visitDate: date, beneficiaryId: 'w:sunita-devi:4', spokenName: 'Sunita Devi', spokenWard: 4, ...extra,
  })

  it('a new woman is registered to the ASHA who first records her, and every phone hears about her', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [v('v1', '2026-12-01', { gestationMonth: 7 })] })
    const other = await call('/api/sync', 'POST', { ashaId: 'A2', anmId: 'N1' })
    expect(other.data.women).toHaveLength(1)
    expect(other.data.women[0]).toMatchObject({ id: 'w:sunita-devi:4', name: 'Sunita Devi', ward: 4, ashaId: 'A1', status: 'new', visitCount: 1 })
    expect(other.data.women[0].lastVisit.gestationMonth).toBe(7)
  })

  it('a cover visit does not take her from her own ASHA', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A2', anmId: 'N1', visits: [v('v1', '2026-12-01', { coverForAsha: 'A1' })] })
    const r = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1' })
    expect(r.data.women[0].ashaId).toBe('A1')
  })

  it('the ANM can reassign her', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [v('v1', '2026-12-01')] })
    expect((await call('/api/anm', 'POST', { anmId: 'N1', action: 'assign', womanId: 'w:sunita-devi:4', ashaId: 'A2' })).status).toBe(200)
    const r = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1' })
    expect(r.data.women[0]).toMatchObject({ ashaId: 'A2', status: 'confirmed' })
  })

  it('keep latest sets the earlier visit aside; it stays set aside when the phone sends it again', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [v('v1', '2026-12-01', { gestationMonth: 8 }), v('v2', '2026-12-03', { gestationMonth: 2 })] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'keep', womanId: 'w:sunita-devi:4', latestId: 'v2', setAsideIds: ['v1'], choice: 'kept_latest' })
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [v('v1', '2026-12-01', { gestationMonth: 8 })] })
    const list = (await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records
    expect(list.find((r: { id: string }) => r.id === 'v1').review.setAsideBy).toBe('N1')
    expect(list.find((r: { kind: string }) => r.kind === 'woman').data.resolved).toMatchObject({ visitId: 'v2', choice: 'kept_latest' })
    // the summary the phones get skips the visit set aside
    const r = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1' })
    expect(r.data.women[0]).toMatchObject({ visitCount: 1, lastVisitDate: '2026-12-03' })
    // restore brings it back
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'restore', womanId: 'w:sunita-devi:4', visitIds: ['v1'] })
    expect((await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1' })).data.women[0].visitCount).toBe(2)
  })

  it('an ANM note reaches only that ASHA, and her reply and reading come back', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [v('v1', '2026-12-01')] })
    const sent = await call('/api/anm', 'POST', { anmId: 'N1', action: 'message', toAshaId: 'A1', womanId: 'w:sunita-devi:4', womanName: 'Sunita Devi', visitId: 'v1', text: 'Month went back from 8 to 2. Please check.' })
    expect(sent.status).toBe(200)
    expect((await call('/api/sync', 'POST', { ashaId: 'A2', anmId: 'N1' })).data.messages).toHaveLength(0)
    const mine = await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1' })
    expect(mine.data.messages[0]).toMatchObject({ id: sent.data.id, womanName: 'Sunita Devi', reply: null })
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', read: [sent.data.id], replies: [{ id: sent.data.id, code: 'recheck', at: '2026-12-13T09:00:00Z' }] })
    const msg = (await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records.find((r: { kind: string }) => r.kind === 'message')
    expect(msg.data.reply).toEqual({ code: 'recheck', at: '2026-12-13T09:00:00Z' })
    expect(msg.data.readAt).toBeTruthy()
  })
})

describe('file register shared between processes', () => {
  it('sees a file another process rewrote', async () => {
    const { writeFileSync, utimesSync } = await import('node:fs')
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [visit('v1', '2026-12-12T10:00:00Z')] })
    expect((await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records).toHaveLength(1)
    // the seed script rewrites the file with a different set
    const path = env.REGISTRY_FILE as string
    writeFileSync(path, JSON.stringify([{ id: 'x1', kind: 'visit', ashaId: 'A1', anmId: 'N1', updatedAt: '2026-12-13T00:00:00Z', receivedAt: '2026-12-13T00:00:00Z', ackAt: null, ackBy: null, review: null, data: { spokenName: 'Seeded' } }]))
    const later = new Date(Date.now() + 5000)
    utimesSync(path, later, later)
    const list = (await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records
    expect(list.map((r: { id: string }) => r.id)).toEqual(['x1'])
  })
})
