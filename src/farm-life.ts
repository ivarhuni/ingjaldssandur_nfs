import { stand, type Thing } from './farm-things'
import { chimneySmoke } from './farm-smoke'
import { farmsModelled, standFarm } from './farm-stand'
import { bale } from './farm-props'
import type { Frame } from './farm-kit'
import type { Track } from './types'

// What the people at the other farms leave about, and the grass that nobody
// cuts along their walls. Places are in the frame of each building (metres,
// the front at +z), so they are the same on every route.
const degree = Math.PI / 180
type Free = (p: Frame, radius: number) => boolean
type Place = readonly [id: string, x: number, z: number, yaw: number, more?: Partial<Thing> & { y?: number, summer?: boolean }]
/** Doors and ramps where no grass grows: a wall, from, to along it. */
type Gap = readonly [wall: 0 | 1 | 2 | 3, from: number, to: number]
interface Farm { things?: readonly Place[], gaps?: readonly Gap[], smoke?: readonly [x: number, y: number, z: number, strength: number], bales?: readonly [x: number, z: number, yaw: number, across: number] }

// Walls: 0 front (+z), 1 right (+x), 2 back, 3 left. Along a wall one counts to the right of who looks at it.
const farms: Record<string, Farm> = {
  // The yard at Brekka has a file of its own (farm-brekka.ts).
  brekka: { gaps: [[3, 1.4, 3.3], [1, .6, 2.5], [2, -3.1, 3.4]] },
  'brekka-garage': { gaps: [[0, -2.6, 2.6], [1, -4.6, -2.1], [3, 4.4, 9]] },
  'brekka-sheepFront': { gaps: [[0, -5, 5], [3, 10.4, 12.2], [1, -13, 13]] },
  'brekka-sheepBack': { gaps: [[0, -5, 5], [3, -13, 13]] },
  // An elderly pair with a garden, and fish and lamb in the smoke house.
  hraun: { smoke: [2.59, 6.68, -3.58, 1], gaps: [[3, -4.4, -2.1]], things: [
    ['bench', 1.25, 7.43, 0, { lean: false }], ['pots', 4.95, 7.52, 0, { summer: true }], ['boots', -6.55, -2.72, -90, { y: 1.26, lean: false }],
    ['washing', 9.6, -1.5, 90, { summer: true, lean: false }], ['barrow', -8.6, 1.4, 130], ['kennel', -8.2, -7.2, -60]] },
  'barn-hraun': { gaps: [[0, -2, 2], [1, -10.6, -8.8], [1, 8.8, 10.6], [3, -10.6, -8.8], [3, 8.8, 10.6]], bales: [-13.2, -5, 0, 4], things: [
    ['tank', -11.9, 3.5, -90, { lean: false }], ['sacks', -4.2, 11.7, 0], ['feeder', -19, 15, 20], ['tools', 3.4, 10.72, 0, { lean: false }]] },
  'shed-tarred': { gaps: [[0, -1.1, 1.1]], things: [['barrel', 2.05, 3.25, 0, { lean: false }], ['tyres', -3.1, 1.2, -90]] },
  'shed-smoke': { smoke: [0, 4.5, -1.7, 1.25], gaps: [[0, -.8, .8]], things: [] },
  // Gummi mends the machines of the whole valley.
  astun: { smoke: [-.8, 7.15, -2.67, 1], gaps: [[3, -3, -.8]], things: [
    ['bench', 0, 5.83, 0, { lean: false }], ['boots', -5.3, -1.32, -90, { y: .54, lean: false }], ['pots', -4.95, -4.2, -90, { summer: true }], ['bicycle', -5.5, .75, -92, { summer: true }]] },
  'barn-astun': { gaps: [[0, -2, 2]], things: [
    ['tyres', 3.3, 8.0, 0], ['barrel', -2.75, 7.95, 0, { lean: false }], ['barrel', -3.4, 8.05, 70, { lean: false, tone: .8 }], ['barrel', -3.05, 8.6, 200, { lean: false, tone: 1.3 }],
    ['tools', -2.1, 7.6, 0, { lean: false }], ['trailer', -8.2, 2, 8], ['rake', 8.4, -4.6, 96], ['tyres', 5.0, -1, 90]] },
  // The sea gives the wood here.
  saebol: { gaps: [[3, -6.3, -4]], things: [
    ['boots', -5.7, -4.5, -90, { y: .235, lean: false }], ['bench', -5.33, -3.42, -90, { lean: false }], ['driftwood', -9.5, 12.5, 75], ['washing', -13, 2, 0, { summer: true, lean: false }]] },
  'barn-zinc': { gaps: [[2, -5, 5.2], [1, -8, -5], [0, 5.6, 7.6]], bales: [-10.4, 2, 0, 4], things: [
    ['tank', 9.2, 1, 90, { lean: false }], ['trailer', -12, -14, 5], ['sacks', 3.9, -17.9, 180]] },
  'barn-zinc-yard': { gaps: [[0, -4.1, 2.1]], things: [['tyres', 4.1, 5.2, 0], ['barrel', 5.2, 5.2, 0, { lean: false }]] },
  south: { smoke: [1.31, 7.35, -2.67, .8], gaps: [[0, -6, 6], [3, -7, 7], [2, -6, 6]], things: [
    ['pots', -6.35, 5.9, -90, { y: .36, lean: false, summer: true }], ['bicycle', 6.55, -4.4, 88, { summer: true }], ['ball', 8.6, 5.5, 0, { summer: true }]] },
  'shed-south': { gaps: [[0, -10.4, 10.4], [2, -.8, .8]], things: [['trailer', 14, 2, 4], ['barrel', -11.0, 8.6, 0, { lean: false }], ['barrel', -11.1, 7.9, 100, { lean: false, tone: 1.25 }]] },
  'shed-south-low': { gaps: [[0, -5, 5]], bales: [8.4, -3, 0, 4], things: [['tyres', 6.05, 9.05, 0]] },
  west: { gaps: [[1, -3.6, -1.9], [3, -2.1, -.5]], things: [
    ['boots', 7.15, 2.1, 90, { y: .23, lean: false }], ['bench', 6.78, -1.85, 90, { lean: false }], ['pots', 6.95, 5.9, 90, { summer: true }], ['washing', 12.5, -7, 78, { summer: true, lean: false }]] },
  'barn-west': { gaps: [[0, -4.5, 4.5], [2, -6.6, -5]], things: [['barrow', 5.6, 9.2, 200]] },
  // Vorblóm's hall: someone has come early to put the coffee on.
  vonarland: { gaps: [[0, -1.3, 1.3]], things: [['bicycle', -2.4, 6.75, 4, { summer: true }], ['bench', 2.1, 6.33, 0, { lean: false }]] },
}

