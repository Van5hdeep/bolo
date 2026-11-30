import { describe, expect, it } from 'vitest'
import { encodeWav } from '../src/voice/wav'
import { forSpeech } from '../src/voice/tts'

describe('forSpeech', () => {
  it('spells out medical abbreviations in Hindi', () => {
    expect(forSpeech('BP ज़्यादा है। आज ही PHC भेजिए।', 'hi')).toBe('बी पी ज़्यादा है। आज ही पी एच सी भेजिए।')
    expect(forSpeech('Hb 9.5, TT 2, IFA खत्म', 'hi')).toBe('एच बी 9.5, टी टी 2, आई एफ ए खत्म')
  })
  it('spells them out in English', () => {
    expect(forSpeech('BP is high. Send her to the PHC today.', 'en')).toBe('B P is high. Send her to the P H C today.')
  })
  it('leaves other words alone, including words that merely contain the letters', () => {
    expect(forSpeech('Bpm TTY Hbs', 'en')).toBe('Bpm TTY Hbs')
  })
  it('tidies whitespace', () => {
    expect(forSpeech('  a   b ', 'en')).toBe('a b')
  })
})

describe('encodeWav', () => {
  const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)
  const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.slice(at, at + n))

  it('writes a valid 16 kHz mono PCM header', () => {
    const wav = encodeWav(new Float32Array(1600), 16000)
    const v = view(wav)
    expect(text(wav, 0, 4)).toBe('RIFF')
    expect(text(wav, 8, 4)).toBe('WAVE')
    expect(text(wav, 12, 4)).toBe('fmt ')
    expect(v.getUint16(20, true)).toBe(1) // PCM
    expect(v.getUint16(22, true)).toBe(1) // mono
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint32(28, true)).toBe(32000)
    expect(v.getUint16(34, true)).toBe(16)
    expect(text(wav, 36, 4)).toBe('data')
    expect(v.getUint32(40, true)).toBe(3200)
    expect(v.getUint32(4, true)).toBe(wav.length - 8)
    expect(wav.length).toBe(44 + 3200)
  })

  it('converts and clamps samples', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2, -2, 0.5]), 16000)
    const v = view(wav)
    const at = (i: number) => v.getInt16(44 + i * 2, true)
    expect([at(0), at(1), at(2), at(3), at(4)]).toEqual([0, 32767, -32768, 32767, -32768])
    expect(at(5)).toBeGreaterThan(16000)
    expect(at(5)).toBeLessThan(16500)
  })
})
