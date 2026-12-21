import { airstrip, runwayBlend } from './airstrip'
import { extraRoom } from './open-verges'
import { fordDepth } from './race-ford-depth'
import { raceStunts } from './race-stunts'
import { rearFootprints } from './rear-footprints'
import type { Racer, Track } from './types'

type Tyres = Pick<Racer, 'car' | 'distance' | 'lateral' | 'yaw' | 'speed'> & {
  sideSpeed: number
  filmLeft?: number
  filmRight?: number
}

// Each rear tyre paints its own side. Integrate by metres rolled, independent
// of picture rate, the number of cameras and discontinuities from a recovery.
export function collectVergeFilm(track: Track, car: Tyres, metres: number) {
  if (metres <= 0) return
  const { distance, lateral, yaw } = car
  const [axle, half, tread] = rearFootprints[car.car.id]
  const sn = Math.sin(yaw), cs = Math.cos(yaw)
  const x = lateral - axle * sn
  const rear = distance - axle * cs
  const strip = track.id === 'airport' ? runwayBlend(track, (rear % track.length + track.length) % track.length) : 0
  const edge = track.width / 2 + (airstrip.width - track.width) / 2 * strip
  const out = Math.abs(x) + half + tread / 2 > edge && extraRoom(track, rear, x < 0 ? -1 : 1) > 0
  if (!out && !car.filmLeft && !car.filmRight) return

  const { jumps, loops, fords } = raceStunts(track)
  const station = (distance % track.length + track.length) % track.length
  for (const p of jumps) if (station >= p.start && station <= p.end) return
  for (const p of loops) if (station >= p.start && station <= p.end) return
  const slip = Math.min(1, Math.abs(car.sideSpeed - car.speed * sn) / 8)
  function tyre(offset: number, load = 0) {
    const across = x + offset * cs
    const water = fords.length ? fordDepth(track, rear - offset * sn, across) : 0
    if (water > 0) return load * Math.exp(-metres * water / 14)
    const contact = out ? Math.min(1, Math.max(0, .5 + (Math.abs(across) - edge) / tread)) : 0
    if (contact) return 1 - (1 - load) * Math.exp(-metres * contact * (1 + .6 * slip) / 11)
    const fade = load * Math.exp(-metres / 460)
    return fade < .001 ? 0 : fade
  }
  car.filmLeft = tyre(-half, car.filmLeft)
  car.filmRight = tyre(half, car.filmRight)
}
