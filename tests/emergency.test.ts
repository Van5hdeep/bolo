import { describe, expect, it } from 'vitest'
import { callScript } from '../src/components/SosCard'
import { emergencyLevel } from '../src/domain/emergency'
import type { SosEvent } from '../src/store/sos'

describe('emergency level', () => {
  it('bleeding, fits, very high BP and the other immediate signs are an emergency now', () => {
    for (const code of ['bleeding', 'convulsions', 'bp_very_high', 'preeclampsia', 'blurred_vision', 'reduced_fetal_movement', 'leaking_fluid']) {
      expect(emergencyLevel([code])).toBe('now')
    }
  })
  it('raised BP alone or very low Hb means the PHC today', () => {
    expect(emergencyLevel(['bp_high'])).toBe('today')
    expect(emergencyLevel(['hb_severe'])).toBe('today')
    expect(emergencyLevel(['bp_high', 'bleeding'])).toBe('now')
    expect(emergencyLevel([])).toBeNull()
  })
})

describe('what to say on the call', () => {
  const ev = { womanName: 'Sunita Devi', ward: 4, gestationMonth: 8, bp: '168/112', signs: ['bp_very_high', 'blurred_vision'] } as unknown as SosEvent
  it('gives the call-taker what happened, where, and who is calling', () => {
    const s = callScript('en', ev, 'Rampur', 'Kavita Kumari')
    expect(s).toContain('Pregnant woman, month 8.')
    expect(s).toContain('BP 168/112.')
    expect(s).toContain('Name Sunita Devi, ward 4, Rampur.')
    expect(s).toContain('I am ASHA Kavita Kumari.')
  })
  it('works without a name or month', () => {
    const s = callScript('hi', { ...ev, womanName: '', gestationMonth: null, bp: null }, 'Rampur', 'Kavita Kumari')
    expect(s).toContain('गर्भवती महिला।')
    expect(s).not.toContain('नाम')
  })
})
