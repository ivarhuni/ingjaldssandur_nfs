import { airstrip } from './airstrip'
import type { BedId } from './ambience-beds'
import type { Creature } from './creature-voices'
import { parcels } from './farm-parcels'
import type { SkyLight } from './sky'
import type { terrainFor } from './terrain-height'

// What each corner of the valley sounds like, by light and weather. Numbers are
// dB against the level of the scene, so the whole table can be read as a mix.

export type Place = 'shore' | 'river' | 'farm' | 'heath' | 'strip' | 'town'
export type Hour = SkyLight | 'winter'
export const places: readonly Place[] = ['shore', 'river', 'farm', 'heath', 'strip', 'town']

// Winter keeps its own sound in any light; rain does not fall in it.
export const hourOf = (light: SkyLight, raining: boolean, winter: boolean): Hour => winter ? 'winter' : raining ? 'rain' : light

export interface Guest {
  who: Creature
  db: number                              // at six metres
  every: readonly [number, number]        // seconds between two calls
  from: readonly [number, number]         // metres away
  up: readonly [number, number]           // metres over the ground
  indoors?: true                          // heard through a byre wall
}
export interface Mood { beds: Readonly<Partial<Record<BedId, number>>>; guests: readonly Guest[] }

const guest = (who: Creature, db: number, every: readonly [number, number], from: readonly [number, number], up: readonly [number, number] = [0, 1], indoors?: true): Guest =>
  ({who, db, every, from, up, ...(indoors && {indoors})})
// One far sheep now and then, and nothing else calls. The bell of the lead sheep went
// too: four strikes of 1240 Hz a second for a whole mission are one held note, and that
// was the siren that stayed when all others were out.
const ewe = guest('ewe', 8, [24, 60], [30, 90], [.8, .9])

export const moods: Readonly<Record<Place, Readonly<Record<Hour, Mood>>>> = {
  shore: {
    day: {beds: {surf: 0, grass: -15}, guests: []},
    sunset: {beds: {swell: -1}, guests: []},
    aurora: {beds: {surf: 1}, guests: []},
    rain: {beds: {surf: 0, snow: -9}, guests: []},
    winter: {beds: {swell: -2, ice: -5}, guests: []},
  },
  river: {
    day: {beds: {stream: 0, grass: -9}, guests: []},
    sunset: {beds: {stream: -1}, guests: []},
    aurora: {beds: {trickle: 0}, guests: []},
    rain: {beds: {stream: 4}, guests: []},
    winter: {beds: {trickle: -3}, guests: []},
  },
  farm: {
    day: {beds: {grass: 0, tractor: -11}, guests: [ewe]},
    sunset: {beds: {grass: -3, wind: -13}, guests: [ewe]},
    aurora: {beds: {wind: -9}, guests: [ewe]},
    rain: {beds: {gutters: 0, grass: -7}, guests: []},
    winter: {beds: {wind: 0, snow: -11}, guests: [guest('ewe', 8, [24, 60], [15, 60], [1, 1.5], true)]},
  },
  heath: {
    day: {beds: {wind: 0, grass: -10}, guests: []},
    sunset: {beds: {wind: -6}, guests: []},
    aurora: {beds: {wind: -15}, guests: []},
    rain: {beds: {wind: 0, snow: -8}, guests: []},
    winter: {beds: {snow: -2, wind: -3}, guests: []},
  },
  strip: {
    day: {beds: {mast: -1, grass: -5}, guests: []},
    sunset: {beds: {mast: -4, grass: -11}, guests: []},
    aurora: {beds: {wind: -11}, guests: []},
    rain: {beds: {gutters: -4, mast: -8}, guests: []},
    winter: {beds: {snow: 0, mast: -9}, guests: []},
  },
  town: {
    day: {beds: {flags: 0}, guests: []},
    sunset: {beds: {bulbs: -5, flags: -11}, guests: []},
    aurora: {beds: {neon: -3, flags: -14}, guests: []},
    rain: {beds: {gutters: 0}, guests: []},
    winter: {beds: {wind: -5, bulbs: -11, snow: -14}, guests: []},
  },
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
type Land = Pick<ReturnType<typeof terrainFor>, 'track' | 'shoreline' | 'riverDistance' | 'stripOffset' | 'runway' | 'height'>
export interface Around {
  weight: Record<Place, number>
  // Where the sound of a place comes from, as a point on the ground.
  from: Record<Place, {x: number; z: number; metres: number}>
  // Two walls or more close by: a yard that answers.
  walls: number
}
export function nowhere(): Around {
  const here = () => ({x: 0, z: 0, metres: 0})
  return {weight: {shore: 0, river: 0, farm: 0, heath: 0, strip: 0, town: 0},
    from: {shore: here(), river: here(), farm: here(), heath: here(), strip: here(), town: here()}, walls: 0}
}

const houses = parcels.filter(([kind]) => kind !== 'cellar' && kind !== 'walls' && kind !== 'footing')

// Which places reach an ear at (x, y, z), and from where. up is its height over
// the ground: from the air one hears more of the valley and less of each part.
export function survey(land: Land, x: number, z: number, up: number, town: boolean, out = nowhere()) {
  const {weight, from} = out, {track} = land
  const lift = Math.max(0, up - 8), high = 1 / (1 + (lift / 130) ** 2)
  // The sea is a line. Its loudest point is straight across from the ear.
  const gap = z - land.shoreline(x)
  from.shore = {x, z: land.shoreline(x), metres: Math.hypot(Math.max(0, gap), lift)}
  weight.shore = clamp(1 - (from.shore.metres - 60) / 520) ** 2

  const water = land.riverDistance(x, z)
  // The nearest bank lies where the distance falls fastest.
  const step = 5, east = land.riverDistance(x + step, z) - land.riverDistance(x - step, z)
  const south = land.riverDistance(x, z + step) - land.riverDistance(x, z - step), slope = Math.hypot(east, south) || 1
  from.river = {x: x - water * east / slope, z: z - water * south / slope, metres: Math.hypot(water, lift)}
  weight.river = clamp(1 - (from.river.metres - 9) / 95) ** 2

  let closest = Infinity, walls = 0
  from.farm = {x, z, metres: 0}
  for (const [, lat, lon] of houses) {
    const hx = (lon - track.lon) * 45400, hz = (track.lat - lat) * 111500, metres = Math.hypot(hx - x, hz - z)
    if (metres < 75) walls += clamp((75 - metres) / 30)
    if (metres < closest) { closest = metres; from.farm = {x: hx, z: hz, metres} }
  }
  out.walls = town ? 2 : up < 12 ? walls : 0

  // Sandsheiði begins where the last field ends.
  const ground = land.height(x, z), heath = clamp((ground - 70) / 110)
  const strip = clamp(1 - (land.stripOffset(x, z) - 10) / 85)
  const pole = land.runway.at(airstrip.start + 63, 22)
  from.strip = {...pole, metres: Math.hypot(pole.x - x, pole.z - z, lift)}
  weight.strip = town ? 0 : strip * high
  weight.heath = town ? 0 : Math.max(heath, clamp(lift / 60)) * (1 - .6 * strip)
  from.heath = {x, z, metres: 0}
  weight.farm = town ? 0 : (1 - heath) * (1 - .75 * strip) * high * (.55 + .45 * clamp(1 - (closest - 60) / 260))
  weight.town = town ? 1 : 0
  from.town = {x, z, metres: 0}
  if (town) { weight.shore *= .25; weight.river *= .25 }
  return out
}
