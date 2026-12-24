import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'fjallaskutl',
  group: 'farm',
  order: 20,
  title: () => tr('Over the mountain', 'Yfir fjallið'),
  line: () => tr('Bring the birthday cake across before the candles go out.', 'Komdu afmæliskökunni yfir áður en kertin slokkna.'),
  site: 'Sæból',
  car: 'motorbike',
  // The driver's own racing motorbike would stand beside the cake.
  rolls: false,
  light: 'sunset',
  winter: false,
  picture: () => '<path d="M0 72 25 27l9 11L46 20l26 52Z" fill="#4e6a86"/><path d="M25 27l9 11-5 3-4-3-5 4-3-2ZM46 20l9 18-6-3-4 5-4-5-4 1Z" fill="#fff"/><path d="M28 27v8" stroke="#ff7fb0" stroke-width="3.6" stroke-linecap="round"/><path d="M28 19q3.600 4 0 6.200q-3.600-2.200 0-6.200Z" fill="#ffb51c"/><path d="M36 24v8" stroke="#5de8ee" stroke-width="3.6" stroke-linecap="round"/><path d="M36 16q3.600 4 0 6.200q-3.600-2.200 0-6.200Z" fill="#ffb51c"/><path d="M44 27v8" stroke="#ff7fb0" stroke-width="3.6" stroke-linecap="round"/><path d="M44 19q3.600 4 0 6.200q-3.600-2.200 0-6.200Z" fill="#ffb51c"/><path d="M23 35h26v13H23Z" fill="#fff3d9" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M23 35h26v5q-3 4-6.500 0-3 4-6.500 0-3 4-6.500 0-3 4-6.500 0Z" fill="#35c2b0" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 48h42v16H15Z" fill="#ffd9a8" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 48h42v6q-3.500 5-7 0-3.500 5-7 0-3.500 5-7 0-3.500 5-7 0-3.500 5-7 0-3.500 5-7 0Z" fill="#e63a6f" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M9 65h54" stroke="#1c2530" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>',
  load: () => import('./mission'),
}
