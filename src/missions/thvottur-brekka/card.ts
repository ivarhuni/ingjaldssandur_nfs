import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'thvottur-brekka',
  group: 'farm',
  order: 60,
  parts: 5,
  title: () => tr('The big wash', 'Stóri þvotturinn'),
  line: () => tr('The whole family is coming, and Brekka is grey from the winter', 'Öll fjölskyldan er að koma og Brekka er grá eftir veturinn'),
  site: 'Brekka',
  car: 'massey',
  light: 'day',
  winter: false,
  picture: () => `<path d="M8 60h56" stroke="#4b7a3a" stroke-width="6"/><path d="M14 58V34h38v24z" fill="#8d8a7c"/><path d="M14 58V34h20l-6 24z" fill="#fbfaf4"/><path d="M10 35l12-14h24l10 14z" fill="#5f6d44"/><path d="M10 35l12-14h11l-3 14z" fill="#3f9a56"/><path d="M34 40h7v8h-7zM45 40h5v8h-5z" fill="#27404e"/><path d="M70 66L38 40" stroke="#dff5ff" stroke-width="7" stroke-linecap="round"/><path d="M70 66L44 45" stroke="#5cc3ee" stroke-width="3" stroke-linecap="round"/><circle cx="37" cy="39" r="6" fill="#fff"/><circle cx="31" cy="44" r="3" fill="#fff"/><circle cx="42" cy="32" r="3" fill="#fff"/>`,
  load: () => import('./play'),
}
