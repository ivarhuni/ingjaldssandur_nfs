import type { MissionCard } from '../mission'
import type { Sign } from './stage'
import { names, tasks } from './words'

/** A blue lorry with its load, over the brim. */
const lorry = '<path d="M27 40q2-13 12-12 5-8 13-3 12-2 13 15z" fill="#7a4f28"/><path d="M41 27l6-5M54 26l4-5" stroke="#d9b45a" stroke-width="2.6"/><path d="M25 38h42l-4 14H25z" fill="#2f66c4"/><path d="M5 52V34q0-5 5-5h11v23z" fill="#2f66c4"/><path d="M9 41v-5q0-3 3-3h5v8z" fill="#dff1fa"/><circle cx="15" cy="55" r="7" fill="#22282d"/><circle cx="50" cy="55" r="7" fill="#22282d"/><circle cx="15" cy="55" r="2.4" fill="#d8dee2" stroke="none"/><circle cx="50" cy="55" r="2.4" fill="#d8dee2" stroke="none"/>'
/** The same above the key that drives them off. */
export const lorryKey = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">' + lorry + '</svg>'
/** Above the key while a tap does something besides the work: two boots that dance, and a lump on its way over to the other one. */
const boots = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M12 22l13-4 4 20 10 5q4 3 1 8l-21 3z" fill="#2f66c4"/><path d="M60 14l-13-2-3 20-9 6q-4 4 0 8l20 1z" fill="#c8321f"/><path d="M10 62h22M42 57h22M6 54l-3 4M66 50l4 3" fill="none" stroke="#f3e6c8" stroke-width="3.4"/></svg>'
const over = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 66V50h24v16z" fill="#2f66c4"/><path d="M44 66V50h24v16z" fill="#c8321f"/><path d="M14 44Q22 14 46 18" fill="none" stroke="#f3e6c8" stroke-width="4" stroke-dasharray="1 8"/><path d="M40 24q0-13 13-12 13 0 12 12-1 12-13 11-12 0-12-11z" fill="#7a4f28"/><path d="M50 13l3-6M58 14l5-4" stroke="#d9b45a" stroke-width="2.6"/></svg>'

/** A lump that flies away with speed behind it, one that is kicked straight up, flowers that open, a sheep that leaps, and water that falls. */
const flung = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M5 52L20 44M4 38L18 33M12 64L25 53" fill="none" stroke="#f3e6c8" stroke-width="4"/><g transform="translate(46 28) scale(1.35)"><path d="M-15 2q0-14 14-13 15 0 14 13-1 13-14 12-14 0-14-12z" fill="#7a4f28"/><path d="M-4-9l3-7M6-8l6-4" stroke="#d9b45a" stroke-width="2.8"/></g></svg>'
const kicked = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M8 66q28-14 56 0z" fill="#3f8a5a"/><path d="M36 54V44M22 56l-5-9M50 56l5-9" fill="none" stroke="#f3e6c8" stroke-width="4"/><g transform="translate(36 25) scale(1.2)"><path d="M-15 2q0-14 14-13 15 0 14 13-1 13-14 12-14 0-14-12z" fill="#7a4f28"/><path d="M-4-9l3-7M6-8l6-4" stroke="#d9b45a" stroke-width="2.8"/></g></svg>'
const flower = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M36 68V40" fill="none" stroke="#3f8a5a" stroke-width="5"/><path d="M36 62q-14 0-17-11 14-1 17 11zM36 62q14 0 17-11-14-1-17 11z" fill="#6cab2f"/><g fill="#9a86f0"><circle cx="36" cy="13" r="9"/><circle cx="49" cy="22" r="9"/><circle cx="44" cy="37" r="9"/><circle cx="28" cy="37" r="9"/><circle cx="23" cy="22" r="9"/></g><circle cx="36" cy="26" r="8" fill="#ffd21f"/></svg>'
const sheep = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M6 66q30-9 60 0z" fill="#6cab2f"/><path d="M22 42l-9 9M29 45l-8 11M46 42l10 7M51 37l11 4" fill="none" stroke="#3a2c1c" stroke-width="4.4"/><path d="M14 35q-2-10 8-12 4-9 13-5 9-4 13 4 8 3 5 12-3 10-13 10-6 5-13 1-11 1-13-10z" fill="#fbfaf4"/><path d="M50 13q9-3 13 5 2 9-5 11-9 0-11-8 0-6 3-8z" fill="#3a2c1c"/><circle cx="57" cy="19" r="1.8" fill="#fbfaf4" stroke="none"/></svg>'
const drops = '<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><g fill="#7fd3f2"><path d="M20 10q11 15 11 22a11 11 0 0 1-22 0q0-7 11-22z"/><path d="M51 6q10 14 10 20a10 10 0 0 1-20 0q0-6 10-20z"/><path d="M38 34q11 15 11 22a11 11 0 0 1-22 0q0-7 11-22z"/></g></svg>'
/** What stands beside the key while a tap does this (Beat.sign). */
export const tapSigns: Readonly<Record<Sign, string>> = { dance: boots, toss: over, throw: flung, kick: kicked, bloom: flower, leap: sheep, water: drops }

export const card: MissionCard = {
  id: 'moka',
  group: 'farm',
  order: 62,
  parts: 2,
  title: names.whole,
  line: tasks[0],
  onward: tasks[3],
  site: 'Brekka',
  car: 'massey',
  rolls: false,
  // Rain on the roof, and then it clears up: only the sky of High can do that. Below it the sun shines from the beginning.
  light: 'rain',
  lightBelow: 'day',
  winter: false,
  picture: () => `<path d="M6 62h60" stroke="#6f7c5a" stroke-width="6"/><path d="M10 59V32h52v27z" fill="#fbfaf4"/><path d="M6 34L36 12l30 22z" fill="#3f8a5a"/><path d="M26 59V38h20v21z" fill="#3a2c1c"/><path d="M26 59l5-9h10l5 9z" fill="#e2cd9c"/><path d="M44 57q1-9 9-9 4-5 9-1 7 1 6 11z" fill="#7a4f28"/><path d="M53 48l4-5M61 47l4-4" stroke="#d9b45a" stroke-width="2.4"/><path d="M20 63L31 36" stroke="#2f66c4" stroke-width="3.4" stroke-linecap="round"/><path d="M15 66l4-9 6 3-3 8z" fill="#aab4ba"/>`,
  later: 2,
  load: () => import('./play'),
}
