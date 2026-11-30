/**
 * Speech in through the app's server: record the microphone here, send the clip to
 * /api/stt (Gnani Prisma), get the text back. Works in any browser that can record
 * audio, with no dependence on Chrome's own speech service (which is what fails with
 * "network" errors). Same interface as the Web Speech adapter in stt.ts.
 *
 * Hold to talk: the recording lasts exactly as long as she holds the button. Nothing here
 * ends it early, so a long answer or a pause in the middle is never cut off. A recording
 * longer than the speech service accepts is cut at pauses and sent piece by piece.
 */
import type { Lang } from '../domain/types'
import { ApiError, serverStt } from './api'
import type { Recognizer, RecognizerHandlers } from './stt'
import { recordingToWavs } from './wav'

/** Below this peak loudness (0 to 1) the clip was silence: do not bother the server. */
const SILENCE_PEAK = 0.006
/** A safety stop in case the button is somehow never released. */
const MAX_HOLD_MS = 10 * 60 * 1000

export const canRecord = (): boolean =>
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof MediaRecorder !== 'undefined' &&
  typeof AudioContext !== 'undefined'

export function createServerRecognizer(lang: Lang | 'auto', hints: string[], h: RecognizerHandlers): Recognizer | null {
  if (!canRecord()) return null

  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let meter: AudioContext | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  let chunks: BlobPart[] = []
  let stopRequested = false
  let aborted = false
  let finished = false
  let startedAt = 0
  let peak = 0

  const release = () => {
    if (timer) clearInterval(timer)
    timer = undefined
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    void meter?.close().catch(() => undefined)
    meter = null
  }

  const done = () => {
    if (finished) return
    finished = true
    release()
    h.onEnd()
  }

  const emptyResult = () => h.onResult({ text: '', confidence: 0, alternatives: [] })

  const transcribe = async (clip: Blob) => {
    try {
      const wavs = await recordingToWavs(clip)
      if (wavs.length === 0) return emptyResult()
      // one piece at a time, in order: the speech service takes a single request at once
      const texts: string[] = []
      let language: Lang | null = null
      for (const wav of wavs) {
        const part = await serverStt(wav, lang, hints)
        if (part.text) texts.push(part.text)
        language ??= part.language
      }
      const text = texts.join(' ').replace(/\s+/g, ' ').trim()
      h.onResult({ text, confidence: 0, alternatives: text ? [{ text, confidence: 0 }] : [], language })
    } catch (e) {
      // say what is actually wrong: our server is down, the speech service failed, or it is busy
      if (e instanceof ApiError) h.onError(e.status === 429 ? 'busy' : e.status === 404 || e.status === 503 ? 'server' : 'service')
      else if (e instanceof TypeError) h.onError('server')
      else h.onError('other')
    }
  }

  const onStopped = () => {
    const clip = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
    const silent = peak < SILENCE_PEAK || clip.size < 1500
    done() // listening is over; transcription continues below
    if (aborted) return
    if (silent) {
      emptyResult()
      return
    }
    h.onTranscribing?.()
    void transcribe(clip)
  }

  /** Only measures how loud it was, to tell silence from speech. Never ends the recording. */
  const measure = (analyser: AnalyserNode, samples: Uint8Array<ArrayBuffer>) => {
    analyser.getByteTimeDomainData(samples)
    let sum = 0
    for (const v of samples) sum += ((v - 128) / 128) ** 2
    peak = Math.max(peak, Math.sqrt(sum / samples.length))
    if (Date.now() - startedAt > MAX_HOLD_MS) api.stop()
  }

  const api: Recognizer = {
    start() {
      chunks = []
      peak = 0
      stopRequested = false
      aborted = false
      finished = false
      startedAt = Date.now()
      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
        .then((s) => {
          stream = s
          if (stopRequested || aborted) {
            // released before the microphone opened
            if (!aborted) emptyResult()
            done()
            return
          }
          const rec = new MediaRecorder(s)
          recorder = rec
          rec.ondataavailable = (e) => {
            if (e.data.size > 0) chunks.push(e.data)
          }
          rec.onstop = onStopped
          rec.onerror = () => {
            h.onError('other')
            aborted = true
            done()
          }
          rec.start(250)

          meter = new AudioContext()
          const analyser = meter.createAnalyser()
          analyser.fftSize = 1024
          meter.createMediaStreamSource(s).connect(analyser)
          const samples = new Uint8Array(analyser.fftSize)
          startedAt = Date.now()
          timer = setInterval(() => measure(analyser, samples), 100)
          h.onInterim('')
        })
        .catch((e: unknown) => {
          const name = e instanceof DOMException ? e.name : ''
          h.onError(name === 'NotAllowedError' || name === 'SecurityError' ? 'permission' : name === 'NotFoundError' ? 'no-mic' : 'other')
          aborted = true
          done()
        })
    },
    stop() {
      stopRequested = true
      if (recorder && recorder.state !== 'inactive') recorder.stop()
    },
    abort() {
      aborted = true
      stopRequested = true
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      else done()
    },
  }
  return api
}
