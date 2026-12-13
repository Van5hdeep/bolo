/**
 * Gemini extraction: turns what the worker said, in any Indian language, English or a mix, into
 * the visit fields. Server side only (the key stays here). The result is only a proposal: the
 * app validates every value against its ranges, and danger rules never use the LLM.
 */
import type { Env, Lang, Result } from './gnani.ts'
import { LANGS } from './gnani.ts'

export interface GeminiEnv extends Env {
  GEMINI_API_KEY?: string
  GEMINI_MODEL?: string
  /** how many tokens the model may think before answering (0 is fastest) */
  GEMINI_THINKING?: string
}

export const isLlmConfigured = (env: GeminiEnv): boolean => !!env.GEMINI_API_KEY?.trim()

/**
 * Tried in order. The lite model answers in about two seconds; the others are backups. On the
 * free tier every model has its own daily and per-minute quota, so a spare model keeps the
 * app working when one runs out.
 */
const DEFAULT_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.7-flash', 'gemini-3.8-flash']

/** Models that just failed (quota, gone, slow) are skipped until this time (ms since epoch). */
const coolUntil = new Map<string, number>()
export const resetGeminiState = () => coolUntil.clear()

function coolDown(model: string, status: number, body: string): void {
  const asked = Number(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1])
  const seconds = status === 429 ? (Number.isFinite(asked) ? asked : 60) : status === 404 ? 3600 : 20
  coolUntil.set(model, Date.now() + Math.min(seconds, 3600) * 1000)
}

/** The models worth trying now: those not cooling down, or all of them if every one is. */
function usable(models: string[]): string[] {
  const now = Date.now()
  const ready = models.filter((m) => (coolUntil.get(m) ?? 0) <= now)
  return ready.length ? ready : models
}
/** A long dictation can take a few seconds to read; a model that has not answered by now is given up on. */
const TIMEOUT_MS = 9000
const DEFAULT_THINKING = 0

const str = { type: 'STRING', nullable: true }
const int = { type: 'INTEGER', nullable: true }
const num = { type: 'NUMBER', nullable: true }
const bool = { type: 'BOOLEAN', nullable: true }
const choice = (values: string[]) => ({ type: 'STRING', nullable: true, enum: values })
const list = (values: string[]) => ({ type: 'ARRAY', items: { type: 'STRING', enum: values } })

const SYMPTOMS = [
  'bleeding', 'swelling', 'severe_headache', 'blurred_vision', 'convulsions', 'fever', 'reduced_fetal_movement',
  'looks_anaemic', 'abdominal_pain', 'leaking_fluid', 'breathlessness', 'jaundice',
  'fainting', 'high_fever', 'severe_vomiting', 'vomiting', 'fall_injury', 'preterm_labour', 'chest_pain', 'abdominal_pain_mild', 'dizziness', 'none',
]
const COUNSELLING = ['nutrition', 'danger_signs', 'institutional_delivery', 'breastfeeding', 'rest', 'family_planning']

/** The shape Gemini must answer in. Every field is nullable: null means "not said". */
export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: str,
    ward: int,
    age: int,
    husbandName: str,
    mobile: str,
    lmpDate: str,
    gravida: int,
    para: int,
    previousCaesarean: bool,
    gestationMonth: int,
    bpSystolic: int,
    bpDiastolic: int,
    pulse: int,
    weightKg: num,
    heightCm: num,
    hbTested: bool,
    hb: num,
    urineTest: choice(['normal', 'albumin', 'sugar', 'both', 'not_done']),
    ttDoses: choice(['0', '1', '2', 'booster']),
    ifaStatus: choice(['has_tablets', 'finished', 'not_given']),
    calciumGiven: bool,
    fetalMovement: choice(['felt', 'reduced', 'not_felt']),
    symptoms: list(SYMPTOMS),
    placeOfDelivery: choice(['govt_hospital', 'phc_chc', 'private', 'home', 'undecided']),
    transportArranged: bool,
    benefitRegistered: bool,
    counselling: list(COUNSELLING),
    referredTo: choice(['phc', 'chc', 'district_hospital']),
    nextVisitDate: str,
    notes: str,
    language: choice(LANGS),
    answer: choice(['yes', 'no']),
    intent: choice(['repeat', 'cancel', 'skip']),
  },
}

