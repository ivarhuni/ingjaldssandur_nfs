import * as T from 'three'
import { hasTallCab } from '../cars'
import { focusNext, type Focus } from '../focus'
import type { SceneState } from '../replay'
import type { VehicleModel } from '../types'
import type { Director, Pan } from './director'

// The photographer. The moment stands still and somebody flies round in it
// with a real camera: a lens from 24 to 200 mm, an aperture, a shutter that may
// stay open while the lens swings along with a car. Nothing here knows about
// buttons, screens or files.

/** Millimetres, on a picture 24 mm tall. */
export const lenses = [24, 28, 35, 50, 70, 85, 105, 135, 200] as const
/** How far the iris is open. The first one is a pinhole: everything is sharp. */
export const stops = [16, 5.6, 2.8, 2, 1.4] as const
/** Seconds the shutter stays open. */
export const shutters = [0, 1 / 500, 1 / 200, 1 / 80, 1 / 30] as const
/** Degrees the horizon leans. */
export const leans = [-30, -20, -10, 0, 10, 20, 30] as const

const degrees = 180 / Math.PI
/** Degrees from the top of the picture to the bottom. */
export const angleOf = (millimetres: number) => 2 * Math.atan(12 / millimetres) * degrees

export type Hands = {
  /** -1 to 1: to the right, and forwards. */
  x: number, y: number
  /** Up. */
  lift: number
  /** The lens to the right, and up. */
  turn: number, tip: number
  /** The same, in radians at once: a mouse. */
  drag?: readonly [number, number]
}
export const still: Hands = { x: 0, y: 0, lift: 0, turn: 0, tip: 0 }

/** A place to stand. car: the machine it is about. */
export type Shot = { name: string, eye: T.Vector3, aim: T.Vector3, lens: number, stop: number, shutter: number, car?: number }

// Round a car that looks along -z: which side is up to the sun.
type Round = { eye: readonly [number, number, number], aim: readonly [number, number, number], lens: number, stop: number, shutter: number }
const rounds: readonly Round[] = [
  // The whole machine, from the front.
  { eye: [3.5, .56, -5.7], aim: [0, 0, 0], lens: 40, stop: 2.8, shutter: 1 / 500 },
  // At the wheel, wide.
  { eye: [2.05, .1, -3.3], aim: [.1, .02, .2], lens: 24, stop: 5.6, shutter: 1 / 500 },
  // From far beside the road, with the lens swinging along.
  { eye: [21, .5, -4], aim: [0, .1, -.4], lens: 135, stop: 2.8, shutter: 1 / 80 },
  // Behind it, with everything it drives towards.
  { eye: [-2.3, .75, 6.3], aim: [.5, .35, -7], lens: 28, stop: 5.6, shutter: 1 / 500 },
  // From the air.
  { eye: [5.5, 8.5, 9.5], aim: [0, -.4, -2.6], lens: 35, stop: 5.6, shutter: 1 / 500 },
]
export const carShots = rounds.length

const { clamp } = T.MathUtils
const nearestAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const mm = (from: number, to: number, u: number) => from * (to / from) ** u

export type PhotoPlace = {
  state: SceneState
  /** Whose picture it is first. */
  own: number
  /** The ground anywhere. */
  height(x: number, z: number): number
  /** Towards the light. */
  sun: T.Vector3
  /** Whoever put the machines somewhere else than on the road. */
  pose?(cars: readonly VehicleModel[]): void
}

