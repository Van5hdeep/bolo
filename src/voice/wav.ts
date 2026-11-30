/** Audio helpers: Gnani speech-to-text takes WAV, MP3, OGG, FLAC, AAC or M4A but not WebM, so recordings are re-encoded as 16 kHz mono WAV. */

export const STT_SAMPLE_RATE = 16000

/** 16-bit PCM WAV, mono. */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  writeText(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true) // fmt chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true) // byte rate
  view.setUint16(32, bytesPerSample, true) // block align
  view.setUint16(34, 16, true) // bits per sample
  writeText(36, 'data')
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Uint8Array(buffer)
}

/** Gnani takes at most 30 seconds per request; stay well inside it. */
export const MAX_CHUNK_SECONDS = 25
/** How far back from the limit we look for a pause to cut at. */
const CUT_SEARCH_SECONDS = 6
const CUT_WINDOW_SECONDS = 0.2

/** Start of the quietest stretch of audio between `from` and `to` (sample indices): a pause between words. */
function quietestPoint(samples: Float32Array, from: number, to: number, rate: number): number {
  const win = Math.max(1, Math.floor(rate * CUT_WINDOW_SECONDS))
  const hop = Math.max(1, Math.floor(win / 4))
  let best = to
  let bestEnergy = Infinity
  for (let s = Math.max(0, from); s + win <= to; s += hop) {
    let energy = 0
    for (let i = s; i < s + win; i++) energy += samples[i] * samples[i]
    if (energy < bestEnergy) {
      bestEnergy = energy
      best = s + Math.floor(win / 2)
    }
  }
  return best
}

/**
 * Cut a long recording into pieces the speech service accepts, each at a pause in her
 * speech so no word is split. A clip within the limit comes back whole.
 */
export function splitForStt(samples: Float32Array, rate: number, maxSeconds = MAX_CHUNK_SECONDS): Float32Array[] {
  const max = Math.floor(maxSeconds * rate)
  if (samples.length <= max) return [samples]
  const parts: Float32Array[] = []
  let start = 0
  while (samples.length - start > max) {
    const searchFrom = Math.max(start + Math.floor(rate), start + max - Math.floor(CUT_SEARCH_SECONDS * rate))
    const cut = quietestPoint(samples, searchFrom, start + max, rate)
    parts.push(samples.subarray(start, cut))
    start = cut
  }
  parts.push(samples.subarray(start))
  return parts
}

/** True when nothing in the clip rises above the background noise. */
export function isSilent(samples: Float32Array, threshold = 0.01): boolean {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > threshold) return false
  return true
}

/** Decode a recorded clip (WebM/Opus, MP4/AAC, ...) and resample it to 16 kHz mono. */
export async function recordingToSamples(clip: Blob): Promise<Float32Array> {
  const bytes = await clip.arrayBuffer()
  const ctx = new AudioContext()
  try {
    const decoded = await ctx.decodeAudioData(bytes)
    const frames = Math.max(1, Math.ceil(decoded.duration * STT_SAMPLE_RATE))
    const offline = new OfflineAudioContext(1, frames, STT_SAMPLE_RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start()
    const rendered = await offline.startRendering()
    return rendered.getChannelData(0)
  } finally {
    void ctx.close()
  }
}

/** A recording as one or more WAV files of at most 25 seconds each, skipping stretches of pure silence. */
export async function recordingToWavs(clip: Blob): Promise<Uint8Array[]> {
  const samples = await recordingToSamples(clip)
  return splitForStt(samples, STT_SAMPLE_RATE)
    .filter((part) => !isSilent(part))
    .map((part) => encodeWav(part, STT_SAMPLE_RATE))
}
