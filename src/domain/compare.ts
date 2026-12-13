/**
 * Compare a woman's latest visit with the one before it and list what does not fit.
 *
 * Two kinds of finding:
 *   conflict  cannot both be true: the month went backwards, fewer TT doses than before, a
 *             different height, age, husband, last period date, number of pregnancies.
 *             Usually a different woman with the same name, or a mistake.
 *   check     possible but unusual for the time between the visits: a big jump in weight or Hb,
 *             a month far from what the dates predict, two ASHAs within two weeks.
 *
 * Plain rules, no AI. The ANM decides what to do; nothing is changed automatically.
 */

export type Severity = 'conflict' | 'check'

export interface Finding {
  field: string
  /** short label for the field */
  label: string
  before: string
  latest: string
  severity: Severity
  /** one line in plain words */
  note: string
}

/** The fields compared; a visit as the register stores it. */
export interface ComparableVisit {
  visitDate?: unknown
  ashaId?: string | null
  gestationMonth?: unknown
  ttDoses?: unknown
  age?: unknown
  heightCm?: unknown
  weightKg?: unknown
  hb?: unknown
  hbTested?: unknown
  bpSystolic?: unknown
  bpDiastolic?: unknown
  lmpDate?: unknown
  gravida?: unknown
  para?: unknown
  previousCaesarean?: unknown
  husbandName?: unknown
  rchId?: unknown
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const TT_ORDER: Record<string, number> = { '0': 0, '1': 1, '2': 2, booster: 3 }

function daysBetween(a: unknown, b: unknown): number | null {
  const x = str(a)
  const y = str(b)
  if (!x || !y) return null
  const d = (Date.parse(`${y}T00:00:00Z`) - Date.parse(`${x}T00:00:00Z`)) / 86_400_000
  return Number.isFinite(d) ? d : null
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function compareVisits(before: ComparableVisit, latest: ComparableVisit): Finding[] {
  const out: Finding[] = []
  const add = (field: string, label: string, b: unknown, l: unknown, severity: Severity, note: string) =>
    out.push({ field, label, before: String(b), latest: String(l), severity, note })
  const days = Math.max(0, daysBetween(before.visitDate, latest.visitDate) ?? 0)
  const weeks = days / 7

  // month of pregnancy: never goes back; roughly one month per 30 days
  const m0 = num(before.gestationMonth)
  const m1 = num(latest.gestationMonth)
  if (m0 !== null && m1 !== null) {
    const expected = m0 + days / 30.4
    if (m1 < m0) add('gestationMonth', 'Month', m0, m1, 'conflict', `Month went back from ${m0} to ${m1}.`)
    else if (Math.abs(m1 - expected) > 1.5) add('gestationMonth', 'Month', m0, m1, 'check', `About month ${Math.round(expected)} expected after ${Math.round(days)} days.`)
  }

  // TT doses only go up
  const t0 = str(before.ttDoses)
  const t1 = str(latest.ttDoses)
  if (t0 && t1 && t0 in TT_ORDER && t1 in TT_ORDER && TT_ORDER[t1] < TT_ORDER[t0]) add('ttDoses', 'Td doses', t0, t1, 'conflict', 'Fewer Td doses than at the visit before.')

  // facts about her that do not change
  const a0 = num(before.age)
  const a1 = num(latest.age)
  if (a0 !== null && a1 !== null && Math.abs(a1 - a0) > 1) add('age', 'Age', a0, a1, 'conflict', 'Age does not match.')
  const h0 = num(before.heightCm)
  const h1 = num(latest.heightCm)
  if (h0 !== null && h1 !== null && Math.abs(h1 - h0) > 3) add('heightCm', 'Height', `${h0} cm`, `${h1} cm`, 'conflict', 'Height does not match.')
  const lmpGap = daysBetween(before.lmpDate, latest.lmpDate)
  if (lmpGap !== null && Math.abs(lmpGap) > 7) add('lmpDate', 'Last period date', str(before.lmpDate), str(latest.lmpDate), 'conflict', 'Last period date does not match.')
  for (const [field, label] of [
    ['gravida', 'Pregnancies'],
    ['para', 'Earlier deliveries'],
  ] as const) {
    const x = num(before[field])
    const y = num(latest[field])
    if (x !== null && y !== null && x !== y) add(field, label, x, y, 'conflict', `${label} does not match.`)
  }
  if (typeof before.previousCaesarean === 'boolean' && typeof latest.previousCaesarean === 'boolean' && before.previousCaesarean !== latest.previousCaesarean)
    add('previousCaesarean', 'Previous caesarean', before.previousCaesarean ? 'yes' : 'no', latest.previousCaesarean ? 'yes' : 'no', 'conflict', 'Previous caesarean does not match.')
  const hn0 = str(before.husbandName)?.toLowerCase()
  const hn1 = str(latest.husbandName)?.toLowerCase()
  if (hn0 && hn1 && hn0 !== hn1) add('husbandName', 'Husband', str(before.husbandName), str(latest.husbandName), 'conflict', 'Husband’s name does not match.')

  // measurements that change, but only so fast
  const w0 = num(before.weightKg)
  const w1 = num(latest.weightKg)
  if (w0 !== null && w1 !== null) {
    const allowed = 2 + weeks
    if (Math.abs(w1 - w0) > allowed) add('weightKg', 'Weight', `${w0} kg`, `${w1} kg`, 'check', `Weight changed by ${round1(Math.abs(w1 - w0))} kg in ${Math.round(days)} days.`)
  }
  const hb0 = before.hbTested === false ? null : num(before.hb)
  const hb1 = latest.hbTested === false ? null : num(latest.hb)
  if (hb0 !== null && hb1 !== null) {
    const allowed = 2 + weeks * 0.5
    if (Math.abs(hb1 - hb0) > allowed) add('hb', 'Hb', hb0, hb1, 'check', `Hb changed by ${round1(Math.abs(hb1 - hb0))} in ${Math.round(days)} days.`)
  }
  const s0 = num(before.bpSystolic)
  const s1 = num(latest.bpSystolic)
  if (s0 !== null && s1 !== null && days <= 7 && Math.abs(s1 - s0) > 40)
    add('bp', 'BP', `${s0}/${num(before.bpDiastolic) ?? '?'}`, `${s1}/${num(latest.bpDiastolic) ?? '?'}`, 'check', `BP changed a lot within ${Math.round(days)} days.`)

  // two workers, close together
  if (before.ashaId && latest.ashaId && before.ashaId !== latest.ashaId && days <= 14)
    add('asha', 'ASHA', before.ashaId, latest.ashaId, 'check', `Two different ASHAs within ${Math.round(days)} days.`)

  return out
}

export const worstSeverity = (fs: Finding[]): Severity | null => (fs.some((f) => f.severity === 'conflict') ? 'conflict' : fs.length ? 'check' : null)
