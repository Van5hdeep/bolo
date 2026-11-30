import { today } from '../domain/schema'
import type { Extracted, ExtractContext, Lang } from '../domain/types'
import { hasNonLatinLetters, latinName } from './formLanguage'
import { isLang, scriptLang } from './language'
import { isGenericName, parse } from './parser'

export interface ExtractOptions {
  /** the server has a Gemini key, so any language can be understood */
  llm?: boolean
  /** the language the visit record is written in: names and notes are put into it (English only for now) */
  formLang?: Lang
  /** override fetch (tests) */
  fetcher?: typeof fetch
}

const TIMEOUT_MS = 20000

async function postJson<T>(path: string, body: unknown, fetcher: typeof fetch): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetcher(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Gemini reads the message directly into the form fields. Returns null on any failure. */
async function askLlm(text: string, ctx: ExtractContext, fetcher: typeof fetch): Promise<Extracted | null> {
  const r = await postJson<{ fields?: Record<string, unknown> }>(
    '/api/extract',
    { text, expected: ctx.expected, lang: ctx.lang, today: today() },
    fetcher,
  )
  if (!r?.fields || typeof r.fields !== 'object') return null
  const ex: Extracted = { confidence: {}, from: 'llm' }
  // every key the schema allows keeps its name; the app validates the values when merging
  Object.assign(ex, r.fields)
  if (!isLang(ex.language)) ex.language = null
  return ex
}

/** Gemini turns the message into plain English, which the rule-based parser then reads. */
async function askTranslate(text: string, fetcher: typeof fetch): Promise<string | null> {
  const r = await postJson<{ text?: string }>('/api/translate', { text }, fetcher)
  const out = r?.text?.trim()
  return out ? out : null
}

/** The name as she said it, in her own script: the words before the first comma. */
export function leadingName(text: string): string | null {
  const first = text.split(/[,،।|]/)[0].trim()
  if (!first || /\d/.test(first)) return null
  const words = first.split(/\s+/)
  return words.length >= 1 && words.length <= 4 ? first : null
}

const LLM_OWNED = new Set(['language', 'answer', 'intent'])

/** Copy into `target` every field it does not have yet. */
function fill(target: Extracted, source: Extracted | null): number {
  let added = 0
  if (!source) return added
  const t = target as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(source)) {
    if (k === 'confidence' || k === 'from') continue
    if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) continue
    const cur = t[k]
    // lists (symptoms, counselling) are added together: each reading may have caught something the other missed
    if (Array.isArray(cur) && Array.isArray(v) && cur.length > 0) {
      const more = (v as unknown[]).filter((x) => !cur.includes(x))
      if (more.length) {
        t[k] = [...cur, ...more]
        added += 1
      }
      continue
    }
    if (cur === undefined || cur === null || (Array.isArray(cur) && cur.length === 0)) {
      t[k] = v
      if (!LLM_OWNED.has(k)) added += 1
    }
  }
  return added
}

/**
 * Turns an utterance into extracted fields.
 *
 * Without the AI service, the rule-based parser alone reads Hindi and English.
 * With it, for any language, in this order of trust:
 *   1. the rule-based parser on what she said (conservative, never guesses)
 *   2. the rule-based parser on Gemini's English translation of it (other languages)
 *   3. Gemini reading it directly, only for fields the parser does not cover or did not find
 * and Gemini alone supplies the language, yes/no answer and spoken commands.
 * If a call fails or times out, the earlier steps still stand. Values are validated again
 * before they are used.
 */
export async function extract(text: string, ctx: ExtractContext, opts: ExtractOptions = {}): Promise<Extracted> {
  const ex = await read(text, ctx, opts)
  return opts.formLang === 'en' ? toEnglishRecord(ex, opts) : ex
}

/** Names go into Latin letters (Hindi and Marathi names by rule, other scripts through the AI), and the note into English. */
async function toEnglishRecord(ex: Extracted, opts: ExtractOptions): Promise<Extracted> {
  const out: Extracted = { ...ex }
  const fetcher = opts.fetcher ?? fetch
  for (const key of ['name', 'husbandName'] as const) {
    const v = out[key]
    if (!v || !hasNonLatinLetters(v)) continue
    const latin = latinName(v)
    out[key] = hasNonLatinLetters(latin) && opts.llm ? ((await askTranslate(v, fetcher)) ?? v) : latin
  }
  if (out.notes && hasNonLatinLetters(out.notes) && opts.llm) out.notes = (await askTranslate(out.notes, fetcher)) ?? out.notes
  return out
}

async function read(text: string, ctx: ExtractContext, opts: ExtractOptions): Promise<Extracted> {
  const rules = parse(text, { expected: ctx.expected, allowName: ctx.allowName })
  if (!opts.llm) return rules
  const fetcher = opts.fetcher ?? fetch

  // Devanagari is mostly Hindi, which the parser reads itself: translate only if it found little.
  const script = scriptLang(text)
  // (the direct reading below handles Hindi, so one call is enough; other scripts get the translation too)
  const wantTranslation = hasNonLatinLetters(text) && script !== 'hi'

  const [llm, translated] = await Promise.all([askLlm(text, ctx, fetcher), wantTranslation ? askTranslate(text, fetcher) : null])

  const merged: Extracted = { ...rules }
  /** how many fields the AI added on top of what the parser read itself */
  let aiFields = 0
  if (translated) {
    const viaTranslation = parse(translated, { expected: ctx.expected, allowName: ctx.allowName })
    // the translation writes names in Latin letters; keep the name as she said it
    if (viaTranslation.name) viaTranslation.name = leadingName(text) ?? viaTranslation.name
    aiFields += fill(merged, viaTranslation)
  }
  if (llm) {
    const source: Extracted = { ...llm }
    for (const k of Object.keys(source)) if (!LLM_OWNED.has(k) && k === 'name' && merged.name) delete source.name
    aiFields += fill(merged, source)
    for (const k of LLM_OWNED) {
      const v = (llm as unknown as Record<string, unknown>)[k]
      if (v !== undefined && v !== null) (merged as unknown as Record<string, unknown>)[k] = v
    }
  }
  if (!llm) merged.aiFailed = true
  // fields are labelled "AI" only when the AI actually supplied something
  merged.from = aiFields > 0 ? 'llm' : 'parser'
  // the name is only meaningful while the woman is being identified
  if (!ctx.allowName) delete merged.name
  // "patient name" is what a person says when there is no name yet; do not keep it as one
  if (merged.name && isGenericName(merged.name)) delete merged.name
  // fall back to the script she wrote in when the AI did not say which language it was
  if (!merged.language && script && script !== 'hi') merged.language = script as Lang
  return merged
}
