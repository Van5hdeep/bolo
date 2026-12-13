/**
 * Who is logged in. The PIN is checked on the device against a stored hash, so logging in works
 * with no network. The ASHA app and the ANM view keep separate sessions, so both can be open in
 * one browser for the demo.
 */
import { userById } from '../data/demoUsers'
import type { DemoUser, Role } from '../data/demoUsers'

const key = (role: Role) => `bolo.session.${role}`
/** a session older than this asks for the PIN again */
const MAX_AGE_MS = 12 * 60 * 60 * 1000

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export type LoginResult = { ok: true; user: DemoUser } | { ok: false; reason: 'unknown' | 'wrong-pin' | 'wrong-role' }

export async function login(id: string, pin: string, role: Role): Promise<LoginResult> {
  const user = userById(id.trim())
  if (!user) return { ok: false, reason: 'unknown' }
  if (user.role !== role) return { ok: false, reason: 'wrong-role' }
  if ((await sha256(`${user.id}:${pin}`)) !== user.pinHash) return { ok: false, reason: 'wrong-pin' }
  try {
    localStorage.setItem(key(role), JSON.stringify({ id: user.id, at: Date.now() }))
  } catch {
    // storage unavailable: the session lasts until the page closes
  }
  return { ok: true, user }
}

export function currentUser(role: Role): DemoUser | null {
  try {
    const raw = localStorage.getItem(key(role))
    if (!raw) return null
    const s = JSON.parse(raw) as { id?: string; at?: number }
    if (!s.id || !s.at || Date.now() - s.at > MAX_AGE_MS) return null
    const user = userById(s.id)
    return user?.role === role ? user : null
  } catch {
    return null
  }
}

export function logout(role: Role): void {
  try {
    localStorage.removeItem(key(role))
  } catch {
    // nothing stored
  }
}
