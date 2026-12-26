import type { Object3D, SpotLight, Vector3 } from 'three'
import { MathUtils, Color, Vector3 as V3 } from 'three'
import { coneShape, lampBlockers, lampKinds, lampNumber, nightColour, setLamp, tailSlot, type LampKind } from './lamp-light'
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
  return hung(out.set(side*pair[0], pair[1], pair[2]), car.root, car.lamps.frame)
}
function hung(out: Vector3, root: Object3D, frame: Object3D) {
  // A quad's body hangs in a frame that hangs in another, a trailer's bed in its drawbar.
  for (let part: Object3D | null = frame; part && part !== root; part = part.parent) out.applyQuaternion(part.quaternion).add(part.position)
  return out.applyQuaternion(root.quaternion).add(root.position)
}

const middle = new V3(), right = new V3(), up = new V3(), ahead = new V3(), place = new V3(), behind = new V3(), tone = new Color()
function turned(out: Vector3, { root, lamps }: Vehicle, frame: Object3D = lamps.frame) {
  for (let part: Object3D | null = frame; part && part !== root; part = part.parent) out.applyQuaternion(part.quaternion)
  return out.applyQuaternion(root.quaternion)
}

/** The tail lamps that are seen from behind: middle of the pair, which way they look and half the distance between them. Behind a trailer they are the trailer's. */
export function tailOf(at: Vector3, way: Vector3, car: Vehicle) {
  const { frame, rear, tow } = car.lamps, pair = tow?.rear ?? rear, body = tow?.frame ?? frame
  hung(at.set(0, pair[1], pair[2]), car.root, body)
  turned(way.set(0, 0, 1), car, body)
  return pair[0]
}

/** The lamps of a race level themselves on the road this far ahead, the cone of a mission on the ground so near. */
export const levelAt = 45, coneLies = 15

// How bright one cone is where it is best. The eye, and the picture, stop down over
// snow: there it is less, so that the snow in the cone keeps its folds.
export const coneStrength = { ground: 5.5, snow: 2 } as const
let stopped: number = coneStrength.ground, told = 0
/** The ground of the valley that is about to be driven. What comes back puts the ground before it back, unless another valley has been opened since. */
export function lampsOver(winter: boolean) {
  const before = stopped, mine = ++told
  stopped = winter ? coneStrength.snow : coneStrength.ground
  return () => { if (mine === told) stopped = before }
}
/** Light that a lamp of the map gives beside our own, on the same ground. */
export const lampStop = () => stopped

/** The machine whose lamps burn now. Its own pair is not drawn into the map (lamp-field.ts). */
export let lampOwner: Vehicle | undefined

export type Shine = {
  /** Against the light that is left of the day (lampPower). */
  power: number
  /** The main beam of a race, 0 to 1. */
  main?: number
  /** Vehicles that may stand in the light. */
  others?: readonly Vehicle[]
  /** The road some way ahead: the cone lies along it and not along the car. */
  road?: Vector3
  /** Metres. */
  long?: number
  /** In a race the cone has a soft skirt, 0 to 1. */
  skirt?: number
}

/** Aim the lamps of this machine: the one cone, and the red behind it. Every material reads it (lamp-light.ts). */
export function aimLamps(car: Vehicle, { power, main = 0, others = [], road, long = coneShape.long, skirt = 0 }: Shine) {
  const { lamps: { front, tow, kind = 'led', emission } } = car
  lampOwner = car
  tone.setHex(lampLight[kind])
  lensCentre(middle, car, front)
  turned(right.set(1, 0, 0), car)
  turned(up.set(0, 1, 0), car)
  turned(ahead.set(0, 0, -1), car)
  if (road) level(road, front[1])
  setLamp(0, middle.x, middle.y, middle.z, front[0])
  setLamp(1, right.x, right.y, right.z, lampKinds[kind])
  setLamp(2, up.x, up.y, up.z, power > 0 ? 1 + skirt : 0)
  setLamp(3, ahead.x, ahead.y, ahead.z, power > 0 ? main : 0)
  setLamp(5, lampNumber(5, 0), lampNumber(5, 1), long, 150)
  setLamp(6, tone.r, tone.g, tone.b, stopped * power)
  // Where the map is drawn it brings the tail lamps of everybody (lamp-field.ts).
  const half = tailOf(place, behind, car)
  // Level with the ground like the cone. A trailer stands on its own piece of it.
  if (!tow) behind.copy(ahead).negate()
  setLamp(tailSlot, behind.x, behind.y, behind.z, half)
  setLamp(7, place.x, place.y, place.z, power > 0 ? stopped * power * (.055 * (1 + Math.min(0, emission.x)) + .16 * Math.max(0, emission.x)) : 0)
  shadeBehind(car, power > 0 ? others : [])
}