export const SYSTEM_PROMPT = `You read what an ASHA (village health worker) in India says while recording an antenatal care home visit, and you fill in a form.
She may speak or type Hindi, English, Marathi, Bengali, Assamese, Odia, Gujarati, Punjabi, Tamil, Telugu, Kannada, Malayalam, or a mix, including Hindi written in English letters.

Rules, in order of importance:
1. Fill a field ONLY if she clearly said it. Otherwise null (or an empty list). Never guess, infer, estimate, or use a typical value. Never invent a name, number, date or answer. If unsure, null.
2. Numbers as digits. Understand number words in every language ("ek sau tees" is 130, "सात" is 7). BP "130 by 90", "130/90", "एक सौ तीस बटा नब्बे" gives bpSystolic 130 and bpDiastolic 90.
3. Names exactly as spoken, in the script she used. Do not translate or transliterate them.
4. gestationMonth is the month of pregnancy (1 to 9). "seventh month", "सातवां महीना", "saatwa mahina" all mean 7.
5. Dates as YYYY-MM-DD. Work out relative dates ("next Monday", "after two weeks") from today's date given in the input. If the date is unclear, null.
6. The input has "expected": the field the app just asked about. A bare answer belongs to it ("nahi" to the haemoglobin question means hbTested false; "2" to the TT question means ttDoses "2"; "have" or "hai" to iron means has_tablets). Only a BARE answer: if the message talks about anything else (another measurement such as height, weight or BP, a symptom, another medicine), put each value in its own field and leave the expected field empty unless she clearly answered it. Never move a number from another measurement into the expected field.
7. hbTested is true if she says the blood test was done, false if not done. hb is the value in g/dL.
8. symptoms: only those she states. Use "none" only if she says she has no complaints. Mild swelling counts as swelling.
9. language: the language she used for this message (hi en mr bn gu ta te kn ml pa as or). Hindi in English letters is hi. null if the message is too short to tell.
10. answer: "yes" or "no" only when her message is a reply to a yes/no question, in any language. Otherwise null.
11. intent: "repeat", "cancel" or "skip" only for an explicit command to repeat the last line, cancel the visit, or skip the question. Otherwise null.
12. notes: only what she says after the word "note", otherwise null.
13. mobile: 10 digits only. ward and age: whole numbers.
14. The message comes from speech recognition, so some words are misheard or garbled. Use the medical context to read what she most likely meant: "T-seron", "see section", "c section" mean caesarean; "tee tee", "tetanus" mean TT; "hemoglobine", "hemo globin" mean haemoglobin; "ay ron" means iron; "one forty over ninety" is BP 140 over 90. This is for words only: never change, guess or invent a number, name or date.
15. previousCaesarean is true or false only if she mentions a caesarean or C-section (or says there was no earlier operation). gravida is the number of this pregnancy counting the current one; para is the number of earlier births. "second pregnancy" is gravida 2. "One child born" or "one earlier pregnancy" is para 1, and then gravida 2. Only when she says so.
16. If part of the message is unintelligible, ignore that part and still fill every field you can read from the rest.`

export interface ExtractInput {
  text: string
  expected: string | null
  lang: Lang
  today: string
}

/** Keep only known keys with sensible types, so nothing unexpected reaches the app. */
export function sanitize(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {}
  const allowed = Object.keys(RESPONSE_SCHEMA.properties)
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!allowed.includes(k) || v === null || v === undefined) continue
    if (typeof v === 'string') out[k] = v.slice(0, 200)
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v
    else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string').slice(0, 20)
  }
  return out
}

