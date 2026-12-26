import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'dilkar',
  group: 'farm',
  order: 50,
  title: () => tr('Sorting the sheep', 'Dregið í dilka'),
  line: () => tr('White sheep to the left, dark sheep to the right', 'Við drögum kindurnar í dilka'),
  errand: () => tr('White sheep to the left, dark sheep to the right', 'Hvítar kindur til vinstri, dökkar til hægri'),
  site: 'Réttin',
  car: 'rover',
  light: 'day',
  winter: false,
  // Two leaves of a gate, a white sheep on its way to the left and a dark one to the right.
  picture: () => `<path d="M0 58h72v14H0z" fill="#4b7a3a"/><g stroke="#c9a877" stroke-width="3.4" stroke-linecap="round"><path d="M33 26v34M39 26v34M33 33l-12-7M33 43l-12-7M33 53l-12-7M39 33l12-7M39 43l12-7M39 53l12-7"/></g><g fill="#fbf7ea" stroke="#1c2530" stroke-width="2"><path d="M14 63v6M22 63v6"/><ellipse cx="18" cy="56" rx="11" ry="8"/></g><ellipse cx="7" cy="52" rx="4" ry="5" fill="#e8c9a2" stroke="#1c2530" stroke-width="2"/><g fill="#2a2624" stroke="#0f0d0c" stroke-width="2"><path d="M50 63v6M58 63v6"/><ellipse cx="54" cy="56" rx="11" ry="8"/><ellipse cx="65" cy="52" rx="4" ry="5"/></g>`,
  load: () => import('./play'),
}
