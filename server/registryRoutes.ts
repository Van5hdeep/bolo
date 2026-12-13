/**
 * Routes for the ANM register.
 *
 *   POST /api/sync      ASHA's device: { ashaId, anmId, visits[], sos[], replies[], read[] }
 *                       ->  { visits, sos, acks, women, messages, at }
 *                       stores what she sends, registers any new woman (assigned to her), and
 *                       answers with the sub-centre's women, ANM acknowledgements and notes for her
 *   GET  /api/registry  ?anm=<id>  ->  { backend, records }
 *   POST /api/sos/ack   { id, by }  ->  { ok }
 *   POST /api/anm       the ANM's actions: assign, confirm, keep, restore, message, verify, sendBack, and
 *                       rate: { anmId, action: 'rate', sosId, stars 1-5, comment?, lang } scores a closed emergency's
 *                       ASHA after the woman is discharged; it reaches the ASHA as a message with a `rating` (400 if
 *                       the case is open, a false alarm, not hers or stars is not 1-5; 409 if already rated)
 *
 * Prototype only: the server trusts the ids the app sends (demo logins). A real deployment needs
 * signed sessions from the state's login system.
 */
import type { ApiRequest, ApiResponse } from './handlers.ts'
import { getRegistry, womanRecordId } from './registry.ts'
import type { NewRecord, RecordKind, Registry, RegistryEnv, RegistryRecord } from './registry.ts'
import { checkOf, isSetAside, withSentBack, withSetAside, withVerified, withoutSetAside } from '../src/domain/verify.ts'

const MAX_RECORDS = 500
const ID = /^[A-Za-z0-9_-]{1,40}$/
const REPLY_CODES = ['right', 'recheck', 'different'] as const

const json = (status: number, data: unknown): ApiResponse => ({
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(data),
})

function parse(req: ApiRequest): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(req.body))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const str = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : null)
/** a woman's register id: any script, bounded */
const bid = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 160 ? v : null)
const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))
const text = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : null)
const fail = (e: unknown) => json(503, { error: 'registry-unavailable', message: e instanceof Error ? e.message.slice(0, 200) : 'unknown' })

/** Device-only bookkeeping that the register does not need to keep. */
const LOCAL_FIELDS = ['syncState', 'deleted', 'ackAt', 'ackBy']

interface Incoming {
  id: string
  updatedAt: string
  deleted: boolean
  data: Record<string, unknown>
}

function records(list: unknown): Incoming[] | null {
  if (list === undefined) return []
  if (!Array.isArray(list) || list.length > MAX_RECORDS) return null
  const out: Incoming[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') return null
    const r = item as Record<string, unknown>
    const id = str(r.id)
    if (!id || !isTime(r.updatedAt)) return null
    const data = Object.fromEntries(Object.entries(r).filter(([k]) => !LOCAL_FIELDS.includes(k)))
    out.push({ id, updatedAt: r.updatedAt, deleted: r.deleted === true, data })
  }
  return out
}

// ---------- women: the register entries and a short summary of each for the phones

/** The fields a phone needs to check a new visit against the last one. */
const LAST_VISIT_FIELDS = [
  'visitDate',
  'gestationMonth',
  'ttDoses',
  'age',
  'heightCm',
  'weightKg',
  'hb',
  'hbTested',
  'bpSystolic',
  'bpDiastolic',
  'lmpDate',
  'gravida',
  'para',
  'previousCaesarean',
  'husbandName',
  // for the phone's Logbook
  'savedAt',
  'highRisk',
  'riskFactors',
  'referral',
  'rchId',
  // the Logbook looks a visit up by its id, to show the ANM's check
  'id',
]

const visitOrder = (r: RegistryRecord) => `${String(r.data.visitDate ?? '')} ${String(r.data.savedAt ?? r.receivedAt)}`

export interface WomanSummary {
  id: string
  name: string
  ward: number | null
  husbandName: string | null
  ashaId: string | null
  status: string
  visitCount: number
  lastVisitDate: string | null
  lastVisit: Record<string, unknown> | null
}

