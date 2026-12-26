import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'lopapeysan',
  group: 'farm',
  order: 70,
  parts: 4,
  title: () => tr('The wool sweater', 'Lopapeysan'),
  line: () => tr('We shear the ewe and knit a sweater', 'Við rýjum kindina og prjónum peysu'),
  site: 'Brekka',
  car: 'massey',
  rolls: false,
  light: 'sunset',
  winter: false,
  picture: () => `<path d="M13 27l13-9q10 7 20 0l13 9-5 16-7-4v22q-11 4-22 0V39l-7 4z" fill="#f1e8d4" stroke="#5b4230" stroke-width="2.4" stroke-linejoin="round"/><path d="M26 18q10 7 20 0l5 4q-15 13-30 0z" fill="#5b4230"/><path d="M19 25q17 13 34 0l2 3q-19 14-38 0z" fill="#5b4230"/><path d="M22 24l3 3 3-2 3 4 3-3 3 3 3-3 3 3 3-4 3 2 3-3" fill="none" stroke="#f1e8d4" stroke-width="2" stroke-linejoin="round"/><path d="M26 57v4M31 58v4M36 58.500v4M41 58v4M46 57v4" stroke="#cdbf9f" stroke-width="2"/>`,
  load: () => import('./play'),
}
