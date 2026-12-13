import type { Woman } from '../src/domain/types'

export const ROMAN =
  'Sunita Devi, ward 4, saatwa mahina, BP 130 by 90, TT dono lag gaye, IFA ki goli khatam, khoon ki kami lag rahi hai'
export const DEVANAGARI =
  'सुनीता देवी, वार्ड 4, सातवां महीना, बीपी 130 बाई 90, टीटी दोनों लग गए, आयरन की गोली खत्म, खून की कमी लग रही है'

/**
 * A register as it would look after a worker had recorded these women herself. Tests only:
 * the app starts with an empty register and never ships any women.
 */
export const REGISTRY: Woman[] = [
  {
    id: 'w:sunita-devi:4',
    name: 'Sunita Devi',
    ward: 4,
    age: 24,
    husbandName: 'Ramesh Yadav',
    mobile: null,
    lmpDate: null,
    gravida: 2,
    para: 1,
    previousCaesarean: null,
    heightCm: null,
    visitCount: 2,
    lastVisitDate: '2026-10-20',
  },
  {
    id: 'w:sunita-kumari:2',
    name: 'Sunita Kumari',
    ward: 2,
    age: null,
    husbandName: 'Dinesh Paswan',
    mobile: null,
    lmpDate: null,
    gravida: null,
    para: null,
    previousCaesarean: null,
    heightCm: null,
    visitCount: 1,
    lastVisitDate: '2026-10-02',
  },
  {
    id: 'w:geeta-devi:1',
    name: 'Geeta Devi',
    ward: 1,
    age: null,
    husbandName: null,
    mobile: null,
    lmpDate: null,
    gravida: null,
    para: null,
    previousCaesarean: null,
    heightCm: null,
    visitCount: 1,
    lastVisitDate: '2026-10-05',
  },
]
