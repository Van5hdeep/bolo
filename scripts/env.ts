/** Reads KEY=value lines from .env (the real environment wins). Used by the scripts, which run with plain Node. */
import { readFileSync } from 'node:fs'

export function loadEnv(path = '.env'): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  let text = ''
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    return { ...out, ...process.env }
  }
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return { ...out, ...process.env }
}
