import { beforeEach, describe, expect, it } from 'vitest'
import { emptyVisit } from '../src/domain/schema'
import { deleteVisit, listVisits, saveVisit, submitVisits } from '../src/store/visits'

/** A minimal localStorage for the node test environment. */
function installStorage() {
  const data = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  } as Storage
}

describe('saved visits', () => {
  beforeEach(installStorage)

  it('deleting removes only that visit, whether it was submitted or not', () => {
    const a = saveVisit({ ...emptyVisit(), spokenName: 'Sunita Devi' })
    const b = saveVisit({ ...emptyVisit(), spokenName: 'Geeta Devi' })
    const c = saveVisit({ ...emptyVisit(), spokenName: 'Rekha Kumari' })
    submitVisits([b.id])
    deleteVisit(b.id)
    expect(
      listVisits()
        .map((v) => v.spokenName)
        .sort(),
    ).toEqual(['Rekha Kumari', 'Sunita Devi'])
    deleteVisit(a.id)
    deleteVisit(c.id)
    expect(listVisits()).toEqual([])
  })

  it('deleting an unknown id changes nothing', () => {
    saveVisit({ ...emptyVisit(), spokenName: 'Sunita Devi' })
    deleteVisit('nope')
    expect(listVisits()).toHaveLength(1)
  })
})
