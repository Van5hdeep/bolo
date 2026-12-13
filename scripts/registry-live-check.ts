/**
 * Checks the register against the real Supabase project, with records whose ids start with `livecheck-`.
 *   node scripts/registry-live-check.ts
 * Reads SUPABASE_URL and SUPABASE_SERVICE_KEY from .env (or the environment). Removes its own records at the end.
 */
import { getRegistry } from '../server/registry.ts'
import { isVerified, withVerified } from '../src/domain/verify.ts'
import { loadEnv } from './env.ts'
import type { NewRecord } from '../server/registry.ts'

const env = loadEnv()
if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env')
  process.exit(1)
}
const reg = getRegistry({ SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_KEY: env.SUPABASE_SERVICE_KEY })

const ANM = '2001'
const ASHA = '1101'
const stamp = Date.now().toString(36)
const ids = { visit: `livecheck-visit-${stamp}`, sos: `livecheck-sos-${stamp}` }
const rec = (id: string, kind: 'visit' | 'sos', updatedAt: string, data: Record<string, unknown> = {}): NewRecord => ({
  id,
  kind,
  ashaId: ASHA,
  anmId: ANM,
  updatedAt,
  data: { spokenName: 'Livecheck Woman', ...data },
})

let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`)
}
const attempt = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn()
  } catch (e) {
    check(name, false, e instanceof Error ? e.message : String(e))
  }
}

try {
  console.log(`backend: ${reg.backend}`)
  check('backend is supabase', reg.backend === 'supabase')

  await attempt('upsert a visit → list shows it', async () => {
    await reg.upsert([rec(ids.visit, 'visit', '2026-12-13T10:00:00.000Z', { hb: 9 })])
    const list = await reg.list(ANM)
    check('upsert a visit → list shows it', list.some((r) => r.id === ids.visit && r.data.hb === 9))
  })

  await attempt('sos ack survives a newer upsert', async () => {
    await reg.upsert([rec(ids.sos, 'sos', '2026-12-13T10:00:00.000Z', { level: 'urgent' })])
    check('ack an sos', await reg.ack(ids.sos, 'anm-2001'))
    await reg.upsert([rec(ids.sos, 'sos', '2026-12-13T10:05:00.000Z', { level: 'urgent', outcome: 'reached' })])
    const r = await reg.get(ids.sos)
    check('newer upsert took the new data', r?.data.outcome === 'reached')
    check('ackAt still set after the newer upsert', Boolean(r?.ackAt), JSON.stringify(r?.ackAt))
    check('ackBy still set after the newer upsert', r?.ackBy === 'anm-2001', String(r?.ackBy))
  })

  await attempt('review survives a newer upsert', async () => {
    const review = { setAsideAt: '2026-12-13T11:00:00.000Z', setAsideBy: 'anm-2001' }
    check('update(visit, review)', await reg.update(ids.visit, { review }))
    await reg.upsert([rec(ids.visit, 'visit', '2026-12-13T10:10:00.000Z', { hb: 10 })])
    const r = await reg.get(ids.visit)
    check('review still set after the visit is upserted again', r?.review?.setAsideBy === 'anm-2001', JSON.stringify(r?.review))
    check('visit took the newer data', r?.data.hb === 10)
  })

  await attempt('an older copy is ignored', async () => {
    await reg.upsert([rec(ids.visit, 'visit', '2026-12-13T09:00:00.000Z', { hb: 5 })])
    const r = await reg.get(ids.visit)
    check('older copy does not replace the newer one', r?.data.hb === 10, `hb=${String(r?.data.hb)}`)
  })

  await attempt('verified: same copy stays verified, a newer copy does not', async () => {
    // updatedAt as the register returns it (Supabase writes +00:00): compared as moments
    const before = await reg.get(ids.visit)
    if (!before) return check('verify: visit is there', false)
    await reg.update(ids.visit, { review: withVerified(before.review, new Date().toISOString(), 'anm-2001', before.updatedAt) })
    const verified = await reg.get(ids.visit)
    check('verify: marked verified', Boolean(verified && isVerified(verified)), JSON.stringify(verified?.review))
    check('verify: the earlier set-aside is kept', Boolean(verified?.review?.setAsideBy), JSON.stringify(verified?.review))
    await reg.upsert([rec(ids.visit, 'visit', verified?.updatedAt ?? '2026-12-13T10:10:00.000Z', { hb: 10 })])
    const same = await reg.get(ids.visit)
    check('verify: still verified after the same copy is sent again', Boolean(same && isVerified(same)), JSON.stringify(same?.review))
    await reg.upsert([rec(ids.visit, 'visit', '2026-12-13T10:20:00.000Z', { hb: 11 })])
    const newer = await reg.get(ids.visit)
    check('verify: not verified after a newer copy', Boolean(newer && !isVerified(newer) && newer.data.hb === 11), `hb=${String(newer?.data.hb)}`)
  })

  await attempt('acksFor returns the ack', async () => {
    const acks = await reg.acksFor(ASHA)
    check('acksFor(ashaId) returns the ack', acks.some((a) => a.id === ids.sos && a.ackBy === 'anm-2001'))
  })
} finally {
  try {
    await reg.remove(Object.values(ids))
    const left = (await reg.list(ANM)).filter((r) => r.id.startsWith('livecheck-'))
    check('cleanup: no livecheck- records left', left.length === 0, `${left.length} left`)
  } catch (e) {
    check('cleanup: no livecheck- records left', false, e instanceof Error ? e.message : String(e))
  }
}

console.log(failed ? `\n${failed} FAILED` : '\nall PASS')
process.exit(failed ? 1 : 0)