/** Every woman of the sub-centre with her latest visit that is not set aside. */
export function summariseWomen(all: RegistryRecord[]): WomanSummary[] {
  const visitsOf = new Map<string, RegistryRecord[]>()
  for (const r of all) {
    if (r.kind !== 'visit' || isSetAside(r)) continue
    const b = bid(r.data.beneficiaryId)
    if (b) visitsOf.set(b, [...(visitsOf.get(b) ?? []), r])
  }
  return all
    .filter((r) => r.kind === 'woman')
    .map((w) => {
      const b = String(w.data.beneficiaryId)
      const visits = (visitsOf.get(b) ?? []).sort((a, z) => visitOrder(z).localeCompare(visitOrder(a)))
      const last = visits[0]
      return {
        id: b,
        name: String(w.data.name ?? ''),
        ward: typeof w.data.ward === 'number' ? w.data.ward : null,
        husbandName: typeof w.data.husbandName === 'string' ? w.data.husbandName : null,
        ashaId: w.ashaId,
        status: String(w.data.status ?? 'new'),
        visitCount: visits.length,
        lastVisitDate: last ? String(last.data.visitDate ?? '') || null : null,
        lastVisit: last ? { ...Object.fromEntries(LAST_VISIT_FIELDS.map((k) => [k, last.data[k] ?? null])), ashaId: last.ashaId } : null,
      }
    })
}

/** Register any woman these visits name who is not in the register yet, assigned to her own ASHA. */
function newWomen(visits: Incoming[], existing: RegistryRecord[], ashaId: string, anmId: string): NewRecord[] {
  const known = new Set(existing.filter((r) => r.kind === 'woman').map((r) => r.id))
  const out: NewRecord[] = []
  const now = new Date().toISOString()
  for (const v of visits) {
    if (v.deleted) continue
    const b = bid(v.data.beneficiaryId)
    if (!b) continue
    const id = womanRecordId(b)
    if (known.has(id)) continue
    known.add(id)
    const cover = str(v.data.coverForAsha)
    out.push({
      id,
      kind: 'woman',
      ashaId: cover ?? ashaId,
      anmId,
      updatedAt: now,
      data: {
        beneficiaryId: b,
        name: text(v.data.spokenName, 80) ?? '',
        ward: typeof v.data.spokenWard === 'number' ? v.data.spokenWard : null,
        husbandName: text(v.data.husbandName, 80),
        status: 'new',
        createdBy: ashaId,
        createdAt: now,
      },
    })
  }
  return out
}

/** The app's languages (written out: this file is loaded without a bundler, so it cannot import them from src/). */
const LANGS = ['hi', 'en', 'mr', 'bn', 'gu', 'ta', 'te', 'kn', 'ml', 'pa', 'as', 'or']
/** An emergency that ended with the woman cared for: these (not a false alarm) can be rated. */
const RATABLE_OUTCOMES = ['admitted', 'delivered', 'referred_higher', 'sent_home']

const messageOut = (r: RegistryRecord) => ({ id: r.id, ...r.data })

