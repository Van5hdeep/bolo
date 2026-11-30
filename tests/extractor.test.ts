import { describe, expect, it, vi } from 'vitest'
import { extract, leadingName } from '../src/engine/extractor'
import type { ExtractContext } from '../src/domain/types'

const ctx = (over: Partial<ExtractContext> = {}): ExtractContext => ({ expected: 'name', allowName: true, lang: 'hi', langAuto: true, ...over })
const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
const fail = () => new Response('{}', { status: 503 })

/** A fake server: answers /api/extract and /api/translate from the given handlers. */
function server(h: { extract?: () => Response; translate?: () => Response }) {
  return vi.fn(async (url: string) => {
    if (url === '/api/extract') return h.extract?.() ?? fail()
    if (url === '/api/translate') return h.translate?.() ?? fail()
    return fail()
  }) as unknown as typeof fetch
}

const TAMIL = 'சுனிதா, வார்டு 4, ஏழாவது மாதம், இரத்த அழுத்தம் 130 by 90, டிடி இரண்டும் போட்டாச்சு, இரும்பு மாத்திரை தீர்ந்துவிட்டது'

describe('extract without the AI service', () => {
  it('uses only the rule-based parser and never calls the server', async () => {
    const fetcher = server({})
    const ex = await extract('Sunita Devi ward 4, 7 mahina, bp 130 by 90', ctx(), { fetcher })
    expect(ex.gestationMonth).toBe(7)
    expect(ex.bpSystolic).toBe(130)
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('extract with the AI service', () => {
  it('reads another language through the English translation and keeps the name in her script', async () => {
    const fetcher = server({
      translate: () => ok({ text: 'Sunita, ward 4, 7th month, BP 130 by 90, TT both doses, iron tablets finished' }),
      extract: () => ok({ fields: { name: 'சுனிதா', ward: 4, language: 'ta' } }),
    })
    const ex = await extract(TAMIL, ctx(), { llm: true, fetcher })
    expect(ex.name).toBe('சுனிதா')
    expect(ex.ward).toBe(4)
    expect(ex.gestationMonth).toBe(7)
    expect([ex.bpSystolic, ex.bpDiastolic]).toEqual([130, 90])
    expect(ex.ttDoses).toBe('2')
    expect(ex.ifaStatus).toBe('finished')
    expect(ex.language).toBe('ta')
  })

  it('still works if the translation fails and only the direct reading comes back', async () => {
    const fetcher = server({ extract: () => ok({ fields: { name: 'சுனிதா', ward: 4, gestationMonth: 7, language: 'ta' } }) })
    const ex = await extract(TAMIL, ctx(), { llm: true, fetcher })
    expect(ex.gestationMonth).toBe(7)
    expect(ex.language).toBe('ta')
  })

  it('falls back to the parser alone when the server is down, and names the language by script', async () => {
    const ex = await extract('Sunita Devi ward 4, 7 mahina', ctx(), { llm: true, fetcher: server({}) })
    expect(ex.gestationMonth).toBe(7)
    const tamil = await extract(TAMIL, ctx(), { llm: true, fetcher: server({}) })
    expect(tamil.language).toBe('ta')
  })

  it('the rule-based parser wins when the two disagree', async () => {
    const fetcher = server({
      extract: () => ok({ fields: { gestationMonth: 3, bpSystolic: 90, bpDiastolic: 60, weightKg: 58, age: 24 } }),
    })
    const ex = await extract('Sunita Devi ward 4, 7 mahina, bp 130 by 90', ctx(), { llm: true, fetcher })
    expect(ex.gestationMonth).toBe(7)
    expect([ex.bpSystolic, ex.bpDiastolic]).toEqual([130, 90])
    // fields the parser did not find are filled from the AI
    expect(ex.weightKg).toBe(58)
    expect(ex.age).toBe(24)
  })

  it('takes the language, answer and command from the AI', async () => {
    const fetcher = server({ extract: () => ok({ fields: { answer: 'yes', language: 'mr', intent: null } }) })
    const ex = await extract('हो', ctx({ expected: 'confirm', allowName: false }), { llm: true, fetcher })
    expect(ex.answer).toBe('yes')
    expect(ex.language).toBe('mr')
  })

  it('does not translate Hindi that the parser already understood', async () => {
    const fetcher = server({ extract: () => ok({ fields: {} }) })
    await extract('सुनीता देवी, वार्ड 4, सातवां महीना, बीपी 130 बाई 90', ctx(), { llm: true, fetcher })
    const urls = (fetcher as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c[0])
    expect(urls).toEqual(['/api/extract'])
  })

  it('drops a name when none is expected', async () => {
    const fetcher = server({ extract: () => ok({ fields: { name: 'Someone', answer: 'no' } }) })
    const ex = await extract('nahi', ctx({ expected: 'hb', allowName: false }), { llm: true, fetcher })
    expect(ex.name).toBeUndefined()
    expect(ex.answer).toBe('no')
  })

  it('an unknown language code from the AI is ignored', async () => {
    const fetcher = server({ extract: () => ok({ fields: { language: 'xx' } }) })
    const ex = await extract('hello there friend', ctx(), { llm: true, fetcher })
    expect(ex.language ?? null).toBeNull()
  })
})

describe('leadingName', () => {
  it('takes the words before the first comma, in her script', () => {
    expect(leadingName(TAMIL)).toBe('சுனிதா')
    expect(leadingName('নমিতা বৰুৱা, ৱাৰ্ড ৪')).toBe('নমিতা বৰুৱা')
  })
  it('gives nothing when the first part has digits or is a long sentence', () => {
    expect(leadingName('ward 4, sunita')).toBeNull()
    expect(leadingName('this is a very long first clause, rest')).toBeNull()
  })
})

describe('where a value came from', () => {
  it('is "parser" when the AI added nothing, and "llm" when it did', async () => {
    const nothing = server({ extract: () => ok({ fields: { gestationMonth: 7 } }) })
    const a = await extract('Sunita Devi ward 4, 7 mahina', ctx(), { llm: true, fetcher: nothing })
    expect(a.from).toBe('parser')
    const adds = server({ extract: () => ok({ fields: { age: 24 } }) })
    const b = await extract('Sunita Devi ward 4, 7 mahina', ctx(), { llm: true, fetcher: adds })
    expect(b.from).toBe('llm')
    expect((await extract('Sunita Devi ward 4', ctx())).from).toBe('parser')
  })
})

describe('what each reading caught is added together', () => {
  it('a symptom only the AI caught is added to the one the parser found', async () => {
    const fetcher = server({ extract: () => ok({ fields: { symptoms: ['severe_headache', 'swelling'] } }) })
    const ex = await extract('she has headache and swelling in her feet', ctx(), { llm: true, fetcher })
    expect(ex.symptoms).toEqual(expect.arrayContaining(['swelling', 'severe_headache']))
  })

  it('says so when the AI was asked and could not answer', async () => {
    const ex = await extract('Sunita Devi ward 4, 7 mahina', ctx(), { llm: true, fetcher: server({}) })
    expect(ex.aiFailed).toBe(true)
    expect(ex.gestationMonth).toBe(7)
  })
})
