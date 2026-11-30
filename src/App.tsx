import { useEffect, useRef, useState } from 'react'
import { BeneficiaryChip } from './components/BeneficiaryChip'
import { Conversation } from './components/Conversation'
import type { Message } from './components/Conversation'
import { DangerBanner } from './components/DangerBanner'
import { Header } from './components/Header'
import { MicButton } from './components/MicButton'
import { SavedVisits } from './components/SavedVisits'
import { TypeBox } from './components/TypeBox'
import { VisitForm } from './components/VisitForm'
import { t } from './data/prompts'
import type { PromptKey } from './data/prompts'
import type { Channel, EngineState, Lang, StepResult } from './domain/types'
import { extractContext, initialState, step } from './engine/conversation'
import { extract } from './engine/extractor'
import { listVisits, saveVisit } from './store/visits'
import type { SavedVisit } from './store/visits'
import { createRecognizer, pickBestAlternative, sttSupported } from './voice/stt'
import type { Recognizer, SpeechErrorKind } from './voice/stt'
import { createSpeaker, ttsSupported } from './voice/tts'
import type { Speaker } from './voice/tts'

function start(lang: Lang): StepResult {
  return step(initialState(lang), { type: 'NEW_VISIT' })
}

const ERROR_NOTICE: Record<SpeechErrorKind, PromptKey> = {
  permission: 'ui.permission',
  'no-mic': 'ui.noMic',
  network: 'ui.network',
  other: 'ui.speechError',
}

interface SubmitOptions {
  channel: Channel
  speechConfidence?: number
}

