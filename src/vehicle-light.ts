import type { SpotLight, Vector3 } from 'three'
import { MathUtils, Color, Vector3 as V3 } from 'three'
import { lampBlockers, lampKinds, lampNumber, nightColour, setLamp, type LampKind } from './lamp-light'
import type { SkyLight } from './sky'
import { makeTrackFrame } from './tracks'
import type { Car, Racer, Track, Vehicle } from './types'

// Local offsets per metre of travel, shared with light scattered in the air.
export const dip = .059, spread = .014

/** How strong the lamps are against the light that is left of the day. */
export const lampPower: Readonly<Record<SkyLight, number>> = { day: 0, sunset: .5, rain: .75, aurora: 1 }

/** Lamps as the year of the car has them. */
const kinds: Partial<Record<Car['id'], LampKind>> = {
  volvo: 'halogen', lancer: 'halogen', legacy01: 'halogen', legacy03: 'halogen', corolla: 'halogen', rover: 'halogen', toggi: 'halogen',
  massey: 'work', 'massey-rally': 'work', 'massey-rod': 'work', 'massey-super': 'work', 'massey-max': 'work', motorbike: 'bike',
}
export const lampKind = (id: Car['id']): LampKind => kinds[id] ?? 'led'
export const lampLight: Readonly<Record<LampKind, number>> = { led: 0xecf7ff, halogen: 0xffe9cc, work: 0xffdd9c, bike: 0xffe9cc }

// Before Three updates matrixWorld, the suspension and the car already have
// their final poses. Use them for every receiver, including a hidden bonnet.
export function lensCentre(out: Vector3, car: Vehicle, pair: Vehicle['lamps']['front'], side = 0) {
  const { root, lamps: { frame } } = car
  return out.set(side*pair[0], pair[1], pair[2])
    .applyQuaternion(frame.quaternion).add(frame.position)
    .applyQuaternion(root.quaternion).add(root.position)
}

const middle = new V3(), right = new V3(), up = new V3(), ahead = new V3(), place = new V3(), tone = new Color()
const turned = (out: Vector3, car: Vehicle) => out.applyQuaternion(car.lamps.frame.quaternion).applyQuaternion(car.root.quaternion)

// The edge of a dipped beam falls this much for each metre ahead (lampPattern), and should lie on the road at this distance.
const edge = .0145
export const levelAt = 45

/** Main beam from 0 to 1, the vehicles that may stand in the light, and the road levelAt metres ahead. */
export function aimHeadlights(beams: readonly [SpotLight, SpotLight], car: Vehicle, main = 0, others: readonly Vehicle[] = [], road?: Vector3) {
  const { lamps: { front, kind = 'led' } } = car
  tone.setHex(lampLight[kind])
  for (let i=0;i<2;i++) {
    const beam = beams[i], side = 2*i-1
    lensCentre(beam.position, car, front, side)
    // Light the direction the car is pointing, even on a slide or a crest.
    // The visibility of the next corner must not turn the lamps ahead of time.
    turned(beam.target.position.set(side*spread, -dip, -1), car)
      .multiplyScalar(14).add(beam.position)
    beam.color.copy(tone)
  }
  const power = beams[0].intensity
  lensCentre(middle, car, front)
  turned(right.set(1, 0, 0), car)
  turned(up.set(0, 1, 0), car)
  turned(ahead.set(0, 0, -1), car)
  if (road) {
    // Lamps level themselves: over a crest or under a nose that dives the edge would cut the road off a few metres ahead.
    place.copy(road).sub(middle)
    const run = place.dot(ahead), tilt = run > 9 ? MathUtils.clamp(place.dot(up) / run + edge, -.16, .24) : 0
    place.copy(ahead)
    ahead.addScaledVector(up, tilt).normalize()
    up.addScaledVector(place, -tilt).normalize()
  }
  setLamp(0, middle.x, middle.y, middle.z, front[0])
  setLamp(1, right.x, right.y, right.z, lampKinds[kind])
  setLamp(2, up.x, up.y, up.z, power > 0 ? 1 : 0)
  setLamp(3, ahead.x, ahead.y, ahead.z, power > 0 ? main : 0)
  setLamp(6, tone.r, tone.g, tone.b, 1020 * power)
  // The nearest bodies ahead throw a shadow down the road.
  let n = 0
  if (power > 0) for (const other of others) {
    if (n === lampBlockers) break
    if (other === car || !other.root.visible) continue
    const { front: nose, rear: tail, halfWidth } = other.lamps
    lensCentre(place, other, tail).sub(middle)
    const x = place.dot(right), y = place.dot(up), z = place.dot(ahead)
    if (z < .8 || z > 70 || Math.abs(x) > 1.5 + z * .8) continue
    const half = (tail[2] - nose[2]) / 2 + .15
    turned(place.set(0, 0, -1), other)
    const along = Math.abs(place.dot(ahead)), across = Math.sqrt(1 - Math.min(1, along * along))
    const run = half * along + halfWidth * across, wide = halfWidth * along + half * across
    // Lamps sit at half the height of a body, on a tractor as on a car.
    setLamp(8 + 2*n, x + place.dot(right) * half, y, z + place.dot(ahead) * half, wide)
    setLamp(9 + 2*n, run, y + tail[1] * .85, y - tail[1] + .17, MathUtils.smoothstep(70 - z, 0, 25))
    n++
  }
  for (; n < lampBlockers; n++) setLamp(9 + 2*n, 0, 0, 0, 0)
}

/** The main beam comes on where the road runs straight and nobody is ahead to be blinded. */
export class MainBeam {
  level = 0
  /** The road ahead, for the lamps to level on. */
  readonly road = new V3()
  private readonly frame = makeTrackFrame()
  reset() { this.level = 0 }
  update(dt: number, track: Track, own: Racer, racers: readonly Racer[]) {
    this.road.copy(track.at(own.distance + levelAt, this.frame).position)
    if (!(dt > 0)) return this.level
    let clear = MathUtils.smoothstep(own.speed, 14, 22)
    for (const run of [35, 75, 115]) clear *= 1 - MathUtils.smoothstep(Math.abs(track.at(own.distance + run, this.frame).curvature), .003, .009)
    for (const other of racers) {
      const gap = other.distance - own.distance
      if (other !== own && gap > -3 && gap < 170) clear *= MathUtils.smoothstep(gap, 110, 170)
    }
    // Quick to dip, slower to come back.
    this.level += (clear - this.level) * (1 - Math.exp(-dt * (clear < this.level ? 9 : 2.4)))
    return this.level
  }
}

/** For this picture only that much of them: a lens that looks into the lamps would burn the road white. */
export const shadeHeadlights = (share: number) => setLamp(6, lampNumber(6, 0), lampNumber(6, 1), lampNumber(6, 2), lampNumber(6, 3) * share)

/** Eyes lose colour by moonlight. 1 is as much as they ever do. */
export const setNight = (light?: SkyLight) => setLamp(5, 0, light === 'aurora' ? nightColour : 0, 0, 150)

/** No headlamps: a menu, a film without a car, a race that is over. */
export function headlightsOff() {
  setLamp(2, 0, 1, 0, 0)
  setLamp(3, 0, 0, -1, 0)
  setLamp(4, 0, 0, 0, 0)
  setNight()
}
