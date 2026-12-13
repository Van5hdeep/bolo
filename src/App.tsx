import { useEffect, useMemo, useRef, useState } from 'react'
import { ChatPanel } from './components/ChatPanel'
import type { Message, Status } from './components/ChatPanel'
import { Dashboard } from './components/Dashboard'
import { Logbook } from './components/Logbook'
import { RecordPanel } from './components/RecordPanel'
import { SavedVisits } from './components/SavedVisits'
import { TopBar } from './components/TopBar'
import type { Screen } from './components/TopBar'
import { t } from './data/prompts'
import type { PromptKey } from './data/prompts'
import { buildRegister } from './domain/register'
import { computeStats } from './domain/stats'
import type { Channel, EngineState, Lang, StepResult, Woman } from './domain/types'
import { extractContext, initialState, step } from './engine/conversation'
import { extract } from './engine/extractor'
import { hasServerVoice } from './engine/language'
import { changedFields, quickReplies } from './engine/quickReplies'
import { rememberLanguage, savedLanguage } from './store/language'
import { deleteVisit, listVisits, onVisitsChange, saveVisit, submitVisits } from './store/visits'
import { refreshPending, syncNow } from './store/sync'
import { listNotes, mergeRegister, onSharedChange, sharedWomen, visitChecks } from './store/shared'
import { summariseChecks } from './domain/verify'
import { SyncBadge } from './components/SyncBadge'
import { Bell, Inbox } from './components/Inbox'
import { facilityLabel, outcomeLabel, SosCard, SosCloseConfirm, SosOffer, stepLabel } from './components/SosCard'
import { tx } from './data/uiExtra'
import { emergencyLevel, SOS_STEPS } from './domain/emergency'
import type { EmergencyLevel, Outcome } from './domain/emergency'
import { sosStepFromSpeech } from './domain/sosVoice'
import type { SosSpeech } from './domain/sosVoice'
import { getSos, listSos, onSosChange, openSos, raiseSos, updateSos } from './store/sos'
import type { DemoUser } from './data/demoUsers'
import type { SavedVisit } from './store/visits'
import { fetchHealth } from './voice/api'
import type { Health } from './voice/api'
import { canRecord, createServerRecognizer } from './voice/serverStt'
import { createRecognizer, pickBestAlternative, sttSupported } from './voice/stt'
import type { Recognizer, SpeechErrorKind, SpeechResult } from './voice/stt'
import { createSpeaker, ttsSupported } from './voice/tts'
import type { Speaker } from './voice/tts'

const ERROR_NOTICE: Record<SpeechErrorKind, PromptKey> = {
  permission: 'ui.permission',
  'no-mic': 'ui.noMic',
  network: 'ui.network',
  server: 'ui.serverDown',
  service: 'ui.serviceError',
  busy: 'ui.busy',
  other: 'ui.speechError',
}

interface SubmitOptions {
  channel: Channel
  speechConfidence?: number
  detectedLang?: Lang | null
}

/** The question the visit was waiting on, to ask again when an emergency is closed. */
const RESUME_ASK: Partial<Record<NonNullable<EngineState['asking']>, PromptKey>> = {
  gestationMonth: 'ask.gestationMonth',
  bp: 'ask.bp',
  hb: 'ask.hb',
  hbValue: 'ask.hbValue',
  ttDoses: 'ask.tt',
  ifaStatus: 'ask.ifa',
}

/** Words that start emergency help at any moment (English, Hinglish, Hindi, Marathi). */
const SOS_WORDS = /\b(sos|emergency|emergancy|madad|bachao)\b|आपातकाल|मदद|बचाओ|इमरजेंसी|आणीबाणी/i

const clock = (lang: Lang) =>
  new Date().toLocaleTimeString(`${lang}-IN`, { hour: '2-digit', minute: '2-digit', hour12: false })

