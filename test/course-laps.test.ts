import test from 'node:test'
import { courseCard } from '../src/course-cards'
import { courseGenerations } from '../src/family-circuits'
import { racingTracks } from '../src/tracks'
import { assertLap, type LapBand } from './course-harness'

// G3 on today's cards, grandfathered at their own measured values: lap one
// in seconds, and how far, in m/s, the speed plans brake under the 28 m/s
// jump floor within 120 m of a landing. A circuit racing a v5 card is
// covered by its own test/course-<id>.test.ts.
const v4Bands: Readonly<Record<string, LapBand>> = {
  brekka: {lapOne: 87.87},
  astun: {lapOne: 79.63, planSlack: 5.3},
  saebol: {lapOne: 85.35},
  hraun: {lapOne: 84.07},
  vonarland: {lapOne: 85.81},
  'saebol-1': {lapOne: 83.9, planSlack: 2.6},
  alfadalur: {lapOne: 91.07, planSlack: 5.1},
  'saebol-3': {lapOne: 88.58, planSlack: 10.1},
  villingadalur: {lapOne: 90.45, planSlack: 2.2},
  hals: {lapOne: 91.06, planSlack: 10.4},
  airport: {lapOne: 86.5, planSlack: 9.5},
}

for (const track of racingTracks) {
  if (courseCard(track) !== courseGenerations[track.id].v4) continue
  test(track.name + ' v4: twelve cars finish a lap with the accelerator held (G3)', () => {
    assertLap(track, v4Bands[track.id])
  })
}
