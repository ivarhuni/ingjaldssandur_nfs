import { onGravel } from './road-kind'
import { raceStunts } from './race-stunts'
import type { Racer, Track } from './types'

// How dirty a car is at a given place in its race. Everything here follows
// from the metres it has driven, never from the clock or the last picture, so
// a retry, a slow replay and a skipped frame all find the same car.

/** The film a dry gravel road leaves: 0 clean, 1 as thick as it gets. The grid is behind zero and the first few metres stay clean. */
export function dustLoad(distance: number) {
  const gravel = Math.max(0, distance - 20)
  return gravel / (gravel + 1200)
}

/** 1 in the water of a ford, and then less and less until the road has covered the last of it. */
export function fordWash(track: Track, distance: number) {
  let wash = 0
  for (const { start, end } of raceStunts(track).fords) {
    const since = ((distance - start) % track.length + track.length) % track.length
    // Not the ford of a lap that was never driven.
    if (distance - since < 0) continue
    wash = Math.max(wash, since < end - start ? since / (end - start) : Math.exp((end - start - since) / 700))
  }
  return wash
}

type Mover = Pick<Racer, 'distance' | 'lateral' | 'speed'>
/** The dust of whoever drives in front hangs in the air: it thins out over some forty metres and off to the side. */
export function dustOf(ahead: Mover, distance: number, lateral: number) {
  const gap = ahead.distance - distance
  if (gap < 4 || gap > 45 || ahead.speed < 6) return 0
  const beside = Math.abs(ahead.lateral - lateral) / (1.6 + .05 * gap)
  return beside < 1 ? (1 - gap / 45) * (1 - beside * beside) : 0
}

/** Adds up the metres a driver has spent in the dust of others and on the verge. Cosmetic: nothing that drives reads it. */
export function gatherDust(track: Track, racers: readonly Mover[], car: Mover & { wake?: number }, metres: number) {
  if (!(metres > 0)) return
  let share = Math.abs(car.lateral) > track.width / 2 ? 1 : 0
  for (const other of racers) if (other !== car) share = Math.max(share, dustOf(other, car.distance, car.lateral))
  if (share > 0) car.wake = (car.wake ?? 0) + metres * share
}

const lattice = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
/** A value from 0 to 1 that wanders with x, the same every time. */
export function wander(x: number, seed: number) {
  const i = Math.floor(x), f = x - i, a = lattice(i + 57 * seed), b = lattice(i + 1 + 57 * seed)
  return a + (b - a) * f * f * (3 - 2 * f)
}

/** The snow a car stood in on the grid: it slides and blows off within the first half kilometre. */
export function roofSnow(distance: number, seat: number) {
  const t = Math.min(1, Math.max(0, (distance - 15) / 430))
  return (seat === 0 ? 1 : .55 + .45 * lattice(seat + 3.7)) * (1 - t * t * (3 - 2 * t))
}

export interface Dirt { dust: number, left: number, right: number, tail: number }
/** What lies on a car now. Seats other than the player's have had a rougher or an easier way here. */
export function dirtOf(track: Track, { distance, wake = 0, filmLeft = 0, filmRight = 0 }: Pick<Racer, 'distance'> & { wake?: number, filmLeft?: number, filmRight?: number },
  seat: number, into: Dirt): Dirt {
  if (!onGravel(track)) {
    into.dust = into.left = into.right = into.tail = 0
    return into
  }
  const own = seat === 0, way = Math.max(0, distance - 20), wash = fordWash(track, distance)
  into.dust = dustLoad(distance + 1.4 * wake + (own ? 0 : way * (.9 * lattice(seat + .5) - .25))) * (1 - .62 * wash)
  if (own) {
    into.left = filmLeft
    into.right = filmRight
  } else {
    // They cut a corner now and then.
    const muddy = Math.min(1, way / 900) * (1 - .8 * wash)
    into.left = muddy * Math.max(0, 1.5 * wander(distance / 850, seat) - .72)
    into.right = muddy * Math.max(0, 1.5 * wander(distance / 850, seat + 31) - .72)
  }
  into.tail = Math.max(into.left, into.right)
  return into
}
