import { describe, expect, it } from 'vitest'
import { checkOf, isClean, isSentBack, isSetAside, isVerified, summariseChecks, withSentBack, withSetAside, withVerified, withoutSetAside } from '../src/domain/verify'
import type { Finding } from '../src/domain/compare'

const U = '2026-12-13T10:00:00.000Z'
const finding: Finding = { field: 'ttDoses', label: 'Td doses', before: '2', latest: '1', severity: 'conflict', note: 'x' }

describe('verified and sent back', () => {
  it('a plain visit is neither', () => {
    expect(isVerified({ updatedAt: U })).toBe(false)
    expect(isVerified({ updatedAt: U, review: null })).toBe(false)
    expect(isSentBack({ updatedAt: U })).toBe(false)
  })
  it('verified while the check was made on this copy', () => {
    const review = withVerified(null, '2026-12-13T11:00:00Z', 'N1', U)
    expect(isVerified({ updatedAt: U, review })).toBe(true)
  })
  it('the tick drops when the visit changes', () => {
    const review = withVerified(null, '2026-12-13T11:00:00Z', 'N1', U)
    expect(isVerified({ updatedAt: '2026-12-13T10:30:00.000Z', review })).toBe(false)
  })
  it('compares moments, not text: Z and +00:00 are the same instant', () => {
    const review = withVerified(null, '2026-12-13T11:00:00Z', 'N1', '2026-12-13T10:00:00+00:00')
    expect(isVerified({ updatedAt: U, review })).toBe(true)
    expect(isVerified({ updatedAt: '2026-12-13T10:00:00.000+00:00', review: withVerified(null, 'x', 'N1', U) })).toBe(true)
  })
  it('sent back works the same way', () => {
    const review = withSentBack(null, '2026-12-13T11:00:00Z', 'N1', 'Check the Hb', U)
    expect(isSentBack({ updatedAt: U, review })).toBe(true)
    expect(isSentBack({ updatedAt: '2026-12-13T10:30:00Z', review })).toBe(false)
  })
})

describe('changes merge into the review', () => {
  it('verifying clears a sent-back, sending back clears a verification', () => {
    const sent = withSentBack(null, 't1', 'N1', 'look again', U)
    const verified = withVerified(sent, 't2', 'N1', U)
    expect(verified.sentBackAt).toBeUndefined()
    expect(verified.sentBackNote).toBeUndefined()
    const back = withSentBack(verified, 't3', 'N1', 'no', U)
    expect(back.verifiedAt).toBeUndefined()
    expect(back.verifiedFor).toBeUndefined()
  })
  it('setting aside keeps a verification, and restoring keeps it too', () => {
    const verified = withVerified(null, 't1', 'N1', U)
    const aside = withSetAside(verified, 't2', 'N1')
    expect(isSetAside({ updatedAt: U, review: aside })).toBe(true)
    expect(isVerified({ updatedAt: U, review: aside })).toBe(true)
    const restored = withoutSetAside(aside)
    expect(isSetAside({ updatedAt: U, review: restored })).toBe(false)
    expect(isVerified({ updatedAt: U, review: restored })).toBe(true)
  })
  it('restoring a plain set-aside leaves no review at all', () => {
    expect(withoutSetAside(withSetAside(null, 't', 'N1'))).toBeNull()
    expect(withoutSetAside(null)).toBeNull()
  })
})

describe('isClean', () => {
  it('no findings, not set aside, not decided yet', () => {
    expect(isClean([], { updatedAt: U })).toBe(true)
  })
  it('not clean with a finding, set aside, verified or sent back', () => {
    expect(isClean([finding], { updatedAt: U })).toBe(false)
    expect(isClean([], { updatedAt: U, review: withSetAside(null, 't', 'N1') })).toBe(false)
    expect(isClean([], { updatedAt: U, review: withVerified(null, 't', 'N1', U) })).toBe(false)
    expect(isClean([], { updatedAt: U, review: withSentBack(null, 't', 'N1', 'n', U) })).toBe(false)
  })
  it('a visit changed since it was verified is clean again', () => {
    expect(isClean([], { updatedAt: '2026-12-13T12:00:00Z', review: withVerified(null, 't', 'N1', U) })).toBe(true)
  })
})

describe('what the phone is told', () => {
  it('checkOf', () => {
    expect(checkOf('v1', '2026-12-03', { updatedAt: U, review: withVerified(null, 't', 'N1', U) })).toEqual({ id: 'v1', visitDate: '2026-12-03', verified: true, sentBack: null })
    expect(checkOf('v2', undefined, { updatedAt: U, review: withSentBack(null, 'tt', 'N1', 'Check Hb', U) })).toEqual({ id: 'v2', visitDate: null, verified: false, sentBack: { at: 'tt', note: 'Check Hb' } })
  })
  it('summariseChecks counts this month, verified, and every sent-back one', () => {
    const checks = [
      { id: 'a', visitDate: '2026-12-03', verified: true, sentBack: null },
      { id: 'b', visitDate: '2026-12-10', verified: false, sentBack: null },
      { id: 'c', visitDate: '2026-11-23', verified: true, sentBack: null },
      { id: 'd', visitDate: '2026-11-02', verified: false, sentBack: { at: 't', note: 'n' } },
    ]
    expect(summariseChecks(checks, '2026-12')).toEqual({ visits: 2, verified: 1, sentBack: 1 })
  })
})
