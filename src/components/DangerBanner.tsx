import { reasonText } from '../data/prompts'
import type { Lang, Referral } from '../domain/types'

export function DangerBanner({ referral, lang }: { referral: Referral; lang: Lang }) {
  if (!referral.needed) return null
  const reasons = referral.reasons.map((r) => reasonText(lang, r)).join(' · ')
  return (
    <div className="danger-banner" role="alert">
      <span className="danger-icon" aria-hidden="true">
        ⚠
      </span>
      <span>
        {reasons}: {lang === 'hi' ? 'आज ही PHC भेजिए' : 'refer to PHC today'}
      </span>
    </div>
  )
}