/** A note from the ANM to one of her ASHAs; it reaches her bell on her next sync. */
async function postNote(
  registry: Registry,
  n: {
    anmId: string
    toAshaId: string
    text: string
    beneficiaryId: string | null
    womanName: string | null
    visitId: string | null
    findings?: unknown[]
    /** a rating of the ASHA's care after a closed emergency: the note is the ANM's words, the stars ride along */
    rating?: { stars: number; sosId: string; comment: string | null; lang: string }
  },
  now: string,
): Promise<string> {
  const id = `M${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await registry.upsert([
    {
      id,
      kind: 'message',
      ashaId: n.toAshaId,
      anmId: n.anmId,
      updatedAt: now,
      data: {
        text: n.text,
        beneficiaryId: n.beneficiaryId,
        womanName: n.womanName,
        visitId: n.visitId,
        findings: (n.findings ?? []).slice(0, 12),
        fromId: n.anmId,
        createdAt: now,
        reply: null,
        readAt: null,
        ...(n.rating ? { rating: n.rating } : {}),
      },
    },
  ])
  return id
}

export async function handleRegistry(req: ApiRequest, env: RegistryEnv): Promise<ApiResponse | null> {
  if (req.path === '/api/sync') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    const body = parse(req)
    const ashaId = str(body?.ashaId)
    const anmId = str(body?.anmId)
    const visits = records(body?.visits)
    const sos = records(body?.sos)
    const replies = Array.isArray(body?.replies) ? (body?.replies as unknown[]).slice(0, 100) : []
    const read = Array.isArray(body?.read) ? (body?.read as unknown[]).slice(0, 200) : []
    if (!body || !ashaId || !anmId || !visits || !sos) return json(400, { error: 'bad-request' })
    const registry = getRegistry(env)
    try {
      const keep = (list: Incoming[], kind: RecordKind): NewRecord[] =>
        list.filter((r) => !r.deleted).map((r) => ({ id: r.id, kind, ashaId, anmId, updatedAt: r.updatedAt, data: r.data }))
      const before = await registry.list(anmId)
      await registry.upsert([...newWomen(visits, before, ashaId, anmId), ...keep(visits, 'visit'), ...keep(sos, 'sos')])
      await registry.remove(visits.filter((r) => r.deleted).map((r) => r.id))

      // her answers to the ANM's notes, and notes she has opened
      for (const item of replies) {
        const r = item as Record<string, unknown>
        const id = str(r.id)
        const code = REPLY_CODES.find((c) => c === r.code)
        if (!id || !code) continue
        const m = await registry.get(id)
        if (m?.kind === 'message' && m.ashaId === ashaId) await registry.update(id, { data: { reply: { code, at: isTime(r.at) ? r.at : new Date().toISOString() } } })
      }
      for (const item of read) {
        const id = str(item)
        const m = id ? await registry.get(id) : null
        if (m?.kind === 'message' && m.ashaId === ashaId && !m.data.readAt) await registry.update(m.id, { data: { readAt: new Date().toISOString() } })
      }

      const all = await registry.list(anmId)
      const done = (list: Incoming[]) => list.map((r) => ({ id: r.id, updatedAt: r.updatedAt }))
      return json(200, {
        visits: done(visits),
        sos: done(sos),
        acks: await registry.acksFor(ashaId),
        // every visit of hers the register holds (not set aside), with the ANM's check: the phone may not have them all
        reviews: all.filter((r) => r.kind === 'visit' && r.ashaId === ashaId && !isSetAside(r)).map((r) => checkOf(r.id, r.data.visitDate, r)),
        women: summariseWomen(all),
        messages: all.filter((r) => r.kind === 'message' && r.ashaId === ashaId).map(messageOut),
        at: new Date().toISOString(),
      })
    } catch (e) {
      return fail(e)
    }
  }

  if (req.path === '/api/registry') {
    if (req.method !== 'GET') return json(405, { error: 'method not allowed' })
    const anmId = str(req.query.get('anm'))
    if (!anmId) return json(400, { error: 'bad-request' })
    const registry = getRegistry(env)
    try {
      return json(200, { backend: registry.backend, records: await registry.list(anmId) })
    } catch (e) {
      return fail(e)
    }
  }

  if (req.path === '/api/sos/ack') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    const body = parse(req)
    const id = str(body?.id)
    const by = str(body?.by)
    if (!id || !by) return json(400, { error: 'bad-request' })
    try {
      const ok = await getRegistry(env).ack(id, by)
      return ok ? json(200, { ok: true }) : json(404, { error: 'not found' })
    } catch (e) {
      return fail(e)
    }
  }

  if (req.path === '/api/anm') {
    if (req.method !== 'POST') return json(405, { error: 'method not allowed' })
    const body = parse(req)
    const anmId = str(body?.anmId)
    const action = body?.action
    if (!body || !anmId) return json(400, { error: 'bad-request' })
    const registry = getRegistry(env)
    const now = new Date().toISOString()
    const ids = (v: unknown) => (Array.isArray(v) ? v.map(str).filter((x): x is string => !!x).slice(0, 100) : [])
    try {
      const womanId = bid(body.womanId)
      const woman = womanId ? await registry.get(womanRecordId(womanId)) : null
      const ownWoman = woman && woman.anmId === anmId ? woman : null

      if (action === 'assign') {
        const ashaId = str(body.ashaId)
        if (!ownWoman || !ashaId) return json(400, { error: 'bad-request' })
        await registry.update(ownWoman.id, { ashaId, data: { status: 'confirmed', assignedAt: now } })
        return json(200, { ok: true })
      }
      if (action === 'confirm') {
        if (!ownWoman) return json(400, { error: 'bad-request' })
        await registry.update(ownWoman.id, { data: { status: 'confirmed', confirmedAt: now } })
        return json(200, { ok: true })
      }
      if (action === 'keep') {
        // keep one visit as her current record, set the others aside (never deleted)
        const setAside = ids(body.setAsideIds)
        const latestId = str(body.latestId)
        const choice = body.choice === 'kept_earlier' ? 'kept_earlier' : 'kept_latest'
        for (const id of setAside) {
          const v = await registry.get(id)
          if (v?.kind === 'visit' && v.anmId === anmId) await registry.update(id, { review: withSetAside(v.review, now, anmId) })
        }
        if (ownWoman && latestId) await registry.update(ownWoman.id, { data: { resolved: { visitId: latestId, choice, at: now, by: anmId } } })
        return json(200, { ok: true })
      }
      if (action === 'restore') {
        for (const id of ids(body.visitIds)) {
          const v = await registry.get(id)
          if (v?.kind === 'visit' && v.anmId === anmId) await registry.update(id, { review: withoutSetAside(v.review) })
        }
        if (ownWoman) await registry.update(ownWoman.id, { data: { resolved: null } })
        return json(200, { ok: true })
      }
      if (action === 'message') {
        const toAshaId = str(body.toAshaId)
        const note = text(body.text, 1000)
        if (!toAshaId || !note?.trim()) return json(400, { error: 'bad-request' })
        const id = await postNote(
          registry,
          { anmId, toAshaId, text: note.trim(), beneficiaryId: womanId, womanName: text(body.womanName, 80), visitId: str(body.visitId), findings: Array.isArray(body.findings) ? (body.findings as unknown[]) : [] },
          now,
        )
        return json(200, { ok: true, id })
      }
      if (action === 'rate') {
        // a few days after discharge the ANM calls the woman and scores the ASHA's help
        const stars = body.stars
        const sosId = str(body.sosId)
        if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5 || !sosId) return json(400, { error: 'bad-request' })
        const comment = text(body.comment, 500)?.trim() || null
        const lang = typeof body.lang === 'string' && LANGS.includes(body.lang) ? body.lang : 'en'
        const c = await registry.get(sosId)
        const ok = c && c.kind === 'sos' && c.anmId === anmId && !!c.ashaId && typeof c.data.closedAt === 'string' && RATABLE_OUTCOMES.includes(String(c.data.outcome))
        if (!c || !ok) return json(400, { error: 'bad-request' })
        // already rated is known from the messages, not from the emergency record (the phone re-sends that whole)
        const rated = (await registry.list(anmId)).some((r) => r.kind === 'message' && (r.data.rating as { sosId?: string } | undefined)?.sosId === sosId)
        if (rated) return json(409, { error: 'already-rated' })
        const noteId = await postNote(
          registry,
          {
            anmId,
            toAshaId: c.ashaId as string,
            text: comment ?? `Rated your care: ${stars} of 5`,
            beneficiaryId: bid(c.data.beneficiaryId),
            womanName: text(c.data.womanName, 80),
            visitId: str(c.data.visitId),
            rating: { stars, sosId, comment, lang },
          },
          now,
        )
        return json(200, { ok: true, id: noteId })
      }
      if (action === 'verify') {
        // the check is on the copy the register holds now: if the ASHA's copy changes, the tick drops by itself
        let n = 0
        for (const id of ids(body.visitIds)) {
          const v = await registry.get(id)
          if (v?.kind !== 'visit' || v.anmId !== anmId) continue
          await registry.update(id, { review: withVerified(v.review, now, anmId, v.updatedAt) })
          n++
        }
        return json(200, { ok: true, verified: n })
      }
      if (action === 'sendBack') {
        const visitId = str(body.visitId)
        const note = text(body.note, 1000)?.trim()
        const v = visitId ? await registry.get(visitId) : null
        if (!v || v.kind !== 'visit' || v.anmId !== anmId || !v.ashaId || !note) return json(400, { error: 'bad-request' })
        await registry.update(v.id, { review: withSentBack(v.review, now, anmId, note, v.updatedAt) })
        // the note reaches her bell like any other
        const beneficiaryId = bid(v.data.beneficiaryId)
        const noteId = await postNote(registry, { anmId, toAshaId: v.ashaId, text: note, beneficiaryId, womanName: text(v.data.spokenName, 80), visitId: v.id }, now)
        return json(200, { ok: true, id: noteId })
      }
      return json(400, { error: 'unknown action' })
    } catch (e) {
      return fail(e)
    }
  }

  return null
}
