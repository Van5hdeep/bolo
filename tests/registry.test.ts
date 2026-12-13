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

describe('ANM verifies visits', () => {
  const vv = (id: string, updatedAt: string, extra: Record<string, unknown> = {}) => visit(id, updatedAt, { beneficiaryId: 'w:sunita-devi:4', spokenWard: 4, visitDate: '2026-12-03', ...extra })
  const rec = async (id: string) => (await call('/api/registry', 'GET', undefined, 'anm=N1')).data.records.find((r: { id: string }) => r.id === id)
  const phone = async (ashaId = 'A1') => (await call('/api/sync', 'POST', { ashaId, anmId: 'N1' })).data

  it('verify marks the visit, and the phone is told', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    expect((await phone()).reviews).toEqual([{ id: 'v1', visitDate: '2026-12-03', verified: false, sentBack: null }])
    const res = await call('/api/anm', 'POST', { anmId: 'N1', action: 'verify', visitIds: ['v1'] })
    expect(res.data).toMatchObject({ ok: true, verified: 1 })
    expect((await phone()).reviews[0]).toMatchObject({ id: 'v1', verified: true, sentBack: null })
  })

  it('the same visit sent again is still verified; a changed one is not', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'verify', visitIds: ['v1'] })
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    expect((await phone()).reviews[0].verified).toBe(true)
    // the ASHA's copy changes (a newer updatedAt): the check was on the old copy
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T12:00:00Z', { hb: 7 })] })
    expect((await rec('v1')).data.hb).toBe(7)
    expect((await phone()).reviews[0].verified).toBe(false)
  })

  it('set aside then restore keeps the verification, and verifying keeps a set-aside', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'verify', visitIds: ['v1'] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'keep', womanId: 'w:sunita-devi:4', latestId: 'v9', setAsideIds: ['v1'], choice: 'kept_latest' })
    expect((await rec('v1')).review).toMatchObject({ setAsideBy: 'N1', verifiedBy: 'N1' })
    // set aside: left out of what the phone is told
    expect((await phone()).reviews).toEqual([])
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'restore', womanId: 'w:sunita-devi:4', visitIds: ['v1'] })
    const review = (await rec('v1')).review
    expect(review.setAsideAt).toBeUndefined()
    expect(review.verifiedBy).toBe('N1')
    expect((await phone()).reviews[0].verified).toBe(true)
  })

  it('restoring a visit that was only set aside leaves no review', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'keep', womanId: 'w:sunita-devi:4', latestId: 'v9', setAsideIds: ['v1'], choice: 'kept_latest' })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'restore', womanId: 'w:sunita-devi:4', visitIds: ['v1'] })
    expect((await rec('v1')).review).toBeNull()
  })

  it('send back records the note, clears a verification, and posts the note to the ASHA', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z', { spokenName: 'Sunita Devi' })] })
    await call('/api/anm', 'POST', { anmId: 'N1', action: 'verify', visitIds: ['v1'] })
    const res = await call('/api/anm', 'POST', { anmId: 'N1', action: 'sendBack', visitId: 'v1', note: 'Please check the Hb.' })
    expect(res.status).toBe(200)
    const review = (await rec('v1')).review
    expect(review).toMatchObject({ sentBackNote: 'Please check the Hb.', sentBackBy: 'N1' })
    expect(review.verifiedAt).toBeUndefined()
    const mine = await phone()
    expect(mine.reviews[0]).toMatchObject({ id: 'v1', verified: false, sentBack: { note: 'Please check the Hb.' } })
    expect(mine.messages[0]).toMatchObject({ id: res.data.id, text: 'Please check the Hb.', visitId: 'v1', womanName: 'Sunita Devi', beneficiaryId: 'w:sunita-devi:4' })
    expect((await phone('A2')).messages).toHaveLength(0)
  })

  it('send back needs a note, and only works on the ANM\'s own visits', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    expect((await call('/api/anm', 'POST', { anmId: 'N1', action: 'sendBack', visitId: 'v1', note: '  ' })).status).toBe(400)
    expect((await call('/api/anm', 'POST', { anmId: 'N2', action: 'sendBack', visitId: 'v1', note: 'x' })).status).toBe(400)
    expect((await call('/api/anm', 'POST', { anmId: 'N2', action: 'verify', visitIds: ['v1'] })).data.verified).toBe(0)
    expect((await rec('v1')).review).toBeNull()
  })

  it('the phone is told only about its own ASHA\'s visits', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z')] })
    await call('/api/sync', 'POST', { ashaId: 'A2', anmId: 'N1', visits: [vv('v2', '2026-12-04T10:00:00Z', { beneficiaryId: 'w:other:1' })] })
    expect((await phone('A1')).reviews.map((r: { id: string }) => r.id)).toEqual(['v1'])
    expect((await phone('A2')).reviews.map((r: { id: string }) => r.id)).toEqual(['v2'])
  })

  it('the register summary carries what the Logbook needs of her last visit', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [vv('v1', '2026-12-03T10:00:00Z', { highRisk: true, riskFactors: ['anaemia'] })] })
    expect((await phone()).women[0].lastVisit).toMatchObject({ id: 'v1', highRisk: true })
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

