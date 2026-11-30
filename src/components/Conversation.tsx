import { useEffect, useRef } from 'react'
import { t } from '../data/prompts'
import type { Lang } from '../domain/types'

export interface Message {
  id: number
  who: 'app' | 'her'
  text: string
}

export function Conversation({ messages, lang }: { messages: Message[]; lang: Lang }) {
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  return (
    <section className="conversation" aria-live="polite" aria-label="Conversation">
      {messages.map((m) => (
        <div key={m.id} className={`bubble from-${m.who === 'app' ? 'app' : 'her'}`}>
          <span className="who">{m.who === 'app' ? t(lang, 'ui.app') : t(lang, 'ui.you')}</span>
          {m.text}
        </div>
      ))}
      <div ref={endRef} />
    </section>
  )
}
