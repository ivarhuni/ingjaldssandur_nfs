import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'thvottur-fjos',
  group: 'farm',
  order: 61,
  title: () => tr('Bath day', 'Baðdagur'),
  line: () => tr('Tractor, calves, ram, dog and grandfather: everybody has to be washed', 'Traktor, kálfar, hrútur, hundur og afi: allir þurfa í bað'),
  site: 'Sæból',
  car: 'massey',
  light: 'day',
  winter: false,
  picture: () => `<path d="M6 62h60" stroke="#7d8790" stroke-width="6"/><path d="M12 60V14h48v46" fill="none" stroke="#d8332a" stroke-width="5"/><path d="M12 16h48" stroke="#ffc51f" stroke-width="7"/><ellipse cx="17" cy="38" rx="8" ry="17" fill="#2f7fd6"/><ellipse cx="55" cy="38" rx="8" ry="17" fill="#2f7fd6"/><path d="M10 30h14M10 38h14M10 46h14M48 30h14M48 38h14M48 46h14" stroke="#ffd23c" stroke-width="3"/><path d="M27 58V46q0-9 9-9t9 9v12h-4V50h-10v8z" fill="#f3efe6"/><circle cx="36" cy="35" r="7" fill="#f3efe6"/><path d="M26 33q4-3 5 1M46 33q-4-3-5 1" stroke="#2f2826" stroke-width="3" fill="none"/><circle cx="33.500" cy="34" r="1.300" fill="#2f2826"/><circle cx="38.500" cy="34" r="1.300" fill="#2f2826"/><circle cx="29" cy="25" r="5" fill="#fff"/><circle cx="36" cy="22" r="6" fill="#fff"/><circle cx="43" cy="25" r="5" fill="#fff"/><path d="M28 6v4M36 4v5M44 6v4" stroke="#5cc3ee" stroke-width="3" stroke-linecap="round"/>`,
  load: () => import('./play'),
}