export async function callModel(env: GeminiEnv, model: string, input: ExtractInput): Promise<Result<Record<string, unknown>>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY ?? '' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: JSON.stringify({ message: input.text, expected: input.expected, today: input.today, appLanguage: input.lang }) }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0,
          thinkingConfig: { thinkingBudget: Number.isFinite(Number(env.GEMINI_THINKING)) && env.GEMINI_THINKING !== undefined && env.GEMINI_THINKING !== "" ? Number(env.GEMINI_THINKING) : DEFAULT_THINKING },
        },
      }),
    })
    if (!res.ok) {
      const body = await res.text()
      coolDown(model, res.status, body)
      return { ok: false, status: res.status, message: body.slice(0, 200) }
    }
    const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    return { ok: true, value: sanitize(JSON.parse(text)) }
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'AbortError'
    return { ok: false, status: timedOut ? 504 : 502, message: timedOut ? 'timed out' : e instanceof Error ? e.message : 'error' }
  } finally {
    clearTimeout(timer)
  }
}

export async function extractWithGemini(env: GeminiEnv, input: ExtractInput): Promise<Result<Record<string, unknown>>> {
  if (!isLlmConfigured(env)) return { ok: false, status: 503, message: 'Gemini is not configured' }
  const chosen = env.GEMINI_MODEL?.trim()
  const models = usable([...new Set([...(chosen ? [chosen] : []), ...DEFAULT_MODELS])])
  let last: Result<Record<string, unknown>> = { ok: false, status: 502, message: 'no model' }
  for (const model of models) {
    last = await callModel(env, model, input)
    // a model that is busy, gone or slow: try the next one. Anything else is final.
    if (last.ok || ![404, 429, 500, 502, 503, 504].includes(last.status)) return last
  }
  return last
}

export const TRANSLATE_PROMPT = `You translate what an Indian village health worker says about an antenatal visit into plain English, for a form-filling program.
Rules:
- Output ONLY the English text, nothing else.
- Keep every person's name as it sounds; do not translate names.
- Keep all numbers as ASCII digits (convert १२३, ১২৩, ௧௨௩ and so on). Write blood pressure like "BP 130 by 90".
- Use these exact words when the meaning is present: "ward", "7th month", "BP", "Hb", "TT both doses" or "TT one dose" or "TT booster", "iron tablets finished" or "iron tablets available" or "iron tablets not given", "weight 58 kg", "height 152 cm", "swelling", "bleeding", "severe headache", "blurred vision", "convulsions", "fever", "baby moving less", "no complaints", "not done", "yes", "no".
- Do not add anything that was not said. If something is unclear, leave it out.`

async function translateOnce(env: GeminiEnv, model: string, text: string): Promise<Result<string>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY ?? '' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: TRANSLATE_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 } },
      }),
    })
    if (!res.ok) {
      const body = await res.text()
      coolDown(model, res.status, body)
      return { ok: false, status: res.status, message: body.slice(0, 200) }
    }
    const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? ''
    return { ok: true, value: out.slice(0, 700) }
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'AbortError'
    return { ok: false, status: timedOut ? 504 : 502, message: timedOut ? 'timed out' : e instanceof Error ? e.message : 'error' }
  } finally {
    clearTimeout(timer)
  }
}

/** Plain-English version of what she said, for the rule-based parser to read. */
export async function translateWithGemini(env: GeminiEnv, text: string): Promise<Result<string>> {
  if (!isLlmConfigured(env)) return { ok: false, status: 503, message: 'Gemini is not configured' }
  const chosen = env.GEMINI_MODEL?.trim()
  const models = usable([...new Set([...(chosen ? [chosen] : []), ...DEFAULT_MODELS])])
  let last: Result<string> = { ok: false, status: 502, message: 'no model' }
  for (const model of models) {
    last = await translateOnce(env, model, text)
    if (last.ok || ![404, 429, 500, 502, 503, 504].includes(last.status)) return last
  }
  return last
}
