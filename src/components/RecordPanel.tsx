import { useState } from 'react'
import type { ReactNode } from 'react'
import { tx } from '../data/uiExtra'
import {
  counselText,
  deliveryText,
  fetalText,
  ifaText,
  reasonText,
  referredText,
  riskText,
  symptomText,
  t,
  ttText,
  urineText,
} from '../data/prompts'
import { DANGER_SYMPTOMS } from '../domain/dangerRules'
import { expectedDeliveryDate, missingRequired, weeksOfPregnancy } from '../domain/schema'
import type { Asking, FieldSource, Lang, Phase, SourceKey, Visit } from '../domain/types'
import { localeOf } from '../engine/language'
import { BmiMeter } from './BmiMeter'

type FieldState = 'filled' | 'needed' | 'optional' | 'check' | 'asking'

function fmtDate(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
}

function sourceText(src: FieldSource | undefined, lang: Lang): string | null {
  if (!src) return null
  if (src.source === 'record') return t(lang, 'ui.srcRecord')
  if (src.source === 'speech') {
    const pct = src.confidence > 0 && src.confidence < 1 ? ` ${Math.round(src.confidence * 100)}%` : ''
    return `${t(lang, 'ui.srcSpoken')}${pct}`
  }
  if (src.source === 'llm') return t(lang, 'ui.srcAi')
  return t(lang, 'ui.srcTyped')
}

const STATE_KEY = {
  filled: 'ui.stateFilled',
  needed: 'ui.stateNeeded',
  optional: 'ui.stateOptional',
  check: 'ui.stateCheck',
  asking: 'ui.stateAsking',
} as const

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

function Field({ label, state, lang, hint, source, flag, stamp, children }: FieldProps) {
  return (
    <div key={stamp ?? 0} className={`field ${state}${flag ? ` flag-${flag.tone}` : ''}${stamp ? ' fresh' : ''}`}>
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

const Dash = () => <span className="empty">&mdash;</span>
const Word = ({ children, muted }: { children: ReactNode; muted?: boolean }) => (
  <span className={`word${muted ? ' muted' : ''}`}>{children}</span>
)
const Num = ({ value, unit }: { value: ReactNode; unit?: string }) => (
  <>
    <span className="num">{value}</span>
    {unit && <span className="unit">{unit}</span>}
  </>
)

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
  onSave: () => void
  onViewSaved: () => void
  /** typed RCH ID: 12 digits, or null when cleared or not complete */
  onRch?: (value: string | null) => void
}

/** The RCH ID is typed (numeric keypad); a wrong length shows an error and is not kept. */
function RchInput({ value, lang, onChange }: { value: string | null | undefined; lang: Lang; onChange: (v: string | null) => void }) {
  const [text, setText] = useState(value ?? '')
  const bad = text !== '' && !/^\d{12}$/.test(text)
  return (
    <>
      <input
        className="rch-input mono"
        inputMode="numeric"
        autoComplete="off"
        maxLength={12}
        placeholder="000000000000"
        value={text}
        aria-label={tx(lang, 'log.rch')}
        aria-invalid={bad}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 12)
          setText(digits)
          onChange(digits.length === 12 ? digits : null)
        }}
      />
      {bad && (
        <span className="rch-error" role="alert">
          {tx(lang, 'rch.error')}
        </span>
      )}
    </>
  )
}

