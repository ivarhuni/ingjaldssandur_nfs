import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'grafa', group: 'road', order: 30,
  title: () => tr('The big digger', 'Stóra grafan'),
  line: () => tr('We dig a hole.', 'Við gröfum holu.'),
  site: 'Hraun', car: 'rover', light: 'day', winter: false,
  picture: () => '<path fill="#6b4a2f" d="M4 62Q18 42 34 50T68 60V68H4Z"/><path fill="#ffb51c" d="M12 24h22v16H12zM34 30L48 8l6 3-10 24 14 8-3 6-22-9z"/><path fill="#35404c" d="M50 40l12 6-4 10-12-4zM10 42h28v8H10z"/>',
  load: async () => { const [m] = await Promise.all([import('./grafa'), import('../../rock-body').then(r => r.rockPhysics())]); return m },
}