export class PhotoFlight implements Director {
  readonly everyone = true
  readonly shutter = 0
  readonly focus = new T.Vector3()
  reach = 30
  readonly eye = new T.Vector3()
  yaw = 0
  pitch = 0
  /** Where the lens goes. What is in the picture follows softly. */
  private want = { lens: 40, lean: 0 }
  private lens_ = 40
  private lean_ = 0
  stop = 2
  exposure = 1
  /** The car the ready pictures are of. */
  star: number
  /** The car the lens is on, or undefined: then it is on the land. */
  subject?: number
  /** Metres to what is sharp. */
  sharp = 8
  private sharpWant = 8
  /** Something in the picture is another than before. */
  changed = true
  private readonly speed = new T.Vector3()
  private cars: readonly VehicleModel[] = []
  private ready = false
  private first: Shot | number = 0
  private travel?: { from: T.Vector3, to: T.Vector3, aim: T.Vector3, toAim: T.Vector3, /** Round what. */ about?: T.Vector3, lens: number, toLens: number, u: number }
  private readonly forward = new T.Vector3()
  private readonly side = new T.Vector3()
  private readonly one = new T.Vector3()
  private readonly two = new T.Vector3()
  private readonly turnOf = new T.Euler(0, 0, 0, 'YXZ')
  private readonly before = new T.Quaternion()
  private readonly half = new T.Quaternion()

  constructor(private readonly place: PhotoPlace) { this.star = place.own }
  set sun(to: T.Vector3) { this.place.sun = to }
  /** How far the focus is from where it goes, as a share. */
  get sharpness() { return this.sharpWant / this.sharp - 1 }

  get lens() { return this.want.lens }
  set lens(value: number) { this.want.lens = clamp(value, lenses[0], lenses[lenses.length - 1]); this.changed = true }
  get lean() { return this.want.lean }
  set lean(value: number) { this.want.lean = clamp(value, -45, 45); this.changed = true }
  get station() { return this.place.state.racers[this.subject ?? this.place.own].distance }
  get flying() { return this.speed.lengthSq() > .02 || !!this.travel }

  /** The middle of a car, where a lens looks at it. */
  heart(car: number, out: T.Vector3) {
    const { root } = this.cars[car]
    return out.set(0, hasTallCab(this.place.state.racers[car].car) ? 1.19 : .78, 0).applyMatrix4(root.matrixWorld)
  }

  pose(cars: readonly VehicleModel[]) {
    this.cars = cars
    this.place.pose?.(cars)
    for (const { root } of cars) root.updateMatrixWorld()
    if (!this.ready) {
      this.ready = true
      this.stand(typeof this.first === 'number' ? this.round(this.first) : this.first)
    }
    // The lens may fly through anybody; nobody fills it from the inside.
    cars.forEach(({ root }, i) => {
      const r = this.place.state.racers[i], at = root.worldToLocal(this.one.copy(this.eye)), tall = hasTallCab(r.car)
      if (Math.abs(at.x) < r.halfWidth + .12 && Math.abs(at.z) < r.halfLength + .1 && at.y > -.2 && at.y < (tall ? 2.9 : 1.6)) root.visible = false
    })
  }

  /** One of the ready pictures of a car. Its light comes from the side the lens is on. */
  private round(k: number, car = this.star): Shot {
    const { root } = this.cars[car], { eye, aim, lens, stop, shutter } = rounds[k], { racers } = this.place.state, tall = hasTallCab(racers[car].car), size = tall ? 1.34 : 1
    const heart = this.heart(car, new T.Vector3()), lit = this.one.set(1, 0, 0).transformDirection(root.matrixWorld).dot(this.place.sun) > 0 ? 1 : -1
    const turn = (v: readonly number[], side: number) => this.two.set(v[0] * side * size, v[1] * (tall ? 1.5 : 1), v[2] * size).applyQuaternion(root.quaternion)
    // Upside down in a ring the road is over it: a camera has to come from the other side of the road.
    const flat = this.one.set(0, 1, 0).applyQuaternion(root.quaternion).y > .5
    const turned = new T.Vector3()
    const from = (side: number, round = 0) => {
      const c = Math.cos(round), s = Math.sin(round)
      turned.set(eye[0] * c + eye[2] * s, eye[1], eye[2] * c - eye[0] * s)
      const at = heart.clone().add(turn(turned.toArray(), side))
      if (flat) at.y = Math.max(at.y, this.floor(at.x, at.z))
      return at
    }
    // How much of the picture somebody else takes: whoever is nearer to the lens than the car, and in its way.
    const half = angleOf(lens) / degrees * .8
    const hidden = (at: T.Vector3) => racers.reduce((sum, r, i) => {
      if (i === car || !this.cars[i]) return sum
      const other = this.heart(i, this.one).sub(at), away = other.length(), big = hasTallCab(r.car) ? 2.5 : 1.9
      if (away > at.distanceTo(heart) + 1.5) return sum
      const off = other.angleTo(this.two.copy(heart).sub(at)), size = Math.atan(big / Math.max(.6, away - .8))
      return sum + Math.max(0, half + size - off) * (off < size ? 2 : 1)
    }, 0)
    // The best light first; a little further round before the shady side.
    let best = from(lit), least = hidden(best)
    for (const [side, round] of [[lit, .3], [lit, -.35], [-lit, 0], [lit, .6], [-lit, .35], [-lit, -.35], [lit, -.7], [-lit, .7]] as const) {
      if (least < .02) break
      const at = from(side, round), covered = hidden(at) + .03
      if (covered < least) [best, least] = [at, covered]
    }
    return { name: '', eye: best, aim: heart.clone().add(turn(aim, best.clone().sub(heart).dot(this.one.set(1, 0, 0).transformDirection(root.matrixWorld)) > 0 ? 1 : -1)), lens, stop, shutter, car }
  }

