import type { ReactNode } from 'react'
import { ifaText, reasonText, symptomText, t, ttText } from '../data/prompts'
import { DANGER_SYMPTOMS } from '../domain/dangerRules'
import type { Asking, FieldSource, Lang, Phase, SourceKey, Visit } from '../domain/types'
import { beneficiaryOf, womanName } from '../engine/conversation'

type FieldState = 'filled' | 'needed' | 'optional' | 'check' | 'asking'

const locale = (lang: Lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN')

function fmtDate(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
}

function fmtMonthYear(ym: string, lang: Lang): string {
  const d = new Date(`${ym}-01T00:00:00`)
  return Number.isNaN(d.getTime())
    ? ym
    : new Intl.DateTimeFormat(locale(lang), { month: 'short', year: 'numeric' }).format(d)
}

function sourceText(src: FieldSource | undefined, lang: Lang): string | null {
  if (!src) return null
  if (src.source === 'speech') {
    const pct = src.confidence > 0 && src.confidence < 1 ? ` ${Math.round(src.confidence * 100)}%` : ''
    return `${t(lang, 'ui.srcSpoken')}${pct}`
  }
  if (src.source === 'llm') return t(lang, 'ui.srcAi')
  return t(lang, 'ui.srcTyped')
}

interface FieldProps {
  label: string
  state: FieldState
  lang: Lang
  hint?: string
  source?: string | null
  /** shown next to the state, e.g. a danger flag */
  flag?: { text: string; tone: 'danger' | 'warn' } | null
  /** changes each time the value is filled, to replay the highlight */
  stamp?: number
  children: ReactNode
}

const STATE_KEY = {
  filled: 'ui.stateFilled',
  needed: 'ui.stateNeeded',
  optional: 'ui.stateOptional',
  check: 'ui.stateCheck',
  asking: 'ui.stateAsking',
} as const

function Field({ label, state, lang, hint, source, flag, stamp, children }: FieldProps) {
  return (
    <div
      key={stamp ?? 0}
      className={`field ${state}${flag ? ` flag-${flag.tone}` : ''}${stamp ? ' fresh' : ''}`}
    >
      <div className="field-top">
        <span className="field-label">{label}</span>
        <span className="field-state">
          <span className="state-dot" aria-hidden="true" />
          {t(lang, STATE_KEY[state])}
        </span>
      </div>
      <div className="field-value">{children}</div>
      <div className="field-foot">
        <span className="field-hint">{hint}</span>
        {flag && <span className={`flagpill ${flag.tone}`}>{flag.text}</span>}
        {source && !flag && <span className="field-source">{source}</span>}
      </div>
    </div>
  )
}

interface Props {
  visit: Visit
  lang: Lang
  phase: Phase
  asking: Asking
  recheck: Array<'bp' | 'hb'>
  /** per field key, a number that changes whenever that field is filled */
  stamps: Record<string, number>
  onChangeWoman: () => void
  onNewVisit: () => void
}

export function RecordPanel({ visit: v, lang, phase, asking, recheck, stamps, onChangeWoman, onNewVisit }: Props) {
  const b = beneficiaryOf(v)
  const name = womanName(v, lang)
  const isNew = v.beneficiaryId?.startsWith('new:')
  const ward = b?.ward ?? v.spokenWard
  const reasons = v.referral.reasons

  const askingField: string | null =
    asking === 'gestationMonth'
      ? 'month'
      : asking === 'bp'
        ? 'bp'
        : asking === 'hb' || asking === 'hbValue'
          ? 'hb'
          : asking === 'ttDoses'
            ? 'tt'
            : asking === 'ifaStatus'
              ? 'ifa'
              : asking === 'recheck'
                ? (recheck[0] ?? null)
                : null

  const hbDone = v.hbTested === false || (v.hbTested === true && v.hb != null)
  const filled = {
    woman: v.beneficiaryId !== null,
    month: v.gestationMonth != null,
    bp: v.bpSystolic != null && v.bpDiastolic != null,
    hb: hbDone,
    tt: v.ttDoses != null,
    ifa: v.ifaStatus != null,
  }
  const required = Object.values(filled)
  const doneCount = required.filter(Boolean).length

  const stateOf = (key: 'month' | 'bp' | 'hb' | 'tt' | 'ifa'): FieldState =>
    recheck.includes(key as 'bp' | 'hb') && filled[key]
      ? 'check'
      : filled[key]
        ? 'filled'
        : askingField === key
          ? 'asking'
          : 'needed'

  const src = (k: SourceKey) => sourceText(v.source[k], lang)

  const bpFlag = reasons.includes('bp_very_high')
    ? { text: t(lang, 'ui.flagVeryHigh'), tone: 'danger' as const }
    : reasons.includes('bp_high')
      ? { text: t(lang, 'ui.flagHigh'), tone: 'danger' as const }
      : null
  const hbFlag = reasons.includes('hb_severe')
    ? { text: t(lang, 'ui.flagLow'), tone: 'danger' as const }
    : v.hbTested && v.hb != null && v.hb < 11
      ? { text: t(lang, 'ui.flagAnaemia'), tone: 'warn' as const }
      : null

  const symptoms = v.symptoms.filter((s) => s !== 'none')

  return (
    <section className="record" aria-label={t(lang, 'ui.record')}>
      <header className="record-head">
        <div className="record-id">
          <p className="eyebrow">
            {t(lang, 'ui.anc')} <span className="sep">/</span> {fmtDate(v.visitDate, lang)}
          </p>
          {v.beneficiaryId ? (
            <h1 className="woman" key={stamps.woman ?? 0}>
              {name}
            </h1>
          ) : (
            <h1 className="woman waiting">{t(lang, 'ui.waitingName')}</h1>
          )}
          {v.beneficiaryId ? (
            <p className="meta">
              {ward != null && (
                <span>
                  {t(lang, 'ui.ward')} <b>{ward}</b>
                </span>
              )}
              {b && (
                <>
                  <span>
                    {t(lang, 'ui.husband')} <b>{lang === 'hi' ? b.husbandHi : b.husband}</b>
                  </span>
                  <span>
                    {t(lang, 'ui.age')} <b>{b.age}</b> {t(lang, 'ui.years')}
                  </span>
                  <span>
                    {t(lang, 'ui.lmp')} <b>{fmtMonthYear(b.lmpMonth, lang)}</b>
                  </span>
                </>
              )}
              {isNew && <span className="tag">{t(lang, 'ui.newWomanTag')}</span>}
              <button className="link" onClick={onChangeWoman}>
                {t(lang, 'ui.change')}
              </button>
            </p>
          ) : (
            <p className="meta muted">{t(lang, 'ui.waitingMeta')}</p>
          )}
        </div>

        <div className="progress" aria-label={t(lang, 'ui.progress', { m: doneCount, n: required.length })}>
          <div className="progress-bar" aria-hidden="true">
            {required.map((ok, i) => (
              <i key={i} className={ok ? 'on' : ''} />
            ))}
          </div>
          <p className="progress-text">{t(lang, 'ui.progress', { m: doneCount, n: required.length })}</p>
        </div>
      </header>

      {phase === 'SAVED' && (
        <div className="saved-note" role="status">
          <span>{t(lang, 'ui.savedBanner')}</span>
          <button className="btn primary" onClick={onNewVisit}>
            {t(lang, 'ui.newVisit')}
          </button>
        </div>
      )}

      {v.referral.needed && (
        <div className="referral" role="alert">
          <p className="referral-title">{t(lang, 'ui.referralTitle')}</p>
          <ul className="referral-reasons">
            {reasons.map((r) => (
              <li key={r}>{reasonText(lang, r)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="sections">
        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secChecks')}</h3>
          <div className="grid">
            <Field
              label={t(lang, 'ui.label.month')}
              state={stateOf('month')}
              lang={lang}
              hint={t(lang, 'ui.hintMonth')}
              source={src('gestationMonth')}
              stamp={stamps.month}
            >
              {filled.month ? (
                <>
                  <span className="num">{v.gestationMonth}</span>
                  <span className="unit">{t(lang, 'ui.ofNine')}</span>
                  <span className="months" aria-hidden="true">
                    {Array.from({ length: 9 }, (_, i) => (
                      <i key={i} className={i < (v.gestationMonth ?? 0) ? 'on' : ''} />
                    ))}
                  </span>
                </>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>

            <Field
              label={t(lang, 'ui.label.bp')}
              state={stateOf('bp')}
              lang={lang}
              hint={t(lang, 'ui.hintBp')}
              source={src('bp')}
              flag={bpFlag}
              stamp={stamps.bp}
            >
              {filled.bp ? (
                <>
                  <span className="num">
                    {v.bpSystolic}
                    <span className="slash">/</span>
                    {v.bpDiastolic}
                  </span>
                  <span className="unit">mmHg</span>
                </>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>

            <Field
              label={t(lang, 'ui.label.hb')}
              state={stateOf('hb')}
              lang={lang}
              hint={t(lang, 'ui.hintHb')}
              source={src('hb') ?? src('hbTested')}
              flag={hbFlag}
              stamp={stamps.hb}
            >
              {v.hbTested === false ? (
                <span className="word">{t(lang, 'ui.notTested')}</span>
              ) : v.hbTested && v.hb != null ? (
                <>
                  <span className="num">{v.hb}</span>
                  <span className="unit">g/dL</span>
                </>
              ) : v.hbTested ? (
                <span className="word muted">{t(lang, 'ask.hbValue')}</span>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>

            <Field
              label={t(lang, 'ui.label.weight')}
              state={v.weightKg != null ? 'filled' : 'optional'}
              lang={lang}
              hint={t(lang, 'ui.hintWeight')}
              source={src('weightKg')}
              stamp={stamps.weight}
            >
              {v.weightKg != null ? (
                <>
                  <span className="num">{v.weightKg}</span>
                  <span className="unit">kg</span>
                </>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secCare')}</h3>
          <div className="grid">
            <Field
              label={t(lang, 'ui.label.tt')}
              state={stateOf('tt')}
              lang={lang}
              hint={t(lang, 'ui.hintTt')}
              source={src('ttDoses')}
              stamp={stamps.tt}
            >
              {v.ttDoses ? (
                <>
                  <span className="num">{ttText(lang, v.ttDoses)}</span>
                  {(v.ttDoses === '1' || v.ttDoses === '2') && <span className="unit">{t(lang, 'ui.doses')}</span>}
                </>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>

            <Field
              label={t(lang, 'ui.label.ifa')}
              state={stateOf('ifa')}
              lang={lang}
              hint={t(lang, 'ui.hintIfa')}
              source={src('ifaStatus')}
              stamp={stamps.ifa}
            >
              {v.ifaStatus ? (
                <span className="word">{ifaText(lang, v.ifaStatus)}</span>
              ) : (
                <span className="empty">&mdash;</span>
              )}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secNotes')}</h3>
          <div className="grid">
            <Field
              label={t(lang, 'ui.label.symptoms')}
              state={symptoms.length || v.symptoms.includes('none') ? 'filled' : 'optional'}
              lang={lang}
              hint={t(lang, 'ui.hintSymptoms')}
              source={src('symptoms')}
              stamp={stamps.symptoms}
            >
              {symptoms.length ? (
                <ul className="tags">
                  {symptoms.map((s) => (
                    <li key={s} className={(DANGER_SYMPTOMS as readonly string[]).includes(s) ? 'tag danger' : 'tag'}>
                      {symptomText(lang, s)}
                    </li>
                  ))}
                </ul>
              ) : v.symptoms.includes('none') ? (
                <span className="word">{symptomText(lang, 'none')}</span>
              ) : (
                <span className="word muted">{t(lang, 'ui.noneReported')}</span>
              )}
            </Field>

            <Field
              label={t(lang, 'ui.label.notes')}
              state={v.notes ? 'filled' : 'optional'}
              lang={lang}
              hint={t(lang, 'ui.hintNotes')}
              source={src('notes')}
              stamp={stamps.notes}
            >
              {v.notes ? <span className="word">{v.notes}</span> : <span className="empty">&mdash;</span>}
            </Field>
          </div>
        </section>
      </div>
    </section>
  )
}