export default function App() {
  const first = useRef<StepResult | null>(null)
  if (!first.current) first.current = start('hi')

  const [engine, setEngine] = useState<EngineState>(first.current.state)
  const [messages, setMessages] = useState<Message[]>([{ id: 1, who: 'app', text: first.current.say }])
  const [screen, setScreen] = useState<'visit' | 'saved'>('visit')
  const [saved, setSaved] = useState<SavedVisit[]>(() => listVisits())

  const [processing, setProcessing] = useState(false)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(true)
  const micSupported = useRef(sttSupported()).current
  const [showType, setShowType] = useState(!micSupported)

  // Handlers fired by the browser (speech results) must see the latest state, so keep refs.
  const engineRef = useRef(engine)
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn
  const busyRef = useRef(false)
  const recRef = useRef<Recognizer | null>(null)
  const speakerRef = useRef<Speaker | null>(null)
  if (!speakerRef.current) speakerRef.current = createSpeaker(setSpeaking)
  const speaker = speakerRef.current
  const nextId = useRef(2)

  const push = (who: Message['who'], text: string) => {
    if (!text) return
    setMessages((m) => [...m, { id: nextId.current++, who, text }])
  }

  const commit = (r: StepResult) => {
    engineRef.current = r.state
    setEngine(r.state)
  }

  /** Show a reply as text and, when sound is on, say it aloud. */
  const reply = (text: string, lang: Lang) => {
    push('app', text)
    if (soundRef.current) speaker.speak(text, lang)
  }

  // Tell her once if this phone has no voice for the chosen language.
  useEffect(() => {
    const check = () => {
      if (!ttsSupported()) return setVoiceNotice(t(engine.lang, 'ui.noVoice'))
      if (window.speechSynthesis.getVoices().length === 0) return // voices still loading
      setVoiceNotice(speaker.hasVoice(engine.lang) ? null : t(engine.lang, engine.lang === 'hi' ? 'ui.noVoice' : 'ui.noVoiceEn'))
    }
    check()
    if (!ttsSupported()) return
    window.speechSynthesis.addEventListener('voiceschanged', check)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check)
  }, [engine.lang, speaker])

  useEffect(
    () => () => {
      recRef.current?.abort()
      speaker.cancel()
    },
    [speaker],
  )

  const submit = async (text: string, opts: SubmitOptions = { channel: 'typed' }) => {
    if (busyRef.current) return
    busyRef.current = true
    setProcessing(true)
    try {
      const cur = engineRef.current
      const heard = text.trim()
      if (heard) push('her', heard)
      const extracted = heard ? await extract(heard, extractContext(cur)) : undefined
      const r = step(cur, {
        type: 'UTTERANCE',
        text,
        channel: opts.channel,
        speechConfidence: opts.speechConfidence,
        extracted,
      })
      commit(r)
      reply(r.say, r.state.lang)
      if (r.ui.savedVisit) {
        saveVisit(r.ui.savedVisit)
        setSaved(listVisits())
      }
    } finally {
      busyRef.current = false
      setProcessing(false)
    }
  }

  // ---- voice in
  const startListening = () => {
    if (!micSupported || recRef.current || busyRef.current) return
    speaker.cancel()
    setNotice(null)
    setInterim('')
    const rec = createRecognizer(engineRef.current.lang, {
      onInterim: setInterim,
      onResult: (r) => {
        const best = pickBestAlternative(r.alternatives, extractContext(engineRef.current))
        const text = best?.text ?? r.text
        const confidence = best?.confidence ?? r.confidence
        void submit(text, { channel: 'speech', speechConfidence: confidence > 0 ? confidence : undefined })
      },
      onError: (kind) => setNotice(t(engineRef.current.lang, ERROR_NOTICE[kind])),
      onEnd: () => {
        recRef.current = null
        setListening(false)
        setInterim('')
      },
    })
    if (!rec) return
    recRef.current = rec
    setListening(true)
    rec.start()
  }
  const stopListening = () => recRef.current?.stop()
  const tapMode = () => recRef.current?.setKeepAlive(false)

  // ---- actions
  const newVisit = () => {
    recRef.current?.abort()
    speaker.cancel()
    const r = start(engineRef.current.lang)
    commit(r)
    setMessages([{ id: nextId.current++, who: 'app', text: r.say }])
    if (soundRef.current) speaker.speak(r.say, r.state.lang)
    setScreen('visit')
  }

  const changeLang = (lang: Lang) => {
    if (lang === engineRef.current.lang) return
    recRef.current?.abort()
    speaker.cancel()
    commit(step(engineRef.current, { type: 'SET_LANG', lang }))
    setNotice(null)
  }

  const changeWoman = () => {
    recRef.current?.abort()
    speaker.cancel()
    const r = step(engineRef.current, { type: 'CHANGE_WOMAN' })
    commit(r)
    reply(r.say, r.state.lang)
  }

  const toggleSound = () => {
    if (soundOn) speaker.cancel()
    setSoundOn(!soundOn)
  }

  const { lang } = engine
  const blocked = speaking || processing

  return (
    <div className="app" lang={lang === 'hi' ? 'hi' : 'en'}>
      <Header
        lang={lang}
        onLang={changeLang}
        onSaved={() => setScreen('saved')}
        onNewVisit={newVisit}
        savedCount={saved.length}
      />

      {screen === 'saved' ? (
        <SavedVisits visits={saved} lang={lang} onBack={() => setScreen('visit')} />
      ) : (
        <>
          <main className="main">
            <BeneficiaryChip visit={engine.visit} lang={lang} onChange={changeWoman} />
            <VisitForm visit={engine.visit} lang={lang} />
            <DangerBanner referral={engine.visit.referral} lang={lang} />
            <Conversation messages={messages} lang={lang} />
          </main>
          <footer className="footer">
            {!micSupported && <div className="notice">{t(lang, 'ui.unsupportedNote')}</div>}
            {notice && (
              <div className="notice" role="alert">
                {notice}
              </div>
            )}
            {soundOn && voiceNotice && <div className="notice">{voiceNotice}</div>}
            {listening && (
              <div className="live" aria-live="polite">
                <span className="live-label">{t(lang, 'ui.hearing')}</span> {interim || '…'}
              </div>
            )}
            {engine.phase === 'SAVED' && (
              <button className="primary-btn" onClick={newVisit}>
                {t(lang, 'ui.newVisit')}
              </button>
            )}
            <div className="mic-row">
              <button
                className={`side-btn${soundOn ? '' : ' off'}`}
                onClick={toggleSound}
                aria-pressed={soundOn}
                aria-label={t(lang, soundOn ? 'ui.soundOn' : 'ui.soundOff')}
                title={t(lang, soundOn ? 'ui.soundOn' : 'ui.soundOff')}
              >
                {soundOn ? '🔊' : '🔇'}
              </button>
              <MicButton
                lang={lang}
                unsupported={!micSupported}
                listening={listening}
                blocked={blocked}
                onStart={startListening}
                onStop={stopListening}
                onTapMode={tapMode}
              />
              <button
                className={`side-btn${showType ? ' on' : ''}`}
                onClick={() => setShowType(!showType)}
                aria-pressed={showType}
                aria-label={t(lang, 'ui.keyboard')}
                title={t(lang, 'ui.keyboard')}
              >
                ⌨
              </button>
            </div>
            {showType && <TypeBox lang={lang} disabled={processing} onSubmit={(text) => void submit(text)} />}
          </footer>
        </>
      )}
    </div>
  )
}