export function RecordPanel({ visit: v, lang, phase, asking, recheck, stamps, onChangeWoman, onNewVisit, onSave, onViewSaved, onRch }: Props) {
  const name = v.spokenName ?? ''
  const reasons = v.referral.reasons
  const yn = (b: boolean) => t(lang, b ? 'ui.yes' : 'ui.no')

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
    recheck.includes(key as 'bp' | 'hb') && filled[key] ? 'check' : filled[key] ? 'filled' : askingField === key ? 'asking' : 'needed'
  const optional = (isSet: boolean): FieldState => (isSet ? 'filled' : 'optional')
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

  // what is still needed before the visit can be saved
  const missing = missingRequired(v)
  const labelFor = (m: (typeof missing)[number]) =>
    t(lang, m === 'gestationMonth' ? 'ui.label.month' : m === 'bp' ? 'ui.label.bp' : m === 'ttDoses' ? 'ui.label.tt' : m === 'ifaStatus' ? 'ui.label.ifa' : 'ui.label.hb')
  const needs = [...(v.beneficiaryId ? [] : [t(lang, 'ui.col.woman')]), ...missing.map(labelFor)]
  const canSave = needs.length === 0 && phase !== 'SAVED'

  const lmpWeeks = v.lmpDate ? weeksOfPregnancy(v.lmpDate, v.visitDate) : null
  const showRiskNone = !v.highRisk && filled.woman && doneCount === required.length

  return (
    <section className="record" aria-label={t(lang, 'ui.record')}>
      <header className="record-head">
        <div className="record-id">
          <p className="eyebrow">
            {t(lang, 'ui.anc')} <span className="sep">/</span> {fmtDate(v.visitDate, lang)}
            {v.ancVisitNo != null && (
              <>
                {' '}
                <span className="sep">/</span> {t(lang, 'ui.visitNo', { n: v.ancVisitNo })}
              </>
            )}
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
              {v.spokenWard != null && (
                <span>
                  {t(lang, 'ui.ward')} <b>{v.spokenWard}</b>
                </span>
              )}
              {v.husbandName && (
                <span>
                  {t(lang, 'ui.husband')} <b>{v.husbandName}</b>
                </span>
              )}
              {v.age != null && (
                <span>
                  {t(lang, 'ui.age')} <b>{v.age}</b> {t(lang, 'ui.years')}
                </span>
              )}
              {v.lmpDate && (
                <span>
                  {t(lang, 'ui.lmp')} <b>{fmtDate(v.lmpDate, lang)}</b>
                  {lmpWeeks != null && lmpWeeks >= 0 && <> ({t(lang, 'ui.weeks', { n: lmpWeeks })})</>}
                </span>
              )}
              {v.lmpDate && (
                <span>
                  {t(lang, 'ui.edd')} <b>{fmtDate(expectedDeliveryDate(v.lmpDate), lang)}</b>
                </span>
              )}
              <button className="link" onClick={onChangeWoman}>
                {t(lang, 'ui.change')}
              </button>
            </p>
          ) : (
            <p className="meta muted">{t(lang, 'ui.waitingMeta')}</p>
          )}
          {(v.highRisk || showRiskNone) && (
            <p className="risk-line">
              <span className={`riskpill ${v.highRisk ? 'high' : 'none'}`}>{t(lang, v.highRisk ? 'ui.riskHigh' : 'ui.riskNone')}</span>
              {v.riskFactors.length > 0 && <span className="risk-factors">{v.riskFactors.map((r) => riskText(lang, r)).join(' · ')}</span>}
            </p>
          )}
        </div>

        <div className="progress-box">
          <div className="progress" aria-label={t(lang, 'ui.progress', { m: doneCount, n: required.length })}>
            <div className="progress-bar" aria-hidden="true">
              {required.map((ok, i) => (
                <i key={i} className={ok ? 'on' : ''} />
              ))}
            </div>
            <p className="progress-text">{t(lang, 'ui.progress', { m: doneCount, n: required.length })}</p>
          </div>
          <button className="btn primary save-btn" onClick={onSave} disabled={!canSave}>
            {t(lang, 'ui.save')}
          </button>
          {needs.length > 0 && phase !== 'SAVED' && <p className="save-needs">{t(lang, 'ui.saveNeeds', { list: needs.join(', ') })}</p>}
        </div>
      </header>

      {phase === 'SAVED' && (
        <div className="saved-note" role="status">
          <span>{t(lang, 'ui.savedBanner')}</span>
          <span className="saved-actions">
            <button className="btn" onClick={onViewSaved}>
              {t(lang, 'ui.viewSaved')}
            </button>
            <button className="btn primary" onClick={onNewVisit}>
              {t(lang, 'ui.newVisit')}
            </button>
          </span>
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
          <h3 className="section-title">{t(lang, 'ui.secAbout')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.age')} state={optional(v.age != null)} lang={lang} hint={t(lang, 'ui.hintAge')} source={src('age')} stamp={stamps.age}>
              {v.age != null ? <Num value={v.age} unit={t(lang, 'ui.years')} /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.husband')} state={optional(!!v.husbandName)} lang={lang} hint={t(lang, 'ui.hintHusband')} source={src('husbandName')} stamp={stamps.husband}>
              {v.husbandName ? <Word>{v.husbandName}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.mobile')} state={optional(!!v.mobile)} lang={lang} hint={t(lang, 'ui.hintMobile')} source={src('mobile')} stamp={stamps.mobile}>
              {v.mobile ? <Num value={v.mobile} /> : <Dash />}
            </Field>
            {onRch && (
              <Field label={tx(lang, 'log.rch')} state={optional(!!v.rchId)} lang={lang} hint={tx(lang, 'rch.hint')} source={src('rchId')}>
                <RchInput key={`${v.beneficiaryId ?? 'none'}:${v.rchId ?? ''}`} value={v.rchId} lang={lang} onChange={onRch} />
              </Field>
            )}
            <Field label={t(lang, 'ui.label.lmp')} state={optional(!!v.lmpDate)} lang={lang} hint={t(lang, 'ui.hintLmp')} source={src('lmpDate')} stamp={stamps.lmp}>
              {v.lmpDate ? <Word>{fmtDate(v.lmpDate, lang)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.gravida')} state={optional(v.gravida != null)} lang={lang} hint={t(lang, 'ui.hintGravida')} source={src('gravida')} stamp={stamps.gravida}>
              {v.gravida != null ? <Num value={v.gravida} /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.para')} state={optional(v.para != null)} lang={lang} hint={t(lang, 'ui.hintPara')} source={src('para')} stamp={stamps.para}>
              {v.para != null ? <Num value={v.para} /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.caesarean')} state={optional(v.previousCaesarean != null)} lang={lang} hint={t(lang, 'ui.hintCaesarean')} source={src('previousCaesarean')} stamp={stamps.caesarean}>
              {v.previousCaesarean != null ? <Word>{yn(v.previousCaesarean)}</Word> : <Dash />}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secChecks')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.month')} state={stateOf('month')} lang={lang} hint={t(lang, 'ui.hintMonth')} source={src('gestationMonth')} stamp={stamps.month}>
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
                <Dash />
              )}
            </Field>
            <Field label={t(lang, 'ui.label.bp')} state={stateOf('bp')} lang={lang} hint={t(lang, 'ui.hintBp')} source={src('bp')} flag={bpFlag} stamp={stamps.bp}>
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
                <Dash />
              )}
            </Field>
            <Field label={t(lang, 'ui.label.pulse')} state={optional(v.pulse != null)} lang={lang} hint={t(lang, 'ui.hintPulse')} source={src('pulse')} stamp={stamps.pulse}>
              {v.pulse != null ? <Num value={v.pulse} unit="/min" /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.weight')} state={optional(v.weightKg != null)} lang={lang} hint={t(lang, 'ui.hintWeight')} source={src('weightKg')} stamp={stamps.weight}>
              {v.weightKg != null ? <Num value={v.weightKg} unit="kg" /> : <Dash />}
              <BmiMeter weightKg={v.weightKg} heightCm={v.heightCm} gestationMonth={v.gestationMonth} lang={lang} />
            </Field>
            <Field label={t(lang, 'ui.label.height')} state={optional(v.heightCm != null)} lang={lang} hint={t(lang, 'ui.hintHeight')} source={src('heightCm')} stamp={stamps.height}>
              {v.heightCm != null ? <Num value={v.heightCm} unit="cm" /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.hb')} state={stateOf('hb')} lang={lang} hint={t(lang, 'ui.hintHb')} source={src('hb') ?? src('hbTested')} flag={hbFlag} stamp={stamps.hb}>
              {v.hbTested === false ? (
                <Word>{t(lang, 'ui.notTested')}</Word>
              ) : v.hbTested && v.hb != null ? (
                <Num value={v.hb} unit="g/dL" />
              ) : v.hbTested ? (
                <Word muted>{t(lang, 'ask.hbValue')}</Word>
              ) : (
                <Dash />
              )}
            </Field>
            <Field label={t(lang, 'ui.label.urine')} state={optional(!!v.urineTest)} lang={lang} hint={t(lang, 'ui.hintUrine')} source={src('urineTest')} flag={v.urineTest === 'albumin' || v.urineTest === 'both' ? { text: t(lang, 'urine.albumin'), tone: 'warn' } : null} stamp={stamps.urine}>
              {v.urineTest ? <Word>{urineText(lang, v.urineTest)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.fetal')} state={optional(!!v.fetalMovement)} lang={lang} hint={t(lang, 'ui.hintFetal')} source={src('fetalMovement')} flag={v.fetalMovement && v.fetalMovement !== 'felt' ? { text: t(lang, 'reason.reduced_fetal_movement'), tone: 'danger' } : null} stamp={stamps.fetal}>
              {v.fetalMovement ? <Word>{fetalText(lang, v.fetalMovement)}</Word> : <Dash />}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secCare')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.tt')} state={stateOf('tt')} lang={lang} hint={t(lang, 'ui.hintTt')} source={src('ttDoses')} stamp={stamps.tt}>
              {v.ttDoses ? <Num value={ttText(lang, v.ttDoses)} unit={v.ttDoses === '1' || v.ttDoses === '2' ? t(lang, 'ui.doses') : undefined} /> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.ifa')} state={stateOf('ifa')} lang={lang} hint={t(lang, 'ui.hintIfa')} source={src('ifaStatus')} stamp={stamps.ifa}>
              {v.ifaStatus ? <Word>{ifaText(lang, v.ifaStatus)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.calcium')} state={optional(v.calciumGiven != null)} lang={lang} hint={t(lang, 'ui.hintCalcium')} source={src('calciumGiven')} stamp={stamps.calcium}>
              {v.calciumGiven != null ? <Word>{yn(v.calciumGiven)}</Word> : <Dash />}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secSymptoms')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.symptoms')} state={symptoms.length || v.symptoms.includes('none') ? 'filled' : 'optional'} lang={lang} hint={t(lang, 'ui.hintSymptoms')} source={src('symptoms')} stamp={stamps.symptoms}>
              {symptoms.length ? (
                <ul className="tags">
                  {symptoms.map((s) => (
                    <li key={s} className={(DANGER_SYMPTOMS as readonly string[]).includes(s) ? 'tag danger' : 'tag'}>
                      {symptomText(lang, s)}
                    </li>
                  ))}
                </ul>
              ) : v.symptoms.includes('none') ? (
                <Word>{symptomText(lang, 'none')}</Word>
              ) : (
                <Word muted>{t(lang, 'ui.noneReported')}</Word>
              )}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secBirth')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.delivery')} state={optional(!!v.placeOfDelivery)} lang={lang} hint={t(lang, 'ui.hintDelivery')} source={src('placeOfDelivery')} stamp={stamps.delivery}>
              {v.placeOfDelivery ? <Word>{deliveryText(lang, v.placeOfDelivery)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.transport')} state={optional(v.transportArranged != null)} lang={lang} hint={t(lang, 'ui.hintTransport')} source={src('transportArranged')} stamp={stamps.transport}>
              {v.transportArranged != null ? <Word>{yn(v.transportArranged)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.benefit')} state={optional(v.benefitRegistered != null)} lang={lang} hint={t(lang, 'ui.hintBenefit')} source={src('benefitRegistered')} stamp={stamps.benefit}>
              {v.benefitRegistered != null ? <Word>{yn(v.benefitRegistered)}</Word> : <Dash />}
            </Field>
          </div>
        </section>

        <section className="section">
          <h3 className="section-title">{t(lang, 'ui.secFollowup')}</h3>
          <div className="grid">
            <Field label={t(lang, 'ui.label.counselling')} state={optional(v.counselling.length > 0)} lang={lang} hint={t(lang, 'ui.hintCounselling')} source={src('counselling')} stamp={stamps.counselling}>
              {v.counselling.length ? (
                <ul className="tags">
                  {v.counselling.map((c) => (
                    <li key={c} className="tag">
                      {counselText(lang, c)}
                    </li>
                  ))}
                </ul>
              ) : (
                <Dash />
              )}
            </Field>
            <Field label={t(lang, 'ui.label.referredTo')} state={optional(!!v.referredTo)} lang={lang} hint={t(lang, 'ui.hintReferred')} source={src('referredTo')} stamp={stamps.referredTo}>
              {v.referredTo ? <Word>{referredText(lang, v.referredTo)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.nextVisit')} state={optional(!!v.nextVisitDate)} lang={lang} hint={t(lang, 'ui.hintNext')} source={src('nextVisitDate')} stamp={stamps.nextVisit}>
              {v.nextVisitDate ? <Word>{fmtDate(v.nextVisitDate, lang)}</Word> : <Dash />}
            </Field>
            <Field label={t(lang, 'ui.label.notes')} state={optional(!!v.notes)} lang={lang} hint={t(lang, 'ui.hintNotes')} source={src('notes')} stamp={stamps.notes}>
              {v.notes ? <Word>{v.notes}</Word> : <Dash />}
            </Field>
          </div>
        </section>
      </div>
    </section>
  )
}
