import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'jol',
  group: 'winter',
  order: 0,
  parts: 3,
  title: () => tr('Home for Christmas', 'Heim fyrir jól'),
  line: () => tr('We drive the Christmas tree home.', 'Við keyrum heim með jólatréð.'),
  site: 'Brekka',
  car: 'cx30',
  light: 'aurora',
  winter: true,
  quiet: true,
  picture: () => `<rect x="3" y="3" width="66" height="66" rx="12" fill="#10264a"/><path d="M3 46q16-9 33-5t33-3v19a12 12 0 0 1-12 12H15A12 12 0 0 1 3 57z" fill="#dfe9f7"/><rect x="38" y="9" width="24" height="22" rx="2" fill="#5a3a1c"/><rect x="40.500" y="11.500" width="19" height="17" fill="#ffd27a"/><path d="M42 26.500h16M43.500 26v-3M46.200 26v-4.500M48.200 26v-6M50 26v-7.500M51.800 26v-6M53.800 26v-4.500M56.500 26v-3" stroke="#8a4f17" stroke-width="1.300" fill="none"/><g fill="#fff8dd" stroke="#ffb52e" stroke-width=".6"><circle cx="43.500" cy="22" r="1.300"/><circle cx="46.200" cy="20.500" r="1.300"/><circle cx="48.200" cy="19" r="1.300"/><circle cx="50" cy="17.500" r="1.300"/><circle cx="51.800" cy="19" r="1.300"/><circle cx="53.800" cy="20.500" r="1.300"/><circle cx="56.500" cy="22" r="1.300"/></g><path d="M8 42q10-7 32-5l9 1.500q-2 3-9 3.500-18 4-32 0z" fill="#1f7a45"/><path d="M12 38.500l5 3 4-4 5 4 5-4 5 4 4-3" stroke="#2f9c5b" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 53q1-6 8-7l5-4h19q4 0 8 4.500l9 2q4 1 4 5v3q0 2-2 2H10q-2 0-2-2z" fill="#ac0922"/><path d="M22 46l3.500-2.500H39q2.500 0 5 3z" fill="#bfe0f5"/><circle cx="18.500" cy="58.500" r="5" fill="#15181f"/><circle cx="18.500" cy="58.500" r="2.200" fill="#c9d2dd"/><circle cx="50" cy="58.500" r="5" fill="#15181f"/><circle cx="50" cy="58.500" r="2.200" fill="#c9d2dd"/><circle cx="59.500" cy="51.500" r="1.600" fill="#fff3c4"/>`,
  load: async () => {
    // The dark valley has lamps: said before its programs are made.
    const { lampField } = await import('../../lamp-field')
    lampField.wanted = true
    return import('./play')
  },
}
