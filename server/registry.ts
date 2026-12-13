/**
 * The ANM register on the server: women, the visits and SOS events the ASHAs' devices have sent,
 * and notes between the ANM and her ASHAs.
 *
 * Two backends behind one interface:
 *   - Supabase (hosted Postgres), when SUPABASE_URL and SUPABASE_SERVICE_KEY are set. Called with
 *     plain fetch on its REST API; the key never leaves the server.
 *   - A JSON file on this machine (.data/registry.json) otherwise. Good for a laptop demo with no
 *     cloud account, and for tests.
 *
 * Supabase table (run once in its SQL editor):
 *   create table records (
 *     id text primary key, kind text not null, asha_id text, anm_id text,
 *     updated_at timestamptz not null, received_at timestamptz not null default now(),
 *     ack_at timestamptz, ack_by text, review jsonb, data jsonb not null
 *   );
 */
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Review } from '../src/domain/verify.ts'

/** visit and sos come from ASHAs; woman is the register entry; message is an ANM note to an ASHA */
export type RecordKind = 'visit' | 'sos' | 'woman' | 'message'

/** Set by the ANM on a visit: set aside, verified or sent back (see src/domain/verify.ts). */
export type { Review }

export interface RegistryRecord {
  id: string
  kind: RecordKind
  /** visit/sos: who recorded it. woman: her assigned ASHA. message: who it is for */
  ashaId: string | null
  anmId: string | null
  /** set by the device; the newer copy wins */
  updatedAt: string
  /** set by the server when it was stored */
  receivedAt: string
  /** set by the ANM (SOS only) */
  ackAt: string | null
  ackBy: string | null
  /** set by the ANM (visits only) */
  review: Review | null
  data: Record<string, unknown>
}

export interface RegistryEnv {
  SUPABASE_URL?: string
  SUPABASE_SERVICE_KEY?: string
  REGISTRY_FILE?: string
}

export type NewRecord = Omit<RegistryRecord, 'receivedAt' | 'ackAt' | 'ackBy' | 'review'>

export interface RecordPatch {
  ashaId?: string | null
  review?: Review | null
  /** merged into data, key by key */
  data?: Record<string, unknown>
}

export interface Registry {
  readonly backend: 'supabase' | 'file'
  /** store each record unless the register already holds a newer copy; ANM fields are kept */
  upsert(records: NewRecord[]): Promise<void>
  remove(ids: string[]): Promise<void>
  list(anmId: string): Promise<RegistryRecord[]>
  get(id: string): Promise<RegistryRecord | null>
  /** change ANM-owned fields of one record; false if there is no such record */
  update(id: string, patch: RecordPatch): Promise<boolean>
  ack(id: string, by: string): Promise<boolean>
  acksFor(ashaId: string): Promise<{ id: string; ackAt: string; ackBy: string | null }[]>
}

const applyPatch = (r: RegistryRecord, p: RecordPatch): RegistryRecord => ({
  ...r,
  ashaId: p.ashaId !== undefined ? p.ashaId : r.ashaId,
  review: p.review !== undefined ? p.review : r.review,
  data: p.data ? { ...r.data, ...p.data } : r.data,
})

// ---------- file backend

function fileRegistry(path: string): Registry {
  let cache: Map<string, RegistryRecord> | null = null
  /** modified time of the file as we last read or wrote it: another process (the seed script) may change it */
  let seenAt = -1
  let writing: Promise<void> = Promise.resolve()

  const mtime = async () => {
    try {
      return (await stat(path)).mtimeMs
    } catch {
      return 0
    }
  }
  const load = async () => {
    await writing // never read while our own write is under way
    const at = await mtime()
    if (cache && at === seenAt) return cache
    try {
      const arr = JSON.parse(await readFile(path, 'utf8')) as RegistryRecord[]
      cache = new Map(arr.map((r) => [r.id, { ...r, review: r.review ?? null }]))
    } catch {
      // a missing file is an empty register; a half-written one keeps what we had
      cache ??= new Map()
    }
    seenAt = at
    return cache
  }
  const save = () => {
    const snapshot = JSON.stringify([...(cache ?? new Map()).values()], null, 1)
    writing = writing.then(async () => {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(`${path}.tmp`, snapshot)
      await rename(`${path}.tmp`, path)
      seenAt = await mtime()
    })
    return writing
  }

  return {
    backend: 'file',
    async upsert(records) {
      const map = await load()
      const now = new Date().toISOString()
      for (const r of records) {
        const old = map.get(r.id)
        if (old && old.updatedAt > r.updatedAt) continue
        map.set(r.id, { ...r, receivedAt: old?.receivedAt ?? now, ackAt: old?.ackAt ?? null, ackBy: old?.ackBy ?? null, review: old?.review ?? null })
      }
      await save()
    },
    async remove(ids) {
      const map = await load()
      for (const id of ids) map.delete(id)
      await save()
    },
    async list(anmId) {
      const map = await load()
      return [...map.values()].filter((r) => r.anmId === anmId)
    },
    async get(id) {
      return (await load()).get(id) ?? null
    },
    async update(id, patch) {
      const map = await load()
      const r = map.get(id)
      if (!r) return false
      map.set(id, applyPatch(r, patch))
      await save()
      return true
    },
    async ack(id, by) {
      const map = await load()
      const r = map.get(id)
      if (!r || r.kind !== 'sos') return false
      if (!r.ackAt) map.set(id, { ...r, ackAt: new Date().toISOString(), ackBy: by })
      await save()
      return true
    },
    async acksFor(ashaId) {
      const map = await load()
      return [...map.values()]
        .filter((r) => r.ashaId === ashaId && r.kind === 'sos' && r.ackAt)
        .map((r) => ({ id: r.id, ackAt: r.ackAt as string, ackBy: r.ackBy }))
    },
  }
}

