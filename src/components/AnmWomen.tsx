import { useState } from 'react'
import { tx } from '../data/uiExtra'
import { t } from '../data/prompts'
import { FIELD_LABEL } from '../data/fieldLabels'
import type { DemoUser } from '../data/demoUsers'
import { DEMO_USERS, userById } from '../data/demoUsers'
import { compareVisits, worstSeverity } from '../domain/compare'
import type { ComparableVisit, Finding } from '../domain/compare'
import type { Lang } from '../domain/types'
import { isClean, isSentBack, isSetAside, isVerified } from '../domain/verify'
import type { Review } from '../domain/verify'

export interface RegistryRecord {
  id: string
  kind: 'visit' | 'sos' | 'woman' | 'message'
  ashaId: string | null
  updatedAt: string
  receivedAt: string
  ackAt: string | null
  ackBy: string | null
  review?: Review | null
  data: Record<string, unknown>
}

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const ashaName = (id: string | null | undefined) => userById(id ?? '')?.name ?? id ?? '—'
const time = (iso: string | null | undefined, lang: Lang) =>
  iso ? new Date(iso).toLocaleString(`${lang}-IN`, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'
const order = (r: RegistryRecord) => `${text(r.data.visitDate) ?? ''} ${text(r.data.savedAt) ?? r.receivedAt}`
const bpOf = (d: Record<string, unknown>) => {
  const s = num(d.bpSystolic)
  const di = num(d.bpDiastolic)
  return s !== null && di !== null ? `${s}/${di}` : '—'
}
const hbOf = (d: Record<string, unknown>) => (d.hbTested === false ? 'not tested' : (num(d.hb) ?? '—'))
const comparable = (r: RegistryRecord): ComparableVisit => ({ ...(r.data as ComparableVisit), ashaId: r.ashaId })

type Flag = 'conflict' | 'check' | 'resolved' | null

interface WomanGroup {
  key: string
  name: string
  ward: number | null
  /** her ASHA, from the register (else whoever recorded her first) */
  ashaId: string | null
  status: 'new' | 'confirmed'
  hasRecord: boolean
  /** newest first, not set aside */
  active: RegistryRecord[]
  setAside: RegistryRecord[]
  findings: Finding[]
  flag: Flag
  resolved: { visitId: string; choice: string; at: string } | null
  note: RegistryRecord | null
}

/** One group per woman, with her latest visit checked against the one before. */
export function groupWomen(records: RegistryRecord[]): WomanGroup[] {
  const women = new Map(records.filter((r) => r.kind === 'woman').map((r) => [String(r.data.beneficiaryId), r]))
  const byKey = new Map<string, RegistryRecord[]>()
  for (const r of records) {
    if (r.kind !== 'visit') continue
    const key = text(r.data.beneficiaryId) ?? `${(text(r.data.spokenName) ?? '').toLowerCase()}:${num(r.data.spokenWard) ?? ''}`
    byKey.set(key, [...(byKey.get(key) ?? []), r])
  }
  const notes = records.filter((r) => r.kind === 'message').sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  const out: WomanGroup[] = []
  for (const [key, list] of byKey) {
    const sorted = [...list].sort((a, b) => order(b).localeCompare(order(a)))
    const active = sorted.filter((r) => !isSetAside(r))
    const setAside = sorted.filter((r) => isSetAside(r))
    const w = women.get(key)
    const latest = active[0]
    const prev = active[1]
    let findings = latest && prev ? compareVisits(comparable(prev), comparable(latest)) : []
    // a cover visit is a second ASHA on purpose: not a finding
    if (latest && text(latest.data.coverForAsha)) findings = findings.filter((f) => f.field !== 'asha')
    const resolvedRaw = w?.data.resolved as WomanGroup['resolved'] | undefined
    const resolved = resolvedRaw && latest && resolvedRaw.visitId === latest.id ? resolvedRaw : null
    const worst = worstSeverity(findings)
    out.push({
      key,
      name: text((latest ?? sorted[0]).data.spokenName) ?? text(w?.data.name) ?? '—',
      ward: num((latest ?? sorted[0]).data.spokenWard),
      ashaId: w ? w.ashaId : (sorted[sorted.length - 1]?.ashaId ?? null),
      status: w?.data.status === 'confirmed' ? 'confirmed' : 'new',
      hasRecord: !!w,
      active,
      setAside,
      findings,
      flag: worst ? (resolved ? 'resolved' : worst) : null,
      resolved,
      note: latest ? (notes.find((n) => n.data.visitId === latest.id) ?? null) : null,
    })
  }
  // registered women with no visit yet are still hers to follow up
  for (const [key, w] of women) {
    if (byKey.has(key)) continue
    out.push({
      key,
      name: text(w.data.name) ?? '—',
      ward: num(w.data.ward),
      ashaId: w.ashaId,
      status: w.data.status === 'confirmed' ? 'confirmed' : 'new',
      hasRecord: true,
      active: [],
      setAside: [],
      findings: [],
      flag: null,
      resolved: null,
      note: null,
    })
  }
  const rank = (g: WomanGroup) => (g.flag === 'conflict' ? 2 : g.flag === 'check' ? 1 : 0) + ((g.active[0]?.data.referral as { needed?: boolean } | undefined)?.needed ? 3 : 0)
  const last = (g: WomanGroup) => g.active[0]?.receivedAt ?? ''
  return out.sort((a, b) => rank(b) - rank(a) || last(b).localeCompare(last(a)))
}

async function anm(body: Record<string, unknown>) {
  const res = await fetch('/api/anm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return res.ok
}

const REPLY_KEY = { right: 'inbox.right', recheck: 'inbox.recheck', different: 'inbox.different' } as const

/** The ANM's register: one row per woman; open a row for her visits and anything to resolve. */
export function AnmWomen({ records, user, lang, onChange }: { records: RegistryRecord[]; user: DemoUser; lang: Lang; onChange: () => void }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const women = groupWomen(records)
  const visitCount = records.filter((r) => r.kind === 'visit').length
  const flagged = women.filter((w) => w.flag === 'conflict' || w.flag === 'check').length
  // only the visits with nothing to resolve: a mismatch on a woman's latest visit has to be decided first
  const cleanIds = women.flatMap((w) => w.active.filter((r, i) => isClean(i === 0 && w.flag !== 'resolved' ? w.findings : [], r)).map((r) => r.id))
  const verifyAll = async () => {
    await anm({ anmId: user.id, action: 'verify', visitIds: cleanIds })
    onChange()
  }

  return (
    <section className="anm-section" aria-labelledby="anm-visits">
      <h2 id="anm-visits">
        {tx(lang, 'anm.women')} <span className="count">{women.length}</span>
        <span className="muted anm-sub"> · {tx(lang, 'anm.visitCount', { n: visitCount })}</span>
        {flagged > 0 && <span className="pill danger anm-flagcount">! {tx(lang, 'anm.toCheck', { n: flagged })}</span>}
      </h2>
      {women.length > 0 && (
        <div className="verify-bar">
          <button type="button" className="btn primary" disabled={cleanIds.length === 0} onClick={() => void verifyAll()}>
            ✓ {tx(lang, 'anm.verifyAll', { n: cleanIds.length })}
          </button>
          <span className="muted small">{tx(lang, 'anm.verifyAllHint')}</span>
        </div>
      )}
      {women.length === 0 ? (
        <p className="muted">{tx(lang, 'anm.noVisits')}</p>
      ) : (
        <div className="table-wrap">
          <table className="anm-table">
            <thead>
              <tr>
                <th scope="col">{tx(lang, 'anm.col.woman')}</th>
                <th scope="col">{tx(lang, 'anm.col.asha')}</th>
                <th scope="col">{tx(lang, 'anm.col.lastVisit')}</th>
                <th scope="col">{tx(lang, 'anm.col.month')}</th>
                <th scope="col">{tx(lang, 'anm.col.bp')}</th>
                <th scope="col">{tx(lang, 'anm.col.hb')}</th>
                <th scope="col">{tx(lang, 'anm.col.flag')}</th>
                <th scope="col">{tx(lang, 'anm.col.visits')}</th>
              </tr>
            </thead>
            {women.map((w) => (
              <WomanRows key={w.key} w={w} user={user} lang={lang} open={openKey === w.key} onToggle={() => setOpenKey(openKey === w.key ? null : w.key)} onChange={onChange} />
            ))}
          </table>
        </div>
      )}
    </section>
  )
}

function FlagPills({ d, lang }: { d: Record<string, unknown>; lang: Lang }) {
  const referral = d.referral as { needed?: boolean } | undefined
  return (
    <>
      {referral?.needed && <span className="pill danger">! {tx(lang, 'anm.refer')}</span>}
      {d.highRisk === true && <span className="pill warn">{tx(lang, 'anm.highRisk')}</span>}
    </>
  )
}

function MismatchPill({ w, lang }: { w: WomanGroup; lang: Lang }) {
  if (!w.flag) return null
  if (w.flag === 'resolved') return <span className="pill done">✓ {tx(lang, 'anm.resolved')}</span>
  const reply = w.note?.data.reply as { code: keyof typeof REPLY_KEY } | null | undefined
  const stage = reply ? tx(lang, 'anm.stage.replied') : w.note ? tx(lang, 'anm.stage.asked') : null
  return (
    <span className={`pill ${w.flag === 'conflict' ? 'danger' : 'warn'}`}>
      {w.flag === 'conflict' ? '≠' : '?'} {tx(lang, w.flag === 'conflict' ? 'anm.mismatch' : 'anm.checkDetails')}
      {stage && ` · ${stage}`}
    </span>
  )
}

function WomanRows({ w, user, lang, open, onToggle, onChange }: { w: WomanGroup; user: DemoUser; lang: Lang; open: boolean; onToggle: () => void; onChange: () => void }) {
  const latest = w.active[0]
  const last: Record<string, unknown> = (latest ?? w.setAside[0])?.data ?? {}
  const refer = (last.referral as { needed?: boolean } | undefined)?.needed === true
  const panelId = `visits-${w.key.replace(/[^a-z0-9]/gi, '-')}`
  const myAshas = DEMO_USERS.filter((u) => u.role === 'asha' && u.anmId === user.id)

  const act = async (body: Record<string, unknown>) => {
    await anm({ anmId: user.id, womanId: w.key, ...body })
    onChange()
  }

  return (
    <tbody className={`woman-group${open ? ' open' : ''}`}>
      <tr className={`woman-row${refer ? ' refer' : ''}`} onClick={onToggle}>
        <td>
          <button type="button" className="woman-toggle" aria-expanded={open} aria-controls={panelId} onClick={(e) => (e.stopPropagation(), onToggle())}>
            <span className="caret" aria-hidden="true">
              {open ? '▾' : '▸'}
            </span>
            <strong>{w.name}</strong>
          </button>
          {w.ward !== null && <span className="muted"> · ward {w.ward}</span>}
          {text(last.rchId) && <span className="muted mono"> · RCH {text(last.rchId)}</span>}
          {w.hasRecord && w.status === 'new' && <span className="pill info">{tx(lang, 'anm.new')}</span>}
        </td>
        <td>{ashaName(w.ashaId)}</td>
        <td>{text(last.visitDate) ?? '—'}</td>
        <td>{num(last.gestationMonth) ?? '—'}</td>
        <td>{bpOf(last)}</td>
        <td>{hbOf(last)}</td>
        <td>
          <FlagPills d={last} lang={lang} />
          <MismatchPill w={w} lang={lang} />
          {latest && isVerified(latest) && <span className="pill done">✓ {tx(lang, 'anm.verifiedShort')}</span>}
          {latest && isSentBack(latest) && <span className="pill warn">{tx(lang, 'anm.sentBackShort')}</span>}
        </td>
        <td>
          <span className="count">{w.active.length}</span>
          {w.setAside.length > 0 && <span className="muted"> +{w.setAside.length}</span>}
        </td>
      </tr>
      {open && (
        <tr className="woman-visits" id={panelId}>
          <td colSpan={8}>
            {w.hasRecord && (
              <div className="woman-admin">
                <label>
                  {tx(lang, 'anm.herAsha')}{' '}
                  <select value={w.ashaId ?? ''} onChange={(e) => void act({ action: 'assign', ashaId: e.target.value })}>
                    {myAshas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                {w.status === 'new' && (
                  <button type="button" className="btn" onClick={() => void act({ action: 'confirm' })}>
                    ✓ {tx(lang, 'anm.confirm')}
                  </button>
                )}
              </div>
            )}

            {w.findings.length > 0 && latest && <CompareBox w={w} user={user} lang={lang} act={act} />}

            <table className="visit-sub">
              <thead>
                <tr>
                  <th scope="col">{tx(lang, 'anm.col.date')}</th>
                  <th scope="col">{tx(lang, 'anm.col.asha')}</th>
                  <th scope="col">{tx(lang, 'anm.col.month')}</th>
                  <th scope="col">{tx(lang, 'anm.col.bp')}</th>
                  <th scope="col">{tx(lang, 'anm.col.hb')}</th>
                  <th scope="col">{tx(lang, 'anm.col.more')}</th>
                  <th scope="col">{tx(lang, 'anm.col.flag')}</th>
                  <th scope="col">{tx(lang, 'anm.col.received')}</th>
                  <th scope="col">{tx(lang, 'anm.col.check')}</th>
                </tr>
              </thead>
              <tbody>
                {[...w.active, ...w.setAside].map((r) => {
                  const d = r.data
                  const aside = isSetAside(r)
                  const more = [
                    text(d.ttDoses) ? `Td ${text(d.ttDoses)}` : null,
                    text(d.ifaStatus) ? `IFA ${String(text(d.ifaStatus)).replace(/_/g, ' ')}` : null,
                    num(d.weightKg) !== null ? `${num(d.weightKg)} kg` : null,
                    num(d.heightCm) !== null ? `${num(d.heightCm)} cm` : null,
                  ].filter(Boolean)
                  return (
                    <tr key={r.id} className={aside ? 'set-aside' : ''}>
                      <td>
                        {text(d.visitDate) ?? '—'}
                        {r === latest && <span className="pill info">{tx(lang, 'anm.latest')}</span>}
                      </td>
                      <td>
                        {ashaName(r.ashaId)}
                        {text(d.coverForAsha) && <span className="pill info">{tx(lang, 'anm.cover', { name: ashaName(text(d.coverForAsha)) })}</span>}
                      </td>
                      <td>{num(d.gestationMonth) ?? '—'}</td>
                      <td>{bpOf(d)}</td>
                      <td>{hbOf(d)}</td>
                      <td className="muted">{more.join(' · ') || '—'}</td>
                      <td>
                        {aside ? (
                          <>
                            <span className="pill">{tx(lang, 'anm.setAside')}</span>
                            <button type="button" className="btn quiet" onClick={() => void act({ action: 'restore', visitIds: [r.id] })}>
                              {tx(lang, 'anm.restore')}
                            </button>
                          </>
                        ) : (
                          <FlagPills d={d} lang={lang} />
                        )}
                      </td>
                      <td className="muted">{time(r.receivedAt, lang)}</td>
                      <td>{aside ? <span className="muted">—</span> : <CheckCell r={r} womanName={w.name} lang={lang} act={act} />}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </td>
        </tr>
      )}
    </tbody>
  )
}

/**
 * The ANM's check of one visit, after the fact: Verify, or Send back with a note (which reaches the ASHA's bell).
 * A change to the ASHA's copy makes the tick drop by itself (see domain/verify.ts).
 */
function CheckCell({ r, womanName, lang, act }: { r: RegistryRecord; womanName: string; lang: Lang; act: (b: Record<string, unknown>) => Promise<void> }) {
  const [note, setNote] = useState<string | null>(null)
  if (note !== null) {
    return (
      <form
        className="check-form"
        onSubmit={(e) => {
          e.preventDefault()
          void act({ action: 'sendBack', visitId: r.id, note }).then(() => setNote(null))
        }}
      >
        <label htmlFor={`back-${r.id}`} className="muted small">
          {tx(lang, 'anm.sendBackFor', { name: ashaName(r.ashaId) })}
        </label>
        <textarea id={`back-${r.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} aria-label={`${tx(lang, 'anm.sendBack')}: ${womanName}`} />
        <span className="check-actions">
          <button type="submit" className="btn primary" disabled={!note.trim()}>
            {tx(lang, 'anm.sendBack')}
          </button>
          <button type="button" className="btn quiet" onClick={() => setNote(null)}>
            {tx(lang, 'anm.cancel')}
          </button>
        </span>
      </form>
    )
  }
  if (isVerified(r)) {
    return (
      <span className="check-actions">
        <span className="pill done">✓ {tx(lang, 'anm.verified', { time: time(r.review?.verifiedAt, lang) })}</span>
        <button type="button" className="btn quiet" onClick={() => setNote('')}>
          {tx(lang, 'anm.sendBack')}
        </button>
      </span>
    )
  }
  return (
    <span className="check-actions">
      {isSentBack(r) && (
        <span className="check-sent">
          <span className="pill warn">{tx(lang, 'anm.sentBackShort')}</span>
          <span className="muted small"> {r.review?.sentBackNote}</span>
        </span>
      )}
      <button type="button" className="btn" onClick={() => void act({ action: 'verify', visitIds: [r.id] })}>
        ✓ {tx(lang, 'anm.verify')}
      </button>
      {!isSentBack(r) && (
        <button type="button" className="btn quiet" onClick={() => setNote('')}>
          {tx(lang, 'anm.sendBack')}
        </button>
      )}
    </span>
  )
}

/** Latest visit against the one before: what differs, and what the ANM can do about it. */
function CompareBox({ w, user, lang, act }: { w: WomanGroup; user: DemoUser; lang: Lang; act: (b: Record<string, unknown>) => Promise<void> }) {
  const latest = w.active[0]
  const prev = w.active[1]
  const confirmed = (latest.data.mismatchConfirmed as string[] | undefined) ?? []
  const to = latest.ashaId
  const defaultNote = tx(lang, 'anm.noteDraft', {
    name: w.name,
    date: text(latest.data.visitDate) ?? '',
    items: w.findings.map((f) => `${f.label} ${f.before} → ${f.latest}`).join('; '),
  })
  const [draft, setDraft] = useState<string | null>(null)
  const reply = w.note?.data.reply as { code: keyof typeof REPLY_KEY; at: string } | null | undefined

  return (
    <div className={`compare-box ${w.flag ?? ''}`}>
      <p className="compare-title">
        {w.flag === 'resolved' ? '✓' : w.flag === 'conflict' ? '≠' : '?'} {tx(lang, 'anm.compareTitle', { a: text(prev.data.visitDate) ?? '', b: text(latest.data.visitDate) ?? '' })}
      </p>
      <table className="compare-table">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">{tx(lang, 'anm.before')}</th>
            <th scope="col">{tx(lang, 'anm.latest')}</th>
            <th scope="col" />
          </tr>
        </thead>
        <tbody>
          {w.findings.map((f) => (
            <tr key={f.field} className={f.severity}>
              <th scope="row">{FIELD_LABEL[f.field] ? t(lang, FIELD_LABEL[f.field]) : f.label}</th>
              <td>{f.field === 'asha' ? ashaName(f.before) : f.before}</td>
              <td>{f.field === 'asha' ? ashaName(f.latest) : f.latest}</td>
              <td className="muted">
                {f.note}
                {confirmed.includes(f.field) && <span className="pill info">{tx(lang, 'anm.ashaConfirmed')}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {w.note && (
        <p className="compare-note">
          ✉ {tx(lang, 'anm.noteSent', { name: ashaName(w.note.ashaId), time: time(text(w.note.data.createdAt), lang) })}
          {' · '}
          {reply ? (
            <strong>
              {tx(lang, 'anm.ashaReplied')}: “{tx(lang, REPLY_KEY[reply.code])}”
            </strong>
          ) : w.note.data.readAt ? (
            tx(lang, 'anm.noteRead')
          ) : (
            tx(lang, 'anm.noteNotRead')
          )}
        </p>
      )}

      {w.flag !== 'resolved' && (
        <div className="compare-actions">
          <button type="button" className="btn primary" onClick={() => void act({ action: 'keep', latestId: latest.id, setAsideIds: w.active.slice(1).map((r) => r.id), choice: 'kept_latest' })}>
            {tx(lang, 'anm.keepLatest')}
          </button>
          <button type="button" className="btn" onClick={() => void act({ action: 'keep', latestId: latest.id, setAsideIds: [latest.id], choice: 'kept_earlier' })}>
            {tx(lang, 'anm.keepEarlier')}
          </button>
          {to && draft === null && (
            <button type="button" className="btn" onClick={() => setDraft(defaultNote)}>
              ✉ {tx(lang, 'anm.askAsha', { name: ashaName(to) })}
            </button>
          )}
        </div>
      )}
      {w.flag === 'resolved' && w.resolved && (
        <p className="muted">{tx(lang, w.resolved.choice === 'kept_earlier' ? 'anm.keptEarlier' : 'anm.keptLatest', { time: time(w.resolved.at, lang) })}</p>
      )}

      {draft !== null && to && (
        <form
          className="compare-compose"
          onSubmit={(e) => {
            e.preventDefault()
            void act({ action: 'message', toAshaId: to, womanName: w.name, visitId: latest.id, text: draft, findings: w.findings }).then(() => setDraft(null))
          }}
        >
          <label htmlFor={`note-${latest.id}`}>{tx(lang, 'anm.noteTo', { name: ashaName(to) })}</label>
          <textarea id={`note-${latest.id}`} rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="compare-actions">
            <button type="submit" className="btn primary" disabled={!draft.trim()}>
              ✉ {tx(lang, 'anm.send')}
            </button>
            <button type="button" className="btn quiet" onClick={() => setDraft(null)}>
              {tx(lang, 'anm.cancel')}
            </button>
          </div>
          <p className="muted small">{tx(lang, 'anm.noteHow')}</p>
        </form>
      )}
      <span hidden>{user.id}</span>
    </div>
  )
}