  /** The next picture of the star. */
  show(k: number) {
    if (this.ready) this.go(this.round(k))
    else this.first = k
  }
  // Be there, now.
  private stand(shot: Shot) {
    this.travel = undefined
    this.speed.set(0, 0, 0)
    this.eye.copy(shot.eye)
    ;[this.yaw, this.pitch] = this.towards(shot.aim)
    this.lens_ = this.want.lens = shot.lens
    this.set(shot)
    this.look()
    this.sharp = this.sharpWant
    this.changed = true
  }
  private set(shot: Shot) {
    this.lean_ = this.want.lean = 0
    this.stop = Math.max(0, stops.indexOf(shot.stop as typeof stops[number]))
    this.exposure = Math.max(0, shutters.indexOf(shot.shutter as typeof shutters[number]))
  }
  /** Fly there when it is near, otherwise be there. */
  go(shot: Shot) {
    if (!this.ready) { this.first = shot; return }
    if (shot.eye.distanceTo(this.eye) > 45) return this.stand(shot)
    const from = this.eye.clone(), lens = this.lens_, aim = this.forward.set(0, 0, -1).applyEuler(this.turnOf.set(this.pitch, this.yaw, 0)).multiplyScalar(Math.min(this.sharp + 1, 30)).add(from)
    this.speed.set(0, 0, 0)
    this.want.lens = shot.lens
    this.set(shot)
    this.travel = { from, to: shot.eye.clone(), aim: aim.clone(), toAim: shot.aim.clone(), about: shot.car === undefined ? undefined : this.heart(shot.car, new T.Vector3()), lens, toLens: shot.lens, u: 0 }
    this.changed = true
  }
  private towards(point: T.Vector3): [number, number] {
    const d = this.one.copy(point).sub(this.eye)
    return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]
  }
  /** The lowest a lens may be here. */
  private floor(x: number, z: number) { return this.place.height(x, z) + .22 }

  /** One frame of flying. */
  step(dt: number, hands: Hands = still) {
    this.changed = false
    if (!this.ready) { this.changed = true; return }
    const { eye, speed, forward, side } = this, busy = Math.abs(hands.x) + Math.abs(hands.y) + Math.abs(hands.lift) + Math.abs(hands.turn) + Math.abs(hands.tip) > 0 || !!hands.drag
    if (this.travel) {
      const t = this.travel
      t.u = busy ? 1 : Math.min(1, t.u + dt / .7)
      const u = t.u * t.u * t.u * (t.u * (t.u * 6 - 15) + 10)
      if (t.about) {
        // Round the machine, never through it.
        const a = this.one.copy(t.from).sub(t.about), b = this.two.copy(t.to).sub(t.about), long = mm(a.length(), b.length(), u)
        this.before.setFromUnitVectors(a.normalize(), b.normalize())
        eye.copy(a).applyQuaternion(this.half.identity().slerp(this.before, u)).multiplyScalar(long).add(t.about)
      } else eye.lerpVectors(t.from, t.to, u)
      this.lens_ = mm(t.lens, t.toLens, u)
      eye.y = Math.max(eye.y, Math.min(this.floor(eye.x, eye.z), t.u < 1 ? Infinity : t.to.y))
      ;[this.yaw, this.pitch] = this.towards(this.two.lerpVectors(t.aim, t.toAim, u))
      if (t.u >= 1) this.travel = undefined
      this.changed = true
    } else {
      const far = this.subject !== undefined ? eye.distanceTo(this.heart(this.subject, this.one)) : clamp(this.sharpWant, 6, 60)
      // Slow and exact beside a car, fast over the valley.
      const pace = clamp(.75 * far, 1.6, 42)
      forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
      side.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
      const to = this.one.set(0, hands.lift * .8, 0).addScaledVector(forward, hands.y).addScaledVector(side, hands.x).multiplyScalar(pace)
      // Forwards goes where the lens looks.
      to.y += hands.y * pace * Math.sin(this.pitch) * .9
      speed.lerp(to, -Math.expm1(-7 * dt))
      if (!busy && speed.lengthSq() < .0025) speed.set(0, 0, 0)
      const turning = Math.abs(hands.turn) + Math.abs(hands.tip) > 0 || !!hands.drag
      if (speed.lengthSq() > 0) {
        // Whoever flies past a car keeps it where it was in the picture.
        const hold = this.subject !== undefined && !turning && far < 60 ? this.subject : undefined
        const [yaw, pitch] = hold === undefined ? [0, 0] : this.towards(this.heart(hold, this.two))
        eye.addScaledVector(speed, dt)
        this.bounds()
        if (hold !== undefined) {
          const [now, up] = this.towards(this.heart(hold, this.two))
          this.yaw += nearestAngle(now - yaw)
          this.pitch += up - pitch
        }
        this.changed = true
      }
      if (turning) {
        const rate = 1.75 * (angleOf(this.lens_) / 40) ** .85
        this.yaw -= hands.turn * rate * dt + (hands.drag?.[0] ?? 0)
        this.pitch += hands.tip * rate * .8 * dt - (hands.drag?.[1] ?? 0)
        this.changed = true
      }
      this.pitch = clamp(this.pitch, -1.45, 1.45)
    }
    const near = -Math.expm1(-11 * dt)
    if (Math.abs(this.want.lens - this.lens_) > .05 && !this.travel) { this.lens_ = mm(this.lens_, this.want.lens, near); this.changed = true }
    if (Math.abs(this.want.lean - this.lean_) > .02) { this.lean_ += (this.want.lean - this.lean_) * near; this.changed = true }
    if (this.changed) this.look()
    if (Math.abs(this.sharpWant / this.sharp - 1) > .002) {
      this.sharp = mm(this.sharp, this.sharpWant, -Math.expm1(-9 * dt))
      this.changed = true
    }
  }

  // Not into the ground, not out of the valley.
  private bounds() {
    const { eye, place } = this, home = this.two.copy(this.cars[place.own].root.position), dx = eye.x - home.x, dz = eye.z - home.z, away = Math.hypot(dx, dz)
    if (away > 1500) { eye.x = home.x + dx / away * 1500; eye.z = home.z + dz / away * 1500 }
    const low = this.floor(eye.x, eye.z)
    eye.y = clamp(eye.y, low, Math.max(low, home.y) + 260)
  }

  // What the lens is on: the car nearest the middle, or the land there.
  private look() {
    const { place, eye } = this, half = angleOf(this.lens_) / degrees / 2
    this.turnOf.set(this.pitch, this.yaw, 0)
    this.forward.set(0, 0, -1).applyEuler(this.turnOf)
    let best = Infinity, on: number | undefined
    this.cars.forEach((car, i) => {
      if (!car.root.visible && i !== place.own) return
      const to = this.heart(i, this.one).sub(eye), away = to.length(), off = to.angleTo(this.forward), size = Math.atan(1.6 / Math.max(1.6, away))
      // A little further from the middle for the one it has been on, and for whoever plays.
      if (away > 170 || off > half * 1.25 + size) return
      const score = off - size * .8 - (i === this.subject ? .12 * half : 0) - (i === place.own ? .1 * half : 0) + away * .0004
      if (score < best) [best, on] = [score, i]
    })
    this.subject = on
    if (on !== undefined) {
      this.sharpWant = Math.max(.7, this.heart(on, this.focus).distanceTo(eye) - .3)
      this.reach = clamp(eye.distanceTo(this.focus) * .8, 26, 90)
      return
    }
    let away = 420
    for (let d = 2; d < 420; d *= 1.09) {
      this.one.copy(eye).addScaledVector(this.forward, d)
      if (place.height(this.one.x, this.one.z) > this.one.y) { away = d; break }
    }
    this.sharpWant = away
    this.focus.copy(eye).addScaledVector(this.forward, Math.min(away, 90))
    this.reach = clamp(away * .7, 26, 112)
  }

  /** Where the car the lens is on lies in the picture: middle and half size, in heights of the picture from its middle. */
  frame(cam: T.PerspectiveCamera) {
    if (this.subject === undefined || !this.cars[this.subject]) return
    const { root } = this.cars[this.subject], r = this.place.state.racers[this.subject], tall = hasTallCab(r.car) ? 2.75 : 1.5
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const x of [-r.halfWidth, r.halfWidth]) for (const y of [.02, tall]) for (const z of [-r.halfLength, r.halfLength]) {
      const p = this.one.set(x, y, z).applyMatrix4(root.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
      if (p.z > -.2) return
      p.applyMatrix4(cam.projectionMatrix)
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
    }
    return { x: (x0 + x1) / 4 * cam.aspect, y: -(y0 + y1) / 4, w: (x1 - x0) / 4 * cam.aspect, h: (y1 - y0) / 4 }
  }

  /** What this lens leaves soft. Nothing with a pinhole. */
  get depth(): Focus | undefined {
    if (!this.stop) return
    // A real lens: the width of a disc is F²/(N·h) times the difference of 1/distance.
    const long = this.lens_ / 1000
    return { at: this.sharp, deep: this.subject === undefined ? this.sharp * .3 : 1.5, lens: 1.5 * long * long / (stops[this.stop] * .024) }
  }

  aim(cam: T.PerspectiveCamera) {
    cam.position.copy(this.eye)
    cam.up.set(0, 1, 0)
    cam.quaternion.setFromEuler(this.turnOf.set(this.pitch, this.yaw, -this.lean_ / degrees))
    cam.fov = angleOf(this.lens_)
    focusNext(this.depth)
  }

  /** How everything moves while the shutter is open. */
  get pan(): Pan | undefined {
    const seconds = shutters[this.exposure], { subject } = this
    if (!seconds) return
    const swing = (cam: T.PerspectiveCamera, out: T.Matrix4) => {
      out.copy(cam.matrixWorld)
      if (subject === undefined) return out
      // Close by it rides along; from further away it turns after the car.
      const by = this.moves(subject, this.two).multiplyScalar(seconds), heart = this.heart(subject, this.one), ride = 1 - T.MathUtils.smoothstep(heart.distanceTo(cam.position), 9, 16)
      const now = heart.clone().sub(cam.position), was = now.clone().addScaledVector(by, -(1 - ride))
      this.before.setFromUnitVectors(now.normalize(), was.normalize()).multiply(cam.quaternion)
      return out.compose(cam.position.clone().addScaledVector(by, -ride), this.before, cam.scale)
    }
    return { seconds, was: swing, moves: (car, out) => this.moves(car, out) }
  }
  // Metres a second, the way the road goes under it.
  private moves(car: number, out: T.Vector3) {
    const r = this.place.state.racers[car], { root } = this.cars[car], twist = r.yaw + (r.attitude ?? 0), c = Math.cos(twist), s = Math.sin(twist), across = r.sideSpeed ?? 0
    return out.set(across * c - r.speed * s, 0, -r.speed * c - across * s).applyQuaternion(root.quaternion)
  }
}
