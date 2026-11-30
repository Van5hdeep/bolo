import { useRef, useState } from 'react'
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
import type { EngineEvent, EngineState, Lang, StepResult } from './domain/types'
import { extractContext, initialState, step } from './engine/conversation'
import { extract } from './engine/extractor'
import { listVisits, saveVisit } from './store/visits'
import type { SavedVisit } from './store/visits'

function start(lang: Lang): StepResult {
  return step(initialState(lang), { type: 'NEW_VISIT' })
}

export default function App() {
  const first = useRef<StepResult | null>(null)
  if (!first.current) first.current = start('hi')

  const [engine, setEngine] = useState<EngineState>(first.current.state)
  const [messages, setMessages] = useState<Message[]>([{ id: 1, who: 'app', text: first.current.say }])
  const [screen, setScreen] = useState<'visit' | 'saved'>('visit')
  const [saved, setSaved] = useState<SavedVisit[]>(() => listVisits())
  const [busy, setBusy] = useState(false)
  const nextId = useRef(2)

  const push = (who: Message['who'], text: string) => {
    if (!text) return
    setMessages((m) => [...m, { id: nextId.current++, who, text }])
  }

  const apply = (event: EngineEvent) => {
    const r = step(engine, event)
    setEngine(r.state)
    return r
  }

  const submit = async (text: string) => {
    if (busy) return
    setBusy(true)
    push('her', text)
    try {
      const extracted = await extract(text, extractContext(engine))
      const r = apply({ type: 'UTTERANCE', text, channel: 'typed', extracted })
      push('app', r.say)
      if (r.ui.savedVisit) {
        saveVisit(r.ui.savedVisit)
        setSaved(listVisits())
      }
    } finally {
      setBusy(false)
    }
  }

  const newVisit = () => {
    const r = start(engine.lang)
    setEngine(r.state)
    setMessages([{ id: nextId.current++, who: 'app', text: r.say }])
    setScreen('visit')
  }

  const changeLang = (lang: Lang) => {
    if (lang === engine.lang) return
    apply({ type: 'SET_LANG', lang })
  }

  const changeWoman = () => {
    const r = apply({ type: 'CHANGE_WOMAN' })
    push('app', r.say)
  }

  const { lang } = engine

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
            {engine.phase === 'SAVED' && (
              <button className="primary-btn" onClick={newVisit}>
                {t(lang, 'ui.newVisit')}
              </button>
            )}
            <MicButton lang={lang} />
            <TypeBox lang={lang} disabled={busy} onSubmit={submit} />
          </footer>
        </>
      )}
    </div>
  )
}
