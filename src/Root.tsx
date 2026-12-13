/**
 * Picks the screen from the address:
 *   /                 the ASHA app (login first)
 *   /?view=anm        the ANM register
 *   /?view=demo       laptop demo: the ASHA app in a phone frame beside the ANM register
 */
import { useState } from 'react'
import App from './App'
import { AnmView } from './components/AnmView'
import { DemoStage } from './components/DemoStage'
import { Login } from './components/Login'
import type { DemoUser } from './data/demoUsers'
import { askPersistence } from './store/db'
import { currentUser, logout } from './store/session'
import { setSosOwner } from './store/sos'
import { startSync, stopSync } from './store/sync'
import { setVisitOwner } from './store/visits'
import { setSharedOwner } from './store/shared'
import { savedLanguage } from './store/language'

function startAsha(user: DemoUser) {
  setVisitOwner(user.id)
  setSosOwner(user.id)
  setSharedOwner(user.id)
  startSync(user.id, user.anmId)
  void askPersistence()
}

function AshaRoot() {
  const [user, setUser] = useState<DemoUser | null>(() => {
    const u = currentUser('asha')
    if (u) startAsha(u)
    return u
  })
  const lang = savedLanguage().lang
  if (!user)
    return (
      <Login
        role="asha"
        lang={lang}
        onLogin={(u) => {
          startAsha(u)
          setUser(u)
        }}
      />
    )
  return (
    <App
      key={user.id}
      user={user}
      onLogout={() => {
        stopSync()
        logout('asha')
        setVisitOwner(null)
        setSosOwner(null)
        setSharedOwner(null)
        setUser(null)
      }}
    />
  )
}

function AnmRoot() {
  const [user, setUser] = useState<DemoUser | null>(() => currentUser('anm'))
  const lang = savedLanguage().lang
  if (!user) return <Login role="anm" lang={lang} onLogin={setUser} />
  return (
    <AnmView
      user={user}
      lang={lang}
      onLogout={() => {
        logout('anm')
        setUser(null)
      }}
    />
  )
}

export function Root() {
  const view = new URLSearchParams(window.location.search).get('view')
  if (view === 'demo') return <DemoStage />
  if (view === 'anm') return <AnmRoot />
  return <AshaRoot />
}