describe('ANM rates the ASHA after a discharge', () => {
  const sosRec = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    updatedAt: '2026-12-10T10:00:00Z',
    beneficiaryId: 'w:sunita-devi:4',
    womanName: 'Sunita Devi',
    visitId: 'v1',
    level: 'now',
    steps: { called: '2026-12-10T08:00:00Z', arrived: '2026-12-10T08:14:00Z' },
    called: '108',
    outcome: 'admitted',
    closedAt: '2026-12-10T10:00:00Z',
    ...extra,
  })
  const rate = (body: Record<string, unknown>) => call('/api/anm', 'POST', { anmId: 'N1', action: 'rate', sosId: 'case1', stars: 4, comment: 'She came quickly.', lang: 'en', ...body })
  const mine = async (ashaId = 'A1') => (await call('/api/sync', 'POST', { ashaId, anmId: 'N1' })).data.messages as Array<Record<string, any>>
  const seed = async () => call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', visits: [], sos: [sosRec('case1'), sosRec('open1', { closedAt: null, outcome: null }), sosRec('false1', { outcome: 'false_alarm' }), sosRec('noout1', { outcome: null })] })

  it('is refused for: stars 0, 6 or 3.5, no stars, an open case, a false alarm, a case with no outcome, another ANM, no such case', async () => {
    await seed()
    for (const bad of [{ stars: 0 }, { stars: 6 }, { stars: 3.5 }, { stars: '4' }, { stars: undefined }, { sosId: 'open1' }, { sosId: 'false1' }, { sosId: 'noout1' }, { sosId: 'nope' }]) {
      expect((await rate(bad)).status, JSON.stringify(bad)).toBe(400)
    }
    expect((await call('/api/anm', 'POST', { anmId: 'N2', action: 'rate', sosId: 'case1', stars: 4 })).status).toBe(400)
    expect(await mine()).toHaveLength(0)
  })

  it('a good rating reaches that ASHA only, with the stars, the words and the language', async () => {
    await seed()
    const res = await rate({ stars: 5, comment: '  वह तुरंत आई।  ', lang: 'hi' })
    expect(res.status).toBe(200)
    const m = (await mine())[0]
    expect(m).toMatchObject({ id: res.data.id, text: 'वह तुरंत आई।', womanName: 'Sunita Devi', beneficiaryId: 'w:sunita-devi:4', visitId: 'v1', fromId: 'N1' })
    expect(m.rating).toEqual({ stars: 5, sosId: 'case1', comment: 'वह तुरंत आई।', lang: 'hi' })
    expect(await mine('A2')).toHaveLength(0)
  })

  it('no words: the note says the score, and the comment is null; an unknown language falls back to en', async () => {
    await seed()
    await rate({ stars: 3, comment: '   ', lang: 'xx' })
    const m = (await mine())[0]
    expect(m.text).toBe('Rated your care: 3 of 5')
    expect(m.rating).toEqual({ stars: 3, sosId: 'case1', comment: null, lang: 'en' })
  })

  it('a long comment is cut at 500 characters', async () => {
    await seed()
    await rate({ comment: 'x'.repeat(900) })
    expect((await mine())[0].rating.comment).toHaveLength(500)
  })

  it('a second rating of the same case is refused (409), even after the phone sends the case again', async () => {
    await seed()
    expect((await rate({})).status).toBe(200)
    expect((await rate({ stars: 1 })).status).toBe(409)
    // the phone re-sends the case whole when it changes: "already rated" must not depend on a field on that record
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', sos: [sosRec('case1', { updatedAt: '2026-12-11T10:00:00Z' })] })
    expect((await rate({ stars: 2 })).status).toBe(409)
    expect(await mine()).toHaveLength(1)
  })

  it('a case with no ASHA cannot be rated', async () => {
    await call('/api/sync', 'POST', { ashaId: 'A1', anmId: 'N1', sos: [sosRec('case1')] })
    // simulate a record whose ASHA is unknown
    const path = (env.REGISTRY_FILE as string)
    const { readFileSync, writeFileSync } = await import('node:fs')
    const all = JSON.parse(readFileSync(path, 'utf8'))
    for (const r of all) if (r.id === 'case1') r.ashaId = null
    writeFileSync(path, JSON.stringify(all))
    const { utimesSync } = await import('node:fs')
    const later = new Date(Date.now() + 5000)
    utimesSync(path, later, later)
    expect((await rate({})).status).toBe(400)
  })
})