export default function App({ user, onLogout }: { user?: DemoUser; onLogout?: () => void } = {}) {
  const [saved, setSaved] = useState<SavedVisit[]>(() => listVisits())
  // visits change when they are saved, deleted or confirmed by the register
  useEffect(() => onVisitsChange(() => setSaved(listVisits())), [])
  // The register is built only from visits this worker has saved. It starts empty.
  // ...plus the sub-centre's women from the ANM register, each marked as hers or another ASHA's
  const [shared, setShared] = useState(sharedWomen)
  useEffect(() => onSharedChange(() => setShared(sharedWomen())), [])
  const register = useMemo<Woman[]>(() => (user ? mergeRegister(buildRegister(saved), shared, user.id) : buildRegister(saved)), [saved, shared, user])
  const [notes, setNotes] = useState(listNotes)
  useEffect(() => onSharedChange(() => setNotes(listNotes())), [])
  // the ANM's check of each of her visits, as the register holds them
  const [checkList, setCheckList] = useState(visitChecks)
  useEffect(() => onSharedChange(() => setCheckList(visitChecks())), [])
  const checkById = useMemo(() => Object.fromEntries(checkList.map((c) => [c.id, c])), [checkList])
  const checkSummary = useMemo(() => {
    const d = new Date()
    return summariseChecks(checkList, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }, [checkList])
  const registerRef = useRef(register)
  registerRef.current = register
  const stats = useMemo(() => computeStats(saved), [saved])

  const first = useRef<StepResult | null>(null)
  if (!first.current) {
    const start = savedLanguage()
    first.current = step(initialState(start.lang, start.auto), { type: 'NEW_VISIT' }, [])
  }

  const [engine, setEngine] = useState<EngineState>(first.current.state)
  const [messages, setMessages] = useState<Message[]>([{ id: 1, who: 'app', text: first.current.say, at: clock(first.current.state.lang) }])
  const [stamps, setStamps] = useState<Record<string, number>>({})
  // The language of the form and screens, chosen in the top bar. It never changes by itself:
  // only the conversation follows the language she speaks (engine.lang).
  const [uiLang, setUiLang] = useState<Lang>(() => savedLanguage().lang)
  const uiRef = useRef(uiLang)
  uiRef.current = uiLang
  const [screen, setScreen] = useState<Screen>('visit')
  const [tab, setTab] = useState<'chat' | 'record'>('chat')

  const [processing, setProcessing] = useState(false)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [interim, setInterim] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(true)

  // Which server services are configured. Without them the app uses the browser's own speech.
  const [health, setHealth] = useState<Health>({ stt: false, tts: false, llm: false })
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
  const nextId = useRef(2)
  const stampCounter = useRef(0)

  const refreshHealth = () =>
    fetchHealth().then((h) => {
      healthRef.current = h
      setHealth(h)
    })

  useEffect(() => {
    void refreshHealth()
    // a server that was restarted while the tab was in the background is picked up on return
    const onVisible = () => document.visibilityState === 'visible' && void refreshHealth()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const push = (who: Message['who'], text: string, lang: Lang) => {
    if (!text) return
    setMessages((m) => [...m, { id: nextId.current++, who, text, at: clock(lang) }])
  }

  // ---- emergencies
  const [sosList, setSosList] = useState(listSos)
  useEffect(() => onSosChange(() => setSosList(listSos())), [])
  const openEmergencies = sosList.filter((s) => !s.closedAt)
  const pushCard = (card: Omit<Message, 'id' | 'who' | 'text' | 'at'>) =>
    setMessages((m) => [...m, { id: nextId.current++, who: 'app', text: '', at: clock(engineRef.current.lang), ...card }])

  /** After a step: a danger sign that was not there before brings the emergency offer. */
  const offerIfDanger = (before: EngineState, after: EngineState) => {
    const fresh = after.warned.filter((c) => !before.warned.includes(c))
    if (!fresh.length) return
    const level = emergencyLevel(after.visit.referral.reasons)
    if (!level) return
    // one open emergency for this woman is enough
    if (openEmergencies.some((s) => s.beneficiaryId && s.beneficiaryId === after.visit.beneficiaryId)) return
    pushCard({ kind: 'sos-offer', level, signs: after.visit.referral.reasons })
  }

  /** Start emergency help for the woman in the current visit (or one not named yet). */
  const startSos = (level: EmergencyLevel, signs: string[]) => {
    const v = engineRef.current.visit
    const ev = raiseSos({
      beneficiaryId: v.beneficiaryId,
      visitId: null,
      womanName: v.spokenName ?? '',
      ward: v.spokenWard,
      gestationMonth: v.gestationMonth,
      bp: v.bpSystolic != null && v.bpDiastolic != null ? `${v.bpSystolic}/${v.bpDiastolic}` : null,
      hb: v.hbTested ? v.hb : null,
      signs: signs.length ? signs : v.referral.reasons,
      level,
    })
    setMessages((m) => m.map((x) => (x.kind === 'sos-offer' ? { ...x, used: true } : x)))
    reply(tx(engineRef.current.lang, 'sos.chat.started'), engineRef.current.lang)
    pushCard({ kind: 'sos', sosId: ev.id })
    refreshPending()
    void syncNow()
  }

  /**
   * A status line said or typed while an emergency is open ("ambulance aa gayi", "PHC pahunch gaye",
   * "bharti ho gayi"): marked on that emergency's card, never sent to the visit. Returns true if it was one.
   */
  const applySosSpeech = (heard: string, lang: Lang): boolean => {
    const said: SosSpeech | null = sosStepFromSpeech(heard)
    if (!said) return false
    // the open emergency for the woman in this visit, else the only open one
    const open = openSos()
    const bid = engineRef.current.visit.beneficiaryId
    const forHer = bid ? open.filter((s) => s.beneficiaryId === bid) : []
    const ev = forHer.length === 1 ? forHer[0] : open.length === 1 ? open[0] : null
    if (!ev) return false
    if (said.outcome || said.over) {
      // never closed on a stray word: ask first (one tap), then the visit carries on
      const q = said.outcome ? tx(lang, 'sos.closeAsk', { name: ev.womanName || tx(lang, 'sos.unknownWoman'), outcome: outcomeLabel(lang, said.outcome) }) : tx(lang, 'sos.closeAskOutcome', { name: ev.womanName || tx(lang, 'sos.unknownWoman') })
      pushCard({ kind: 'sos-close', closeSosId: ev.id, outcome: said.outcome ?? null })
      if (soundRef.current) speaker.speak(q, lang)
      return true
    } else if (said.step) {
      updateSos(ev.id, said.step === 'reached' && said.facility ? { step: 'reached', facility: said.facility } : { step: said.step })
      const label = said.step === 'reached' && said.facility ? `${stepLabel(lang, 'reached')} (${facilityLabel(lang, said.facility)})` : stepLabel(lang, said.step)
      reply(tx(lang, 'sos.chat.step', { step: label }), lang)
    }
    refreshPending()
    void syncNow()
    return true
  }

  /** The emergency is closed: the visit carries on from where it was. */
  const resumeVisit = () => {
    const e = engineRef.current
    const key = e.asking ? RESUME_ASK[e.asking] : undefined
    // the pending question alone; for anything else (the read-back, "which woman") what was last said
    const said = key ? t(e.lang, key) : e.lastSay
    reply(said ? `${tx(e.lang, 'sos.resume')} ${said}` : tx(e.lang, 'sos.resume'), e.lang)
  }

  const confirmClose = (m: Message, o: Outcome) => {
    if (!m.closeSosId) return
    const lang = engineRef.current.lang
    updateSos(m.closeSosId, { outcome: o, closedAt: new Date().toISOString() })
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, used: true } : x)))
    reply(tx(lang, 'sos.closed', { outcome: outcomeLabel(lang, o) }), lang)
    refreshPending()
    void syncNow()
    resumeVisit()
  }

  const keepOpen = (m: Message) => {
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, used: true } : x)))
    reply(tx(engineRef.current.lang, 'sos.closeKept'), engineRef.current.lang)
  }

  const declineSos = (m: Message) => {
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, used: true } : x)))
    if (m.level === 'today') reply(tx(engineRef.current.lang, 'sos.phcTodayNoted'), engineRef.current.lang)
  }

  const renderCard = (m: Message) =>
    m.kind === 'sos-close' ? (
      <SosCloseConfirm
        lang={uiLang}
        name={getSos(m.closeSosId ?? '')?.womanName ?? ''}
        outcome={m.outcome}
        used={!!m.used}
        onClose={(o) => confirmClose(m, o)}
        onKeep={() => keepOpen(m)}
      />
    ) : m.kind === 'sos-offer' ? (
      <SosOffer
        lang={uiLang}
        level={m.level ?? 'now'}
        signs={m.signs ?? []}
        used={!!m.used}
        onStart={() => startSos('now', m.signs ?? [])}
        onDecline={() => declineSos(m)}
      />
    ) : m.kind === 'sos' && m.sosId ? (
      <SosCard
        id={m.sosId}
        lang={uiLang}
        village={user?.village ?? ''}
        ashaName={user?.name ?? ''}
        onSay={(text) => reply(text, engineRef.current.lang)}
        onRead={(text) => speaker.speak(text, uiRef.current)}
        onClosed={resumeVisit}
      />
    ) : null

  /** Go to an open emergency's card in the conversation (adding it there if this visit has none). */
  const showEmergency = (id: string) => {
    setScreen('visit')
    setTab('chat')
    setMessages((m) => (m.some((x) => x.sosId === id) ? m : [...m, { id: nextId.current++, who: 'app', text: '', at: clock(engineRef.current.lang), kind: 'sos', sosId: id }]))
    setTimeout(() => document.getElementById(`sos-${id}`)?.scrollIntoView({ block: 'center' }), 80)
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

  /** A visit the engine just saved goes into the saved list. */
  const keepSaved = (r: StepResult) => {
    if (!r.ui.savedVisit) return
    saveVisit(r.ui.savedVisit)
    setSaved(listVisits())
    refreshPending()
    void syncNow()
  }

  // Tell her if there is no voice for the language being spoken back.
  useEffect(() => {
    const check = () => {
      const lang = engine.lang
      if (speaker.hasVoice(lang)) return setVoiceNotice(null)
      // browser voices may still be loading
      if (ttsSupported() && window.speechSynthesis.getVoices().length === 0 && !hasServerVoice(lang)) return setVoiceNotice(null)
      setVoiceNotice(t(uiLang, hasServerVoice(lang) ? 'ui.noVoice' : 'ui.noVoiceLang'))
    }
    check()
    if (!ttsSupported()) return
    window.speechSynthesis.addEventListener('voiceschanged', check)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check)
  }, [engine.lang, uiLang, speaker, health.tts])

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
      // a status for an open emergency goes to its card, not to the visit (and needs no AI helper)
      if (heard && applySosSpeech(heard, cur.lang)) return
      const extracted = heard ? await extract(heard, extractContext(cur), { llm: healthRef.current.llm, formLang: uiRef.current }) : undefined
      // the AI helper was asked and could not answer: say so, so a half-filled form is not a mystery
      setNotice(extracted?.aiFailed && healthRef.current.llm ? t(uiRef.current, 'ui.aiBusy') : null)
      const r = step(
        cur,
        {
          type: 'UTTERANCE',
          text,
          channel: opts.channel,
          speechConfidence: opts.speechConfidence,
          detectedLang: opts.detectedLang ?? undefined,
          extracted,
        },
        registerRef.current,
      )
      commit(r)
      // "emergency", "SOS", "madad": what she said is still recorded, then emergency help starts at once
      if (SOS_WORDS.test(heard) && !openEmergencies.some((x) => x.beneficiaryId && x.beneficiaryId === r.state.visit.beneficiaryId)) {
        startSos('now', r.state.visit.referral.reasons)
        return
      }
      reply(r.say, r.state.lang)
      offerIfDanger(cur, r.state)
      keepSaved(r)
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
      onResult: (r: SpeechResult) => {
        const best = pickBestAlternative(r.alternatives, extractContext(engineRef.current))
        const text = best?.text ?? r.text
        const confidence = best?.confidence ?? r.confidence
        void submit(text, { channel: 'speech', speechConfidence: confidence > 0 ? confidence : undefined, detectedLang: r.language })
      },
      onError: (kind: SpeechErrorKind) => {
        setProcessing(false)
        setNotice(t(uiRef.current, ERROR_NOTICE[kind]))
        // the voice server may have stopped or come back: look again before the next press
        if (kind === 'server') void refreshHealth()
      },
      onEnd: () => {
        recRef.current = null
        setListening(false)
        setInterim('')
      },
      // the clip is being transcribed on the server: show "Thinking" and keep the mic off
      onTranscribing: () => setProcessing(true),
    }
    const { lang, langAuto } = engineRef.current
    // Prefer the server (Gnani) when it is configured: it does not depend on Chrome's own speech
    // service, and it can tell which language she spoke.
    const serverOk = healthRef.current.stt && (langAuto || hasServerVoice(lang))
    const names = registerRef.current.map((w) => w.name)
    const rec = (serverOk ? createServerRecognizer(langAuto ? 'auto' : lang, names, handlers) : null) ?? createRecognizer(lang, handlers)
    if (!rec) return
    recRef.current = rec
    setListening(true)
    rec.start()
  }
  const stopListening = () => recRef.current?.stop()
  const tooShort = () => setNotice(t(uiRef.current, 'ui.holdHint'))

  // ---- actions
  const newVisit = () => {
    recRef.current?.abort()
    speaker.cancel()
    const { lang, langAuto } = engineRef.current
    const r = step(initialState(lang, langAuto), { type: 'NEW_VISIT' }, registerRef.current)
    engineRef.current = r.state
    setEngine(r.state)
    setStamps({})
    setMessages([{ id: nextId.current++, who: 'app', text: r.say, at: clock(r.state.lang) }])
    if (soundRef.current) speaker.speak(r.say, r.state.lang)
    setScreen('visit')
    setTab('chat')
  }

  /** The language the conversation is held in. */
  const setReplyLanguage = (lang: Lang, auto: boolean) => {
    recRef.current?.abort()
    speaker.cancel()
    commit(step(engineRef.current, { type: 'SET_LANG', lang, auto }, registerRef.current))
    setNotice(null)
  }

  /** The top-bar language: the form and screens. Replies keep following her speech unless that is switched off. */
  const changeUiLang = (lang: Lang) => {
    setUiLang(lang)
    uiRef.current = lang
    const { langAuto } = engineRef.current
    rememberLanguage({ lang, auto: langAuto })
    if (!langAuto) setReplyLanguage(lang, false)
  }

  /** On: replies follow the language she speaks. Off: replies stay in the form language. */
  const changeAuto = (auto: boolean) => {
    rememberLanguage({ lang: uiRef.current, auto })
    setReplyLanguage(auto ? engineRef.current.lang : uiRef.current, auto)
  }

  /** Logbook: start a visit with this woman already chosen (the same path as saying her name). */
  const newVisitFor = async (w: Woman) => {
    newVisit()
    const cur = engineRef.current
    const said = w.ward != null ? `${w.name} ward ${w.ward}` : w.name
    push('her', said, cur.lang)
    // the basic reading is enough for a name, so this never waits for the AI helper
    const extracted = await extract(said, extractContext(cur), { llm: false, formLang: uiRef.current })
    const r = step(cur, { type: 'UTTERANCE', text: said, channel: 'typed', extracted }, registerRef.current)
    commit(r)
    reply(r.say, r.state.lang)
  }

  /** The RCH ID typed on the record: kept on this visit, and carried to her next one. */
  const setRch = (value: string | null) => {
    const cur = engineRef.current
    const visit = { ...cur.visit, rchId: value, source: { ...cur.visit.source } }
    if (value) visit.source.rchId = { source: 'typed', confidence: 1 }
    else delete visit.source.rchId
    engineRef.current = { ...cur, visit }
    setEngine(engineRef.current)
  }

  const changeWoman = () => {
    recRef.current?.abort()
    speaker.cancel()
    const r = step(engineRef.current, { type: 'CHANGE_WOMAN' }, registerRef.current)
    commit(r)
    reply(r.say, r.state.lang)
    setTab('chat')
  }

  /** The Save button: same rules as saying yes at the read-back. */
  const saveNow = () => {
    recRef.current?.abort()
    speaker.cancel()
    const r = step(engineRef.current, { type: 'SAVE' }, registerRef.current)
    commit(r)
    reply(r.say, r.state.lang)
    keepSaved(r)
  }

  const removeVisit = (id: string) => {
    deleteVisit(id)
    setSaved(listVisits())
    refreshPending()
    void syncNow()
  }

  const submitToAnm = (ids: string[]) => {
    submitVisits(ids)
    setSaved(listVisits())
    void syncNow()
  }

  const toggleSound = () => {
    if (soundOn) speaker.cancel()
    setSoundOn(!soundOn)
  }

  const { lang } = engine // the language of the conversation
  const status: Status = listening ? 'listening' : speaking ? 'speaking' : processing ? 'thinking' : 'ready'
  const understandsLang = lang === 'hi' || lang === 'en' || health.llm
  const notices = [
    ...(micSupported ? [] : [t(uiLang, 'ui.unsupportedNote')]),
    ...(notice ? [notice] : []),
    ...(understandsLang ? [] : [t(uiLang, 'ui.needsAi')]),
    ...(soundOn && voiceNotice ? [voiceNotice] : []),
  ]
  const quick = engine.phase === 'SAVED' ? [] : quickReplies(engine)
  const v = engine.visit
  const missing =
    6 -
    [
      v.beneficiaryId !== null,
      v.gestationMonth != null,
      v.bpSystolic != null,
      v.hbTested === false || (v.hbTested === true && v.hb != null),
      v.ttDoses != null,
      v.ifaStatus != null,
    ].filter(Boolean).length

  return (
    <div className="app" lang={uiLang}>
      <TopBar
        lang={uiLang}
        auto={engine.langAuto}
        onLang={changeUiLang}
        onAuto={changeAuto}
        screen={screen}
        onScreen={setScreen}
        onNewVisit={newVisit}
        savedCount={saved.length}
        userName={user?.name}
        onLogout={onLogout}
        sync={
          user ? (
            <>
              <Bell lang={uiLang} onOpen={() => setScreen('messages')} />
              <SyncBadge lang={uiLang} />
            </>
          ) : undefined
        }
      />

      {openEmergencies.map((s) => {
        const done = SOS_STEPS.filter((x) => s.steps[x])
        const last = done[done.length - 1]
        return (
          <button key={s.id} type="button" className="sos-banner" onClick={() => showEmergency(s.id)}>
            <span className="sos-flag">SOS</span>
            <span className="sos-banner-text">
              <b>{tx(uiLang, 'sos.banner', { name: s.womanName || tx(uiLang, 'sos.unknownWoman') })}</b>
              {last && <small>{stepLabel(uiLang, last)}</small>}
            </span>
            <span className="sos-banner-go">{tx(uiLang, 'sos.bannerOpen')} ›</span>
          </button>
        )
      })}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={screen === 'visit' && tab === 'chat'} className={screen === 'visit' && tab === 'chat' ? 'on' : ''} onClick={() => (setScreen('visit'), setTab('chat'))}>
          {t(uiLang, 'ui.tabChat')}
        </button>
        <button role="tab" aria-selected={screen === 'visit' && tab === 'record'} className={screen === 'visit' && tab === 'record' ? 'on' : ''} onClick={() => (setScreen('visit'), setTab('record'))}>
          {t(uiLang, 'ui.tabRecord')}
          {missing > 0 && <span className="count">{missing}</span>}
        </button>
        <button role="tab" aria-selected={screen === 'saved'} className={screen === 'saved' ? 'on' : ''} onClick={() => setScreen('saved')}>
          {t(uiLang, 'ui.navSaved')}
          <span className="count">{saved.length}</span>
        </button>
        <button role="tab" aria-selected={screen === 'logbook'} className={screen === 'logbook' ? 'on' : ''} onClick={() => setScreen('logbook')}>
          {tx(uiLang, 'log.tab')}
        </button>
        <button role="tab" aria-selected={screen === 'dashboard'} className={screen === 'dashboard' ? 'on' : ''} onClick={() => setScreen('dashboard')}>
          {t(uiLang, 'ui.navDashboard')}
        </button>
      </div>

      {screen === 'saved' && <SavedVisits visits={saved} checks={checkById} lang={uiLang} onBack={() => setScreen('visit')} onSubmit={submitToAnm} onDelete={removeVisit} />}
      {screen === 'logbook' && (
        <Logbook lang={uiLang} me={user?.id ?? null} register={register} visits={saved} sos={sosList} notes={notes} shared={shared} checks={checkById} onNewVisit={(w) => void newVisitFor(w)} />
      )}
      {screen === 'messages' && <Inbox lang={uiLang} onBack={() => setScreen('visit')} />}
      {/* While an emergency is open the dashboard is only the emergency; once it is handled the usual dashboard returns. */}
      {screen === 'dashboard' && openEmergencies.length > 0 && (
        <section className="sos-dash" aria-label={tx(uiLang, 'sos.dash.title')}>
          <h2>{tx(uiLang, 'sos.dash.title')}</h2>
          <p className="muted">{tx(uiLang, 'sos.dash.only')}</p>
          {openEmergencies.map((s) => (
            <SosCard
              key={s.id}
              id={s.id}
              lang={uiLang}
              village={user?.village ?? ''}
              ashaName={user?.name ?? ''}
              onSay={(text) => reply(text, engineRef.current.lang)}
              onRead={(text) => speaker.speak(text, uiRef.current)}
              onClosed={resumeVisit}
            />
          ))}
        </section>
      )}
      {screen === 'dashboard' && openEmergencies.length === 0 && <Dashboard stats={stats} lang={uiLang} onOpenSaved={() => setScreen('saved')} checks={checkSummary} onOpenInbox={() => setScreen('messages')} />}
      {screen === 'visit' && (
        <div className="workspace" data-tab={tab}>
          <ChatPanel
            renderCard={renderCard}
            lang={uiLang}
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
            onTooShort={tooShort}
            canSave={missing === 0 && engine.phase !== 'SAVED' && !engine.otherAsha && engine.asking !== 'mismatch'}
            onSave={saveNow}
          />
          <RecordPanel
            visit={engine.visit}
            lang={uiLang}
            phase={engine.phase}
            asking={engine.asking}
            recheck={engine.recheck}
            stamps={stamps}
            onChangeWoman={changeWoman}
            onNewVisit={newVisit}
            onSave={saveNow}
            onViewSaved={() => setScreen('saved')}
            onRch={setRch}
          />
        </div>
      )}
    </div>
  )
}
