// The new ground and the new impacts, in the shipping mixer.
import { groundSpec, surfaceIndex, surfaceNames } from '../../../src/ground-specs'
import { Ground } from '../../../src/ground-worklet.js'
import type { ImpactKind, ImpactPosition } from '../../../src/impact-kit'
import { raceStunts } from '../../../src/race-stunts'
import { drive, type DriveOptions, type Kernels, type Kit, type Loose, type Scene, type Scenes } from '../scene'

// The same hit twenty times, two seconds apart.
const hits = (kind: ImpactKind, position: ImpactPosition, surface = 'gravel', intensity = 1, seconds = 2): Scene => ({seconds, takes: 20, strip: true,
  expect: {takesBelow: .8, truePeak: -1}, play: async (kit: Kit) => {
    const game = await kit.game(), s = game.studio
    let next = .2
    kit.run(t => { if (t >= next) { next += seconds; s.impact(s.booms, t, kind, intensity, position, surface) } })
  }})

const cruise = (race: Loose, speed: number) => {
  const p = race.player
  p.speed = speed
  p.distance += speed / 60
  race.throttle = .5; race.rpm = 2200 + 60 * speed; race.gear = 4
}
const mix = (seconds: number, options: DriveOptions, frame: (race: Loose, t: number, game: Loose) => void): Scene =>
  ({seconds, play: async kit => { await drive(kit, {rivals: false, ...options}, frame) }})

export const scenes: Scenes = {
  ...Object.fromEntries((['fence', 'steel', 'hay', 'tyre', 'snow', 'water'] as const).map(material => ['hit-' + material, hits('crash', {material})])),
  ...Object.fromEntries((['runway', 'snow', 'grass', 'water', 'deck'] as const).map(surface => ['land-' + surface, hits('landing', {}, surface, .8)])),
  'hit-far-boom': hits('boom', {distance: 60, pan: -.5}, 'gravel', 1, 4),
  // Held on the rail for two seconds, then off it.
  'scrape-steel': mix(4, {course: 'airport', stem: 'ground'}, (race, t) => {
    const p = race.player, held = t > 1 && t < 3
    cruise(race, 30)
    p.lateral = held ? p.limit : p.limit - 1.5
    p.steer = held ? .5 : 0
    race.impact = held ? .25 : 0; race.impactKind = 'steel'; race.impactSide = 1
  }),
  // Gravel, over the verge, through the ford of Brekka and out again.
  'ride-ford': mix(7, {stem: 'ground', festival: true}, (race, t) => {
    const ford = raceStunts(race.track).fords[0], p = race.player
    if (t < .02) p.distance = ford.start - 70
    cruise(race, 22)
    race.grass = t > 1 && t < 2 ? .6 : 0
    p.lateral = t > 1 && t < 2 ? p.limit - .3 : 0
  }),
  // Onto the steel plates of the great ring, and onto the boards of a wall ride.
  'ride-steel': mix(6, {stem: 'ground'}, (race, t) => {
    if (t < .02) race.player.distance = 996 + 40
    cruise(race, 32)
  }),
  'ride-boards': mix(6, {stem: 'ground', festival: true}, (race, t) => {
    const p = race.player
    if (t < .02) p.distance = 2245 - 40
    cruise(race, 32)
    p.lateral = -p.limit + 1.2
  }),
  // A slide in the icy wheel tracks, then out onto the packed crown.
  'ride-ice': mix(5, {stem: 'ground', winter: true}, (race, t) => {
    cruise(race, 20)
    const p = race.player, bend = Math.max(-1, Math.min(1, race.track.at(p.distance).curvature * 65))
    p.lateral = 1.3 * bend + (t < 3 ? 2.7 : 0)
    race.drifting = t > 1 && t < 4
    p.sideSpeed = race.drifting ? 3 : 0
    p.steer = race.drifting ? .5 : 0
  }),
  // The bodies answering the road at 20 m/s on gravel.
  'knocks-rover': mix(12, {car: 'rover', stem: 'ground'}, race => cruise(race, 20)),
  'knocks-massey': mix(12, {car: 'massey', stem: 'ground'}, race => cruise(race, 20)),
  'knocks-volvo': mix(12, {car: 'volvo', stem: 'ground'}, race => { cruise(race, 20); race.rpm = 2200 }),
}

// Two surfaces at once, sliding, is the dearest the kernel gets.
const kernel = (names: readonly [string, string], more = {}) => (rate: number) => {
  const unit = new Ground(rate, groundSpec), [left, right] = names.map(n => surfaceIndex[n as typeof surfaceNames[number]])
  const state = {speed: 25, front: 2, rear: 4, load: .5, left, right, wet: 0, shelter: 0, gust: 0, lean: 0, contact: 1, steer: .4, scrape: 0, side: 0, rub: 0, ...more}
  return (l: Float32Array, r: Float32Array) => unit.render(l, r, state)
}
export const kernels: Kernels = {
  'ground-gravel': kernel(['gravel', 'gravel']), 'ground-ford-grass': kernel(['ford', 'grass']),
  'ground-asphalt-scrape': kernel(['asphalt', 'asphalt'], {scrape: .6}),
}
