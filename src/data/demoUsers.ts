/**
 * DEMO ACCOUNTS ONLY. Fictional people and ids, for showing the app. In a real deployment the
 * block or district registers each ASHA and ANM, the first login is checked online (OTP), and
 * after that the PIN unlocks the app offline.
 *
 * Demo logins (ID / PIN):
 *   ASHA  1101 / 1234   Kavita Kumari, Rampur
 *   ASHA  1102 / 4321   Rekha Yadav, Rampur
 *   ANM   2001 / 2468   Meena Sharma, Rampur sub-centre
 *
 * Only a hash of "<id>:<pin>" is kept, as it would be on a real phone.
 */
export type Role = 'asha' | 'anm'

export interface DemoUser {
  id: string
  role: Role
  name: string
  village: string
  subCentre: string
  /** for an ASHA: her ANM */
  anmId: string
  pinHash: string
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: '1101',
    role: 'asha',
    name: 'Kavita Kumari',
    village: 'Rampur',
    subCentre: 'Rampur sub-centre',
    anmId: '2001',
    pinHash: '99eaa99eaaaef4cd2bdf20d030fdefd87089eca92c6eab03ac5a3191cfbc8b65',
  },
  {
    id: '1102',
    role: 'asha',
    name: 'Rekha Yadav',
    village: 'Rampur',
    subCentre: 'Rampur sub-centre',
    anmId: '2001',
    pinHash: '51565b0d3ec3ade7f2a0ad8ca041f1d63041d1389d00a3c7aa8d23f29af3e65c',
  },
  {
    id: '2001',
    role: 'anm',
    name: 'Meena Sharma',
    village: 'Rampur',
    subCentre: 'Rampur sub-centre',
    anmId: '2001',
    pinHash: 'eebde8e02d654ab2dce01432a0af767202d9150cdacf851ee21aac020f3111a8',
  },
]

export const userById = (id: string): DemoUser | undefined => DEMO_USERS.find((u) => u.id === id)