/** One lamp that belongs to no car: a bicycle's. */
export function aimLamp(at: Vector3, way: Vector3, colour: number, power: number, road?: Vector3, high = 0) {
  lampOwner = undefined
  tone.setHex(colour)
  middle.copy(at)
  ahead.copy(way).normalize()
  right.set(-ahead.z, 0, ahead.x).normalize()
  up.crossVectors(right, ahead)
  if (road) level(road, high)
  setLamp(0, middle.x, middle.y, middle.z, .04)
  setLamp(1, right.x, right.y, right.z, lampKinds.bike)
  setLamp(2, up.x, up.y, up.z, power > 0 ? 1 : 0)
  setLamp(3, ahead.x, ahead.y, ahead.z, 0)
  setLamp(5, lampNumber(5, 0), lampNumber(5, 1), coneShape.long, 150)
  setLamp(6, tone.r, tone.g, tone.b, stopped * power)
  setLamp(7, 0, 0, 0, 0)
  setLamp(9, 0, 0, 0, 0)
}

/** The search lamp under a helicopter, for as long as it burns instead of the headlamps: near a wide soft one, far a narrow one that is seen by the light of evening. It lights what it points at, and nothing hangs in the air. */
export function aimSearch(from: Vector3, to: Vector3, near: number, far: number, power: number) {
  lampOwner = undefined
  tone.setHex(0xfff1b8)
  ahead.subVectors(to, from).normalize()
  // Straight down there is no side that is right by itself.
  right.set(-ahead.z, 0, ahead.x)
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
  up.crossVectors(right.normalize(), ahead)
  setLamp(0, from.x, from.y, from.z, .12)
  setLamp(1, right.x, right.y, right.z, lampKinds.search)
  setLamp(2, up.x, up.y, up.z, near)
  setLamp(3, ahead.x, ahead.y, ahead.z, far)
  setLamp(6, tone.r, tone.g, tone.b, power)
  setLamp(7, 0, 0, 0, 0)
  for (let n = 0; n < lampBlockers; n++) setLamp(9 + 2*n, 0, 0, 0, 0)
}

/** Lamps level themselves: over a crest or under a nose that dives the cone would leave the road a few metres ahead. */
function level(road: Vector3, high: number) {
  place.copy(road).sub(middle)
  const run = place.dot(ahead), tilt = run > 9 ? MathUtils.clamp((place.dot(up) + high) / run, -.16, .24) : 0
  place.copy(ahead)
  ahead.addScaledVector(up, tilt).normalize()
  up.addScaledVector(place, -tilt).normalize()
}

/** Main beam from 0 to 1, the vehicles that may stand in the light, and the road levelAt metres ahead. The two spot lights of the scene go with the lamps. */
export function aimHeadlights(beams: readonly [SpotLight, SpotLight], car: Vehicle, main = 0, others: readonly Vehicle[] = [], road?: Vector3, long?: number, skirt?: number) {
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
  aimLamps(car, { power: beams[0].intensity, main, others, road, long, skirt })
}

/** The nearest bodies ahead throw a shadow down the road. */
function shadeBehind(car: Vehicle, others: readonly Vehicle[]) {
  let n = 0
  for (const other of others) {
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
    // Dipped is dark: nobody works out the far beam for a light that no eye sees.
    if (clear === 0 && this.level < 1e-6) this.level = 0
    return this.level
  }
}

/** For this picture only that much of them: a lens that looks into the lamps would burn the road white. */
export const shadeHeadlights = (share: number) => setLamp(6, lampNumber(6, 0), lampNumber(6, 1), lampNumber(6, 2), lampNumber(6, 3) * share)

/** Eyes lose colour by moonlight. 1 is as much as they ever do. */
export const setNight = (light?: SkyLight) => setLamp(5, 0, light === 'aurora' ? nightColour : 0, coneShape.long, 150)

/** The driver's own lamps are dark, and the night is as it was. */
export function lampsOff() {
  setLamp(2, 0, 1, 0, 0)
  setLamp(3, 0, 0, -1, 0)
  setLamp(7, 0, 0, 0, 0)
  lampOwner = undefined
}

/** No headlamps: a menu, a film without a car, a race that is over. */
export function headlightsOff() {
  lampsOff()
  setLamp(4, 0, 0, 0, 0)
  setNight()
}
