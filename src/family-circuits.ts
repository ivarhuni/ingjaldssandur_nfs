import type { CourseCard } from './course-cards'
import * as brekka from './course-brekka'
import * as astun from './course-astun'
import * as saebol from './course-saebol'
import * as hraun from './course-hraun'
import * as vonarland from './course-vonarland'
import * as saebol1 from './course-saebol-1'
import * as alfadalur from './course-alfadalur'
import * as saebol3 from './course-saebol-3'
import * as villingadalur from './course-villingadalur'
import * as hals from './course-hals'
import * as airport from './course-airport'

// Fictional closed courses that share the launch and approach of each
// valley route, then turn back within sight of home. Each card file keeps
// every layout generation; this switch picks the one that is raced.
const shippedGeneration = 4 as 4 | 5

// A dev switch races the long layouts before the flip: the
// SANDUR_COURSES=5 environment variable under Node (tests and scripts),
// or ?courses=5 on the Vite dev server. Release builds ignore both. A
// circuit without a v5 card keeps racing v4.
function devGeneration(): 4 | 5 | undefined {
  if (import.meta.env?.PROD) return undefined
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  let value = env?.SANDUR_COURSES
  if (value === undefined && import.meta.env?.DEV && typeof location !== 'undefined')
    value = new URLSearchParams(location.search).get('courses') ?? undefined
  return value === '4' || value === '5' ? Number(value) as 4 | 5 : undefined
}

export const courseGeneration: 4 | 5 = devGeneration() ?? shippedGeneration

export interface CardFile { readonly v4: CourseCard, readonly v5?: CourseCard }
// Every generation of every circuit, raced or not, for the course rules.
export const courseGenerations: Readonly<Record<string, CardFile>> = {
  brekka,
  astun,
  saebol,
  hraun,
  vonarland,
  'saebol-1': saebol1,
  alfadalur,
  'saebol-3': saebol3,
  villingadalur,
  hals,
  airport,
}

export const circuitCards: Readonly<Record<string, CourseCard>> = Object.fromEntries(
  Object.entries(courseGenerations).map(([id, file]) => [id, courseGeneration === 5 && file.v5 ? file.v5 : file.v4]))

// The geometry of each circuit, read by the track builder.
export const familyCircuits = circuitCards
