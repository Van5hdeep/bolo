#!/usr/bin/env node
/**
 * Generates the machine translations in src/data/translations/<code>.json from the hand-written
 * English source in src/data/source.ts, using Gemini (GEMINI_API_KEY from .env).
 *
 *   npm run translate                 all languages, only strings not translated yet
 *   npm run translate -- mr ta        just Marathi and Tamil
 *   npm run translate -- --redo mr    translate Marathi again from scratch
 *
 * Re-runnable: it keeps what is already there and only asks for missing strings. A translation
 * is rejected if it loses or changes a {placeholder}, and the app then falls back to English for
 * that string. The output is machine translated and must be reviewed by native speakers.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'src/data/translations')

const LANGS = {
  mr: 'Marathi',
  bn: 'Bengali',
  gu: 'Gujarati',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi (Gurmukhi script)',
  as: 'Assamese',
  or: 'Odia',
}

const envText = fs.existsSync(path.join(root, '.env')) ? fs.readFileSync(path.join(root, '.env'), 'utf8') : ''
const key = process.env.GEMINI_API_KEY || envText.match(/^GEMINI_API_KEY=(.*)$/m)?.[1]?.trim()
if (!key) {
  console.error('GEMINI_API_KEY is not set (put it in .env).')
  process.exit(1)
}
const MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.1-flash-lite', 'gemini-3.8-flash'])

const { en: mainEn } = await import(pathToFileURL(path.join(root, 'src/data/source.ts')).href)
// strings added for the finale (login, sync, inbox, ANM register, emergencies) share the same files
const { en: extraEn } = await import(pathToFileURL(path.join(root, 'src/data/extraSource.ts')).href)
const en = { ...mainEn, ...extraEn }

const args = process.argv.slice(2)
const redo = args.includes('--redo')
const wanted = args.filter((a) => !a.startsWith('--'))
const targets = wanted.length ? wanted : Object.keys(LANGS)
for (const t of targets) if (!LANGS[t]) throw new Error(`Unknown language code: ${t}`)

const placeholders = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join(',')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const system = (language) => `You are a careful medical translator for India's ASHA (village health worker) programme. Translate English app text into ${language}.
Rules:
- Natural, simple, respectful spoken ${language} that a village health worker and a pregnant woman would understand. Short sentences.
- Keep placeholders like {name}, {n}, {list}, {value} EXACTLY as they are, in the same form.
- Keep these as they are, in Latin letters: BP, Hb, TT, IFA, PHC, CHC, ANC, ANM, ASHA, JSY, PMMVY, kg, mmHg, g/dL, and ward numbers. Keep digits as ASCII digits.
- Do not add, remove or soften medical information. Warnings about danger signs must keep their full urgency.
- The input is a JSON object of key to English text. Return a JSON object with exactly the same keys, each value being ONLY the translated text as a plain string (not an object).`

async function translateChunk(language, chunk) {
  const body = {
    systemInstruction: { parts: [{ text: system(language) }] },
    contents: [
      {
        role: 'user',
        parts: [{ text: JSON.stringify(chunk) }],
      },
    ],
    generationConfig: { responseMimeType: 'application/json', temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    for (const model of MODELS) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: AbortSignal.timeout(60000),
          body: JSON.stringify(body),
        })
        if (!res.ok) continue
        const j = await res.json()
        const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
        const parsed = JSON.parse(text)
        if (parsed && typeof parsed === 'object') return parsed
      } catch {
        // try the next model, then back off
      }
    }
    await sleep(2000 * (attempt + 1))
  }
  return null
}

const CHUNK = 40
let failed = 0
for (const code of targets) {
  const file = path.join(outDir, `${code}.json`)
  const have = !redo && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  const todo = Object.keys(en).filter((k) => !(k in have))
  console.log(`${code} (${LANGS[code]}): ${todo.length} strings to translate`)
  for (let i = 0; i < todo.length; i += CHUNK) {
    const keys = todo.slice(i, i + CHUNK)
    const chunk = Object.fromEntries(keys.map((k) => [k, en[k]]))
    const got = await translateChunk(LANGS[code], chunk)
    if (!got) {
      console.log(`  chunk ${i / CHUNK + 1}: no answer, will be filled on the next run`)
      failed++
      continue
    }
    if (process.env.DEBUG_TRANSLATE) console.log('    sample:', JSON.stringify(Object.entries(got).slice(0, 2)).slice(0, 300), 'keys:', Object.keys(got).length)
    let kept = 0
    for (const k of keys) {
      const v = got[k]
      if (typeof v !== 'string' || !v.trim()) continue
      if (placeholders(v) !== placeholders(en[k])) {
        console.log(`  rejected ${k}: placeholders changed`)
        continue
      }
      have[k] = v.trim()
      kept++
    }
    console.log(`  chunk ${i / CHUNK + 1}: kept ${kept}/${keys.length}`)
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.keys(en).filter((k) => k in have).map((k) => [k, have[k]])), null, 2) + '\n')
  }
}
console.log(failed ? `Done with ${failed} failed chunk(s). Run again to fill them.` : 'Done.')
