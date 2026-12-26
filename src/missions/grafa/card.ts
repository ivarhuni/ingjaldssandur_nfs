import { tr } from '../../i18n'
import { digger } from '../../story-atlas-marks'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'grafa', group: 'road', order: 30,
  title: () => tr('The big digger', 'Stóra grafan'),
  line: () => tr('Digging soil for the field.', 'Við tökum mold í túnið.'),
  errand: () => tr('Dig the soil and fill the lorry', 'Grafið moldina og fyllið vörubílinn'),
  site: 'Hraun', car: 'rover', light: 'day', winter: false,
  picture: () => '<path fill="#8a5c34" d="M38 70Q45 56 58 54T71 64V70Z"/><g transform="translate(-4 -2) scale(1.08)">' + digger + '</g>',
  load: async () => { const [m] = await Promise.all([import('./grafa'), import('../../rock-body').then(r => r.rockPhysics())]); return m },
}