// ---------- Supabase backend (PostgREST over fetch)

interface Row {
  id: string
  kind: RecordKind
  asha_id: string | null
  anm_id: string | null
  updated_at: string
  received_at: string
  ack_at: string | null
  ack_by: string | null
  review: Review | null
  data: Record<string, unknown>
}

const fromRow = (r: Row): RegistryRecord => ({
  id: r.id,
  kind: r.kind,
  ashaId: r.asha_id,
  anmId: r.anm_id,
  updatedAt: r.updated_at,
  receivedAt: r.received_at,
  ackAt: r.ack_at,
  ackBy: r.ack_by,
  review: r.review ?? null,
  data: r.data,
})

function supabaseRegistry(url: string, key: string): Registry {
  // accepts the project URL with or without a trailing /rest/v1
  const base = `${url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')}/rest/v1/records`
  // New `sb_secret_…` keys are not JWTs: sent as a Bearer token they are rejected, so they go in `apikey` only.
  // A legacy JWT key (service_role) gets both headers.
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error(`supabase ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res
  }
  const enc = encodeURIComponent
  const idList = (ids: string[]) => enc(ids.map((id) => `"${id.replace(/"/g, '')}"`).join(','))

  const registry: Registry = {
    backend: 'supabase',
    async upsert(records) {
      if (!records.length) return
      // keep only copies newer than what is stored; ANM-owned columns are not sent, so they stay
      const existing = (await (await call(`?select=id,updated_at&id=in.(${idList(records.map((r) => r.id))})`)).json()) as Pick<Row, 'id' | 'updated_at'>[]
      const stored = new Map(existing.map((e) => [e.id, new Date(e.updated_at).getTime()]))
      const rows = records
        .filter((r) => !stored.has(r.id) || (stored.get(r.id) as number) <= new Date(r.updatedAt).getTime())
        .map((r) => ({ id: r.id, kind: r.kind, asha_id: r.ashaId, anm_id: r.anmId, updated_at: r.updatedAt, data: r.data }))
      if (!rows.length) return
      await call('?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) })
    },
    async remove(ids) {
      if (!ids.length) return
      await call(`?id=in.(${idList(ids)})`, { method: 'DELETE' })
    },
    async list(anmId) {
      const rows = (await (await call(`?anm_id=eq.${enc(anmId)}&order=updated_at.desc`)).json()) as Row[]
      return rows.map(fromRow)
    },
    async get(id) {
      const rows = (await (await call(`?id=eq.${enc(id)}`)).json()) as Row[]
      return rows[0] ? fromRow(rows[0]) : null
    },
    async update(id, patch) {
      const r = await registry.get(id)
      if (!r) return false
      const next = applyPatch(r, patch)
      await call(`?id=eq.${enc(id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ asha_id: next.ashaId, review: next.review, data: next.data }),
      })
      return true
    },
    async ack(id, by) {
      const res = await call(`?id=eq.${enc(id)}&kind=eq.sos&ack_at=is.null`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ ack_at: new Date().toISOString(), ack_by: by }),
      })
      const changed = (await res.json()) as Row[]
      if (changed.length > 0) return true
      // already acknowledged counts as done; an unknown id does not
      const found = (await (await call(`?select=id&id=eq.${enc(id)}&kind=eq.sos`)).json()) as unknown[]
      return found.length > 0
    },
    async acksFor(ashaId) {
      const rows = (await (await call(`?select=id,ack_at,ack_by&asha_id=eq.${enc(ashaId)}&kind=eq.sos&ack_at=not.is.null`)).json()) as Pick<
        Row,
        'id' | 'ack_at' | 'ack_by'
      >[]
      return rows.map((r) => ({ id: r.id, ackAt: r.ack_at as string, ackBy: r.ack_by }))
    },
  }
  return registry
}

let shared: { key: string; registry: Registry } | null = null

export function getRegistry(env: RegistryEnv): Registry {
  const useSupabase = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY)
  const key = useSupabase ? `sb:${env.SUPABASE_URL}` : `file:${env.REGISTRY_FILE ?? ''}`
  if (shared?.key === key) return shared.registry
  const registry = useSupabase
    ? supabaseRegistry(env.SUPABASE_URL as string, env.SUPABASE_SERVICE_KEY as string)
    : fileRegistry(env.REGISTRY_FILE || join(process.cwd(), '.data', 'registry.json'))
  shared = { key, registry }
  return registry
}

/** A safe record id for a woman, from her register id (which may hold any script). */
export function womanRecordId(beneficiaryId: string): string {
  let h = 0x811c9dc5
  for (const ch of beneficiaryId) {
    h ^= ch.codePointAt(0) as number
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `W${h.toString(36)}${beneficiaryId.length.toString(36)}`
}
