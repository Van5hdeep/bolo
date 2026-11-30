import { describe, expect, it, vi } from 'vitest'
import type { ExtractContext } from '../src/domain/types'
import { extract } from '../src/engine/extractor'
import { latinName } from '../src/engine/formLanguage'

const ctx: ExtractContext = { expected: 'name', allowName: true, lang: 'hi', langAuto: true }

describe('latinName', () => {
  it.each([
    ['सुनीता देवी', 'Sunita Devi'],
    ['रमेश यादव', 'Ramesh Yadav'],
    ['कमला', 'Kamala'],
    ['प्रिया', 'Priya'],
    ['लक्ष्मी', 'Lakshmi'],
    ['गीता', 'Gita'],
  ])('%s is written %s', (hindi, latin) => expect(latinName(hindi)).toBe(latin))

  it('leaves Latin names and other scripts alone', () => {
    expect(latinName('Sunita Devi')).toBe('Sunita Devi')
    expect(latinName('சுனிதா')).toBe('சுனிதா')
  })
})

describe('the record is written in English when the form language is English', () => {
  it('a Hindi name goes into Latin letters without calling the AI', async () => {
    const fetcher = vi.fn() as unknown as typeof fetch
    const ex = await extract('सुनीता देवी, वार्ड 4, सातवां महीना', ctx, { formLang: 'en', fetcher })
    expect(ex.name).toBe('Sunita Devi')
    expect(ex.ward).toBe(4)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('the note is translated into English by the AI', async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { text?: string }
      if (url === '/api/translate') return new Response(JSON.stringify({ text: body.text === 'जल्दी फिर जांच करनी है' ? 'check her again soon' : '' }), { status: 200 })
      return new Response(JSON.stringify({ fields: { notes: 'जल्दी फिर जांच करनी है' } }), { status: 200 })
    }) as unknown as typeof fetch
    const ex = await extract('सुनीता देवी, वार्ड 4, नोट: जल्दी फिर जांच करनी है', ctx, { formLang: 'en', llm: true, fetcher })
    expect(ex.name).toBe('Sunita Devi')
    expect(ex.notes).toBe('check her again soon')
  })

  it('keeps the note as spoken when the AI is not available', async () => {
    const ex = await extract('सुनीता देवी, नोट: जल्दी फिर जांच करनी है', ctx, { formLang: 'en' })
    expect(ex.notes).toContain('जल्दी')
  })

  it('does nothing when the form is not in English', async () => {
    const ex = await extract('सुनीता देवी, वार्ड 4', ctx, { formLang: 'hi' })
    expect(ex.name).toBe('सुनीता देवी')
  })
})