export const farmPlaces = farms

/** Furnishes one building. `free` says whether a place is clear of the road and of water. */
export function farmLife(p: Frame, id: string, w: number, d: number, free: Free) {
  const farm = farms[id]
  if (!farm || !farmsModelled()) return
  const { winter, light } = p.kit, yard = id + ' yard'
  for (const [thing, x, z, yaw, { y, summer, ...more } = {}] of farm.things ?? []) {
    if (summer && winter) continue
    const q = y === undefined ? p.ground(x, z, yaw * degree) : p.at(x, y, z, yaw * degree)
    if (free(q, .4)) stand(yard, { p: q, id: thing, lean: true, ...more, ...thing === 'washing' && light !== 'rain' ? { groups: ['clothes'] } : {} })
  }
  // Long grass along the foot of the walls, thinner in the winter.
  const sides = [[w, d / 2, 0], [d, w / 2, 90], [w, d / 2, 180], [d, w / 2, -90]] as const
  sides.forEach(([length, out, turn], wall) => {
    const face = p.at(0, 0, 0, turn * degree), n = Math.floor(length / 1.9)
    for (let i = 0; i < n; i++) {
      const x = ((i + .5) / n - .5) * length, chance = Math.abs(Math.sin(i * 7.13 + wall * 3.7 + w)) 
      if (chance < (winter ? .55 : .14) || farm.gaps?.some(([side, a, b]) => side === wall && x > a - .9 && x < b + .9)) continue
      const q = face.ground(x, out + .02)
      if (Math.abs(q.origin.y - p.origin.y) < 1.6 && free(q, .3)) stand(yard, { p: q, id: 'weeds', size: [1, .55 + .7 * Math.abs(Math.sin(i * 3.3 + wall)), .8 + .5 * chance], tone: winter ? 1 : .85 + .25 * chance })
    }
  })
  if (farm.bales) {
    const [x, z, yaw, across] = farm.bales
    const row = Array.from({ length: across }, (_, k) => p.ground(x, z + 1.47 * k, (90 + yaw + 4 * Math.sin(k * 5 + w)) * degree))
    const floor = Math.max(...row.map(q => q.origin.y)) - .06
    if (floor - Math.min(...row.map(q => q.origin.y)) < .7 && row.every(q => free(q, 1))) {
      for (const [level, n] of [[0, across], [1, across - 1]]) for (let k = 0; k < n; k++) {
        const q = level ? p.at(x, 0, z + 1.47 * (k + .5), (90 + yaw + 5 * Math.sin(k * 7 + w)) * degree) : row[k]
        q.origin.y = floor + level * 1.19
        if (level) q.kit.bales.push(q)
        else bale(q)
      }
    }
  }
  if (farm.smoke) {
    const [x, y, z, strength] = farm.smoke
    chimneySmoke(p.at(x, y, z), strength)
  }
}

