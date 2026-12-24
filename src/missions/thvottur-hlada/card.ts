import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'thvottur-hlada',
  group: 'farm',
  order: 62,
  title: () => tr('The barn wall', 'Hlöðuveggurinn'),
  line: () => tr('The barn at Brekka is green with moss', 'Hlaðan á Brekku er græn af mosa'),
  site: 'Brekka',
  car: 'massey',
  light: 'day',
  winter: false,
  picture: () => `<path d="M6 60h60" stroke="#4b7a3a" stroke-width="6"/><path d="M8 58V28h56v30z" fill="#f4efe0"/><path d="M4 28L14 14h44l10 14z" fill="#c8362b"/><path d="M34 56a14 14 0 0 1 28 0" fill="none" stroke="#e23b2e" stroke-width="4"/><path d="M38 56a10 10 0 0 1 20 0" fill="none" stroke="#ffd52e" stroke-width="4"/><path d="M42 56a6 6 0 0 1 12 0" fill="none" stroke="#2f7fd3" stroke-width="4"/><path d="M8 28h26l-4 8 5 7-6 7 4 8H8z" fill="#6f8a34"/><circle cx="16" cy="37" r="5" fill="#8aa23c"/><circle cx="25" cy="48" r="4" fill="#8aa23c"/><path d="M12 72L34 42" stroke="#dff5ff" stroke-width="7" stroke-linecap="round"/><path d="M12 72L31 46" stroke="#5cc3ee" stroke-width="3" stroke-linecap="round"/><circle cx="35" cy="41" r="5" fill="#fff"/>`,
  load: () => import('./play'),
}
