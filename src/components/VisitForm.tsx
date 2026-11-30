import type { ReactNode } from 'react'
import { ifaText, symptomText, t, ttText } from '../data/prompts'
import type { Lang, Visit } from '../domain/types'

interface RowProps {
  label: string
  value: ReactNode
  state: 'ok' | 'needed' | 'optional'
  note?: ReactNode
  neededText: string
}

function Row({ label, value, state, note, neededText }: RowProps) {
  return (
    <div className={`row ${state}`}>
      <span className="row-label">{label}</span>
      <span className="row-value">{state === 'needed' ? '—' : value}</span>
      <span className="row-flag">
        {state === 'ok' && (
          <span className="tick" aria-label="filled">
            ✓
          </span>
        )}
        {state === 'needed' && (
          <span className="dot-needed">
            <span className="dot" aria-hidden="true">
              ●
            </span>{' '}
            {neededText}
          </span>
        )}
        {note}
      </span>
    </div>
  )
}

export function VisitForm({ visit: v, lang }: { visit: Visit; lang: Lang }) {
  const needed = t(lang, 'ui.needed')
  const bpFlag = v.referral.reasons.includes('bp_very_high') ? (
    <span className="warn">⚠ {lang === 'hi' ? 'बहुत ज़्यादा' : 'very high'}</span>
  ) : v.referral.reasons.includes('bp_high') ? (
    <span className="warn">⚠ {lang === 'hi' ? 'ज़्यादा' : 'high'}</span>
  ) : null
  const hbFlag = v.referral.reasons.includes('hb_severe') ? (
    <span className="warn">⚠ {lang === 'hi' ? 'बहुत कम' : 'very low'}</span>
  ) : null
  const symptoms = v.symptoms.filter((s) => s !== 'none')

  return (
    <section className="card form-card" aria-label="Visit form">
      <Row
        label={t(lang, 'label.month')}
        value={v.gestationMonth}
        state={v.gestationMonth != null ? 'ok' : 'needed'}
        neededText={needed}
      />
      <Row
        label={t(lang, 'label.bp')}
        value={`${v.bpSystolic}/${v.bpDiastolic}`}
        state={v.bpSystolic != null && v.bpDiastolic != null ? 'ok' : 'needed'}
        note={bpFlag}
        neededText={needed}
      />
      <Row
        label={t(lang, 'label.hb')}
        value={v.hbTested === false ? t(lang, 'ui.notTested') : v.hb != null ? `${v.hb} g/dL` : '…'}
        state={v.hbTested === false || (v.hbTested && v.hb != null) ? 'ok' : 'needed'}
        note={hbFlag}
        neededText={needed}
      />
      <Row
        label={t(lang, 'label.tt')}
        value={v.ttDoses ? ttText(lang, v.ttDoses) : ''}
        state={v.ttDoses ? 'ok' : 'needed'}
        neededText={needed}
      />
      <Row
        label={t(lang, 'label.ifa')}
        value={v.ifaStatus ? ifaText(lang, v.ifaStatus) : ''}
        state={v.ifaStatus ? 'ok' : 'needed'}
        neededText={needed}
      />
      {v.weightKg != null && (
        <Row label={t(lang, 'label.weight')} value={`${v.weightKg} kg`} state="ok" neededText={needed} />
      )}
      {(symptoms.length > 0 || v.symptoms.includes('none')) && (
        <Row
          label={t(lang, 'label.symptoms')}
          value={symptoms.length ? symptoms.map((s) => symptomText(lang, s)).join(', ') : symptomText(lang, 'none')}
          state="ok"
          neededText={needed}
        />
      )}
      {v.notes && <Row label={t(lang, 'label.notes')} value={v.notes} state="ok" neededText={needed} />}
    </section>
  )
}
