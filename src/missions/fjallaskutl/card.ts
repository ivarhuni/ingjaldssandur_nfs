import { tr } from '../../i18n'
import type { MissionCard } from '../mission'

export const card: MissionCard = {
  id: 'fjallaskutl',
  group: 'farm',
  order: 20,
  parts: 4,
  title: () => tr('Over the mountain', 'Yfir fjallið'),
  line: () => tr('We take the birthday cake over the mountain.', 'Við förum með afmæliskökuna yfir fjallið.'),
  site: 'Sæból',
  car: 'motorbike',
  // The driver's own racing motorbike would stand beside the cake.
  rolls: false,
  light: 'sunset',
  winter: false,
  picture: () => '<path d="M1 69 25 28Q36 22 47 28L71 69Z" fill="#4e6a86"/><path d="M8 66Q25 60 21 47T36 33Q55 36 49 49T64 66" fill="none" stroke="#fff" stroke-width="3.400" stroke-dasharray="4.500 5"/><g transform="translate(18 -5) scale(.5)"><path d="M28 27v8" stroke="#ff7fb0" stroke-width="6"/><path d="M28 18q4.500 5 0 7.500q-4.500-2.500 0-7.500Z" fill="#ffb51c" stroke-width="2"/><path d="M44 27v8" stroke="#5de8ee" stroke-width="6"/><path d="M44 18q4.500 5 0 7.500q-4.500-2.500 0-7.500Z" fill="#ffb51c" stroke-width="2"/><path d="M23 35h26v14H23Z" fill="#35c2b0" stroke="#1c2530" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 48h42v17H15Z" fill="#ffd9a8" stroke="#1c2530" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 48h42v5q-5 7-10.500 0-5 7-10.500 0-5 7-10.500 0-5 7-10.500 0Z" fill="#e63a6f" stroke="#1c2530" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M8 66h56" stroke="#1c2530" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></g>',
  load: () => import('./mission'),
}
