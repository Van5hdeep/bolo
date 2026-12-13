/**
 * Puts the clean demo set into the register the app uses: removes EVERY record of ANM 2001, then writes
 * Sunita, Pooja, Kamla and Anita (see seed-data.ts).
 *   node scripts/seed-demo.ts
 * Run it from the bolo folder. Seeds Supabase when SUPABASE_URL and SUPABASE_SERVICE_KEY are in .env,
 * otherwise the laptop file .data/registry.json. Afterwards press "Reset demo" on the demo page.
 */
import { getRegistry } from '../server/registry.ts'
import { loadEnv } from './env.ts'
import { SEED_ANM, SEED_SOS_ID, buildSeed } from './seed-data.ts'

const env = loadEnv()
const registry = getRegistry({ SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_KEY: env.SUPABASE_SERVICE_KEY, REGISTRY_FILE: env.REGISTRY_FILE })

const old = await registry.list(SEED_ANM)
await registry.remove(old.map((r) => r.id))
const fresh = buildSeed()
await registry.upsert(fresh)
// the closed case is already known to the ANM: no red Acknowledge button above it
await registry.ack(SEED_SOS_ID, SEED_ANM)

const after = await registry.list(SEED_ANM)
const count = (k: string) => after.filter((r) => r.kind === k).length
console.log(`register: ${registry.backend}`)
console.log(`removed ${old.length} old records; wrote ${after.length}: ${count('woman')} women, ${count('visit')} visits, ${count('sos')} emergency (closed, ready to rate), ${count('message')} notes`)
if (after.length !== fresh.length) {
  console.error('the register does not hold what was written')
  process.exit(1)
}
