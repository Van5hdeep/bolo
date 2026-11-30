import { useEffect, useRef, useState } from 'react'
import { ChatPanel } from './components/ChatPanel'
import type { Message, Status } from './components/ChatPanel'
import { RecordPanel } from './components/RecordPanel'
import { SavedVisits } from './components/SavedVisits'
import { TopBar } from './components/TopBar'
import { t } from './data/prompts'
import type { PromptKey } from './data/prompts'
import type { Channel, EngineState, Lang, StepResult } from './domain/types'
import { extractContext, initialState, step } from './engine/conversation'
import { extract } from './engine/extractor'
import { changedFields, quickReplies } from './engine/quickReplies'
import { listVisits, saveVisit } from './store/visits'
import type { SavedVisit } from './store/visits'
import { fetchHealth } from './voice/api'
import type { Health } from './voice/api'
import { canRecord, createServerRecognizer } from './voice/serverStt'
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

const clock = (lang: Lang) =>
  new Date().toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })

export default function App() {
  const first = useRef<StepResult | null>(null)
  if (!first.current) first.current = start('hi')

  const [engine, setEngine] = useState<EngineState>(first.current.state)
  const [messages, setMessages] = useState<Message[]>([
    { id: 1, who: 'app', text: first.current.say, at: clock('hi') },
  ])
  const [stamps, setStamps] = useState<Record<string, number>>({})
  const [screen, setScreen] = useState<'visit' | 'saved'>('visit')
  const [tab, setTab] = useState<'chat' | 'record'>('chat')
  const [saved, setSaved] = useState<SavedVisit[]>(() => listVisits())

  const [processing, setProcessing] = useState(false)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(true)
  // Which server speech services are configured (Gnani). Without them the app uses the browser's own.
  const [health, setHealth] = useState<Health>({ stt: false, tts: false })
  const healthRef = useRef(health)
  const micSupported = (health.stt && canRecord()) || sttSupported()

  // Handlers fired by the browser (speech results) must see the latest state, so keep refs.
  const engineRef = useRef(engine)
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn
  const busyRef = useRef(false)
  const recRef = useRef<Recognizer | null>(null)
  const speakerRef = useRef<Speaker | null>(null)
  if (!speakerRef.current) {
    speakerRef.current = createSpeaker(setSpeaking, {
      enabled: () => healthRef.current.tts,
      disable: (why) => {
        console.warn(`Server voice turned off (${why}); using the browser voice.`)
        healthRef.current = { ...healthRef.current, tts: false }
        setHealth(healthRef.current)
      },
    })
  }
  const speaker = speakerRef.current

  useEffect(() => {
    void fetchHealth().then((h) => {
      healthRef.current = h
      setHealth(h)
    })
  }, [])
  const nextId = useRef(2)
  const stampCounter = useRef(0)

  const push = (who: Message['who'], text: string, lang: Lang) => {
    if (!text) return
    setMessages((m) => [...m, { id: nextId.current++, who, text, at: clock(lang) }])
  }

  /** Make a step result the current state, and flag which record fields it just filled. */
  const commit = (r: StepResult) => {
    const changed = changedFields(engineRef.current.visit, r.state.visit)
    if (changed.length) {
      stampCounter.current += 1
      const n = stampCounter.current
      setStamps((s) => ({ ...s, ...Object.fromEntries(changed.map((k) => [k, n])) }))
    }
    engineRef.current = r.state
    setEngine(r.state)
  }

  /** Show a reply as text and, when sound is on, say it aloud. */
  const reply = (text: string, lang: Lang) => {
    push('app', text, lang)
    if (soundRef.current) speaker.speak(text, lang)
  }

  // Tell her once if this device has no voice for the chosen language.
  useEffect(() => {
    const check = () => {
      if (health.tts) return setVoiceNotice(null)
      if (!ttsSupported()) return setVoiceNotice(t(engine.lang, 'ui.noVoice'))
      if (window.speechSynthesis.getVoices().length === 0) return // voices still loading
      setVoiceNotice(
        speaker.hasVoice(engine.lang) ? null : t(engine.lang, engine.lang === 'hi' ? 'ui.noVoice' : 'ui.noVoiceEn'),
      )
    }
    check()
    if (!ttsSupported()) return
    window.speechSynthesis.addEventListener('voiceschanged', check)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check)
  }, [engine.lang, speaker, health.tts])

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
      if (heard) push('her', heard, cur.lang)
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
    const handlers = {
      onInterim: setInterim,
      onResult: (r: Parameters<Parameters<typeof createRecognizer>[1]['onResult']>[0]) => {
        const best = pickBestAlternative(r.alternatives, extractContext(engineRef.current))
        const text = best?.text ?? r.text
        const confidence = best?.confidence ?? r.confidence
        void submit(text, { channel: 'speech', speechConfidence: confidence > 0 ? confidence : undefined })
      },
      onError: (kind: SpeechErrorKind) => {
        setProcessing(false)
        setNotice(t(engineRef.current.lang, ERROR_NOTICE[kind]))
      },
      onEnd: () => {
        recRef.current = null
        setListening(false)
        setInterim('')
      },
      // the clip is being transcribed on the server: show "Thinking" and keep the mic off
      onTranscribing: () => setProcessing(true),
    }
    // Prefer the server (Gnani) when it is configured: it does not depend on Chrome's own speech service.
    const lang = engineRef.current.lang
    const rec = (healthRef.current.stt ? createServerRecognizer(lang, handlers) : null) ?? createRecognizer(lang, handlers)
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
    engineRef.current = r.state
    setEngine(r.state)
    setStamps({})
    setMessages([{ id: nextId.current++, who: 'app', text: r.say, at: clock(r.state.lang) }])
    if (soundRef.current) speaker.speak(r.say, r.state.lang)
    setScreen('visit')
    setTab('chat')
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
    setTab('chat')
  }

  const toggleSound = () => {
    if (soundOn) speaker.cancel()
    setSoundOn(!soundOn)
  }

  const { lang } = engine
  const status: Status = listening ? 'listening' : speaking ? 'speaking' : processing ? 'thinking' : 'ready'
  const notices = [
    ...(micSupported ? [] : [t(lang, 'ui.unsupportedNote')]),
    ...(notice ? [notice] : []),
    ...(soundOn && voiceNotice ? [voiceNotice] : []),
  ]
  const quick = engine.phase === 'SAVED' ? [] : quickReplies(engine)
  const missing = 6 - [
    engine.visit.beneficiaryId !== null,
    engine.visit.gestationMonth != null,
    engine.visit.bpSystolic != null,
    engine.visit.hbTested === false || (engine.visit.hbTested === true && engine.visit.hb != null),
    engine.visit.ttDoses != null,
    engine.visit.ifaStatus != null,
  ].filter(Boolean).length

  return (
    <div className="app" lang={lang === 'hi' ? 'hi' : 'en'}>
      <TopBar
        lang={lang}
        onLang={changeLang}
        screen={screen}
        onScreen={setScreen}
        onNewVisit={newVisit}
        savedCount={saved.length}
      />

      {screen === 'saved' ? (
        <SavedVisits visits={saved} lang={lang} onBack={() => setScreen('visit')} />
      ) : (
        <>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>
              {t(lang, 'ui.tabChat')}
            </button>
            <button role="tab" aria-selected={tab === 'record'} className={tab === 'record' ? 'on' : ''} onClick={() => setTab('record')}>
              {t(lang, 'ui.tabRecord')}
              {missing > 0 && <span className="count">{missing}</span>}
            </button>
            <button role="tab" aria-selected={false} onClick={() => setScreen('saved')}>
              {t(lang, 'ui.navSaved')}
              <span className="count">{saved.length}</span>
            </button>
          </div>
          <div className="workspace" data-tab={tab}>
            <ChatPanel
              lang={lang}
              messages={messages}
              quick={quick}
              status={status}
              interim={interim}
              notices={notices}
              micSupported={micSupported}
              listening={listening}
              blocked={speaking || processing}
              soundOn={soundOn}
              busy={processing}
              onSound={toggleSound}
              onSend={(text) => void submit(text)}
              onStart={startListening}
              onStop={stopListening}
              onTapMode={tapMode}
            />
            <RecordPanel
              visit={engine.visit}
              lang={lang}
              phase={engine.phase}
              asking={engine.asking}
              recheck={engine.recheck}
              stamps={stamps}
              onChangeWoman={changeWoman}
              onNewVisit={newVisit}
            />
          </div>
        </>
      )}
    </div>
  )
}
