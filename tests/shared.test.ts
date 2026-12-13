import { describe, expect, it } from 'vitest'
import { mergeRegister } from '../src/store/shared'
import type { Woman } from '../src/domain/types'

const own: Woman = {
  id: 'w:geeta:2', name: 'Geeta', ward: 2, age: 22, husbandName: null, mobile: null, lmpDate: null, gravida: null, para: null,
  previousCaesarean: null, heightCm: 150, visitCount: 1, lastVisitDate: '2026-12-01', lastVisit: { visitDate: '2026-12-01', gestationMonth: 4 },
}

describe('her register: own women plus the sub-centre list', () => {
  it('marks whose each woman is, and carries details for one she has never visited', () => {
    const list = mergeRegister([own], [
      { id: 'w:geeta:2', name: 'Geeta', ward: 2, husbandName: null, ashaId: '1101', status: 'confirmed', visitCount: 1, lastVisitDate: '2026-12-01', lastVisit: null },
      { id: 'w:kamla:5', name: 'Kamla', ward: 5, husbandName: null, ashaId: '1102', status: 'new', visitCount: 1, lastVisitDate: '2026-12-10', lastVisit: { visitDate: '2026-12-10', heightCm: 152, age: 25 } },
    ], '1101')
    const geeta = list.find((w) => w.id === 'w:geeta:2')!
    const kamla = list.find((w) => w.id === 'w:kamla:5')!
    expect(geeta.mine).toBe(true)
    expect(kamla).toMatchObject({ mine: false, ashaName: 'Rekha Yadav', heightCm: 152, age: 25 })
  })

  it('a later visit by someone else becomes the one to check against', () => {
    const list = mergeRegister([own], [
      { id: 'w:geeta:2', name: 'Geeta', ward: 2, husbandName: null, ashaId: '1101', status: 'confirmed', visitCount: 2, lastVisitDate: '2026-12-09', lastVisit: { visitDate: '2026-12-09', gestationMonth: 5 } },
    ], '1101')
    expect(list[0].lastVisit).toMatchObject({ visitDate: '2026-12-09', gestationMonth: 5 })
    expect(list[0].visitCount).toBe(2)
  })
})