/** The wall of an old home field, long since grown over, in the frame of its farm. It stands on the grass beside the hayfields (hay-plots.ts): nobody mows through a wall. */
export const homeWalls: Record<string, readonly (readonly [number, number])[]> = {
  brekka: [[-21, -42], [-18.5, -30], [-20, -10]],
  hraun: [[-14, -27], [-34, -12.5], [-37, 14]],
  astun: [[26, 27], [44, 25.5], [64, 23]],
  vonarland: [[-25, -24], [-31, 2], [-25, 24]],
  west: [[22, -34], [29, -8], [27, 3]],
}
const pieces = ['ruin-a', 'ruin-b', 'ruin-c'] as const
export function homeField(p: Frame, id: string, clear: Free) {
  const line = homeWalls[id]
  if (!line || !farmsModelled()) return
  let k = 0, rest = 0
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax)
    for (let s = rest; s < length; s += 1.5, k++) {
      rest = s + 1.5 - length
      // It has gone altogether in some places.
      if (Math.sin(k * .37 + id.length) > .72) continue
      const bow = Math.sin(k * .29) * .7, q = p.ground(ax + (bx - ax) * s / length + bow, az + (bz - az) * s / length, yaw + .14 * Math.sin(k * 1.9))
      if (clear(q, 1)) stand('home field ' + id, { p: q, id: pieces[(k * 7 + (k >> 2)) % 3], lean: true, size: [1.06, .74 + .24 * Math.sin(k * .8), 1] })
    }
  }
}

/** Walls of a farm that is no more, a metre and a half at a time. False when there is no model of them. */
export function fallenWalls(p: Frame, w: number, d: number, height: number) {
  let done = false
  const sides = [[w, d / 2, 0], [d, w / 2, 90], [w, d / 2, 180], [d, w / 2, -90]] as const
  sides.forEach(([length, out, turn], wall) => {
    const face = p.at(0, 0, 0, turn * degree), n = Math.round(length / 1.45)
    for (let i = 0; i < n; i++) {
      const x = ((i + .5) / n - .5) * length, k = i + wall * 11
      // The door was in the middle of the front.
      if (!wall && Math.abs(x) < 1) continue
      const q = face.ground(x, out, .1 * Math.sin(k * 2.3))
      done = stand('ruin ' + Math.round(p.origin.x), { p: q, id: pieces[height > 1 ? Math.abs(Math.sin(k * 1.7)) > .7 ? 1 : 0 : 1 + k % 2], lean: true, size: [1.34, height * (.84 + .13 * Math.sin(k * .55) + .05 * Math.sin(k * 2.1)), 1.1] }) || done
      if (!done) return
    }
  })
  return done
}

/** The letter box, and the platform where the milk was fetched, beside the road nearest to a farm. */
export function roadPost(track: Track, home: Frame, roadside: (distance: number, offset: number) => Frame, verge: number, clear: Free, taken: (p: Frame, radius: number) => void, milk: boolean) {
  const { x, z } = home.origin
  let best = 130, at = 0, side = 1
  for (let d = 0; d < track.length; d += 5) {
    const { position, right } = track.at(d), away = Math.hypot(position.x - x, position.z - z)
    if (away < best) { best = away; at = d; side = (x - position.x) * right.x + (z - position.z) * right.z > 0 ? 1 : -1 }
  }
  if (best === 130) return
  // The first free place on either hand of the shortest way.
  for (const shift of [9, -11, 17, -19, 26, -28, 36, -38]) {
    const box = roadside(at + shift, side * (verge + 1.5)), can = roadside(at + shift + 3.4, side * (verge + 2.1))
    if (!clear(box, .5) || milk && !clear(can, 1.1)) continue
    // The door of the box looks at the road.
    const turn = side > 0 ? -Math.PI / 2 : Math.PI / 2
    stand('road post ' + Math.round(x), { p: box.at(0, 0, 0, turn), id: 'postbox' })
    taken(box, .5)
    if (milk) { stand('road post ' + Math.round(x), { p: can.at(0, 0, 0, turn), id: 'churns' }); taken(can, 1.2) }
    return
  }
}

// Above the beach west of the river mouth at Sæból. The place is ours.
const landing = [66.05891, -23.70822] as const
/** The boat house, its doors to the sea, and the boat on the rollers in front of it. */
export function boatHouse(track: Track, at: (x: number, z: number, yaw: number) => Frame, fits: (p: Frame) => boolean) {
  const p = at((landing[1] - track.lon) * 45400, (track.lat - landing[0]) * 111500, Math.PI - .2)
  if (!farmsModelled() || !fits(p) || !standFarm(p, 'naust')) return false
  p.shade(8.4, 10.6)
  stand('boat house', { p: p.ground(.3, 7.3, .05), id: 'boat', lean: true })
  stand('boat house', { p: p.ground(5.2, 4.4, 1.2), id: 'driftwood', lean: true })
  stand('boat house', { p: p.ground(-3.6, 5.1, .3), id: 'barrel', tone: 1.2 })
  for (const [x, z, yaw] of [[-3.7, -2.5, -90], [-3.7, .4, -90], [3.7, -2.2, 90], [3.7, .9, 90], [-1.4, -4.7, 180], [1.2, -4.7, 180]]) stand('boat house', { p: p.ground(x, z, yaw * degree), id: 'weeds', tone: 1.1 })
  return true
}
