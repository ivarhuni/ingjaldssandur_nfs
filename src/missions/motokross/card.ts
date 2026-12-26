import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'motokross',
  group: 'race',
  order: 20,
  parts: 3,
  title: () => tr('Motocross in the gravel pit', 'Mótorkross í malarnámunni'),
  line: () => tr('Jump and land. Three laps.', 'Stökkva og lenda. Þrír hringir.'),
  errand: () => tr('Ride three laps and jump', 'Keyrið þrjá hringi og stökkvið'),
  site: 'Malarnáman',
  car: 'motorbike',
  // The driver's own racing motorbike would stand beside the four at the gate.
  rolls: false,
  light: 'sunset',
  winter: false,
  picture: () => '<path d="M0 72V56q14-1 24 4 14 7 26-6 8-9 22-8v26Z" fill="#a8703c"/><path d="M0 72v-8q14-1 24 3 16 5 28-6 8-7 20-6v17Z" fill="#7c4c26"/><path d="M57 9l1.8 5.4L64 16l-5.200 1.800L57 23l-1.800-5.200L50 16l5.200-1.600Z" fill="#ffc61a"/><g transform="rotate(-24 34 36)"><circle cx="17" cy="45" r="8.5" fill="#dfe6ea" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="17" cy="45" r="3.1" fill="#1c2530"/><circle cx="52" cy="45" r="8.5" fill="#dfe6ea" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="52" cy="45" r="3.1" fill="#1c2530"/><path d="M17 45l13-8 13 1 9 7M30 37l4 9h8l2-8" fill="none" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M21 31l17-1 9 4-7 8H29Z" fill="#d8231f" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M43 26l5 8 4 11" fill="none" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M46 38q8-4 13 1" fill="none" stroke="#d8231f" stroke-width="3.4" stroke-linecap="round"/><path d="M27 31l3-11 9 2 5 6" fill="#17305c" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="33" cy="13" r="7" fill="#ffc61a" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M34 11h7v4h-6Z" fill="#1c2530"/></g>',
  load: () => import('./mission'),
}
