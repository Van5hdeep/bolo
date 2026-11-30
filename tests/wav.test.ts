import { describe, expect, it } from 'vitest'
import { isSilent, splitForStt } from '../src/voice/wav'

const RATE = 16000

/** `seconds` of a steady tone, with a quiet gap of `gap` seconds starting at each time in `gapsAt`. */
function speech(seconds: number, gapsAt: number[] = [], gap = 0.4): Float32Array {
  const out = new Float32Array(Math.floor(seconds * RATE))
  for (let i = 0; i < out.length; i++) {
    const at = i / RATE
    const quiet = gapsAt.some((g) => at >= g && at < g + gap)
    out[i] = quiet ? 0 : 0.3 * Math.sin(i / 7)
  }
  return out
}

const seconds = (a: Float32Array) => a.length / RATE

describe('splitForStt', () => {
  it('leaves a clip within the limit whole', () => {
    const clip = speech(20)
    const parts = splitForStt(clip, RATE)
    expect(parts).toHaveLength(1)
    expect(parts[0].length).toBe(clip.length)
  })

  it('cuts a long clip into pieces of at most 25 seconds that together are all of it', () => {
    const clip = speech(70)
    const parts = splitForStt(clip, RATE)
    expect(parts.length).toBeGreaterThanOrEqual(3)
    for (const p of parts) expect(seconds(p)).toBeLessThanOrEqual(25)
    expect(parts.reduce((n, p) => n + p.length, 0)).toBe(clip.length)
  })

  it('cuts at a pause rather than through a word', () => {
    // a pause at 22 s, inside the last six seconds before the 25 s limit
    const clip = speech(40, [22])
    const [first] = splitForStt(clip, RATE)
    expect(seconds(first)).toBeGreaterThan(22)
    expect(seconds(first)).toBeLessThan(22.5)
  })

  it('handles a recording of several minutes', () => {
    const parts = splitForStt(speech(300), RATE)
    expect(parts.length).toBeGreaterThanOrEqual(12)
    expect(parts.length).toBeLessThanOrEqual(16)
    for (const p of parts) expect(seconds(p)).toBeLessThanOrEqual(25)
    expect(parts.reduce((n, p) => n + p.length, 0)).toBe(300 * RATE)
  })
})

describe('isSilent', () => {
  it('is true for nothing but quiet, false once there is speech', () => {
    expect(isSilent(new Float32Array(RATE))).toBe(true)
    expect(isSilent(speech(1))).toBe(false)
  })
})
