import * as T from 'three'
import { hasTallCab } from '../cars'
import type { Race } from '../race'
import { snapshot, type SceneState } from '../replay'
import { raceRows } from '../race-rows'
import { coursePieces } from '../set-piece-director'
import { makeTrackFrame } from '../tracks'
import type { Track, VehicleModel } from '../types'
import { ease, makePose, mix, put, sway, type Height, type Pose } from './camera-moves'
import type { Director } from './director'
import type { Burst, Paint } from './fireworks'
import { podiumSpot, type PodiumSpot } from './podium-spot'
import { steps } from './podium-trailer'
import type { ShowArt } from './show-art'

// After the line. The race is over and its times are written down; everything
// here is a picture: the crossing once more, slowly, low along the wheels under
// the first fireworks, a burn-out in a ring of headlights, and the three first
// machines on the trailer. The podium stays alive behind the results.

export type FinalePlace = {
  race: Race
  /** The cars people drive here, whoever crossed last first. */
  own: readonly number[]
  height: Height
  sun: T.Vector3
  art: ShowArt
  spot?: PodiumSpot
}
export type FinaleScene = 'line' | 'wheel' | 'spin' | 'podium'
export type FinaleCue = 'line' | 'snap' | 'shell' | 'open' | 'spin' | 'podium' | 'paper'
/** Metres between two noses that are worth a photograph. */
export const nose = 3.2

/** Racers by place: whoever is home first, then whoever is furthest. */
export function placed(racers: readonly { readonly finished: number | null, readonly distance: number }[]) {
  return racers.map((_, i) => i).sort((a, b) => (racers[a].finished ?? Infinity) - (racers[b].finished ?? Infinity) || racers[b].distance - racers[a].distance || a - b)
}

/** Straight, level and empty road near the line, wide enough to turn round on. */
export function spinSpot(track: Track) {
  const frame = makeTrackFrame(), pieces = coursePieces(track), rows = raceRows(track)
  let best = 120, least = Infinity
  for (let s = 95; s < 420; s += 5) {
    if (pieces.some(p => s > p.start - 32 && s < p.start + p.span + 32)) continue
    track.at(s, frame)
    const cost = Math.abs(frame.curvature) * 90 + Math.abs(frame.forward.y) * 8 + s * .0016 + (rows.some(r => Math.abs(r.distance - s) < 24) ? 1.5 : 0)
    if (cost < least) [best, least] = [s, cost]
  }
  return best
}

/** Seconds the podium has the picture for itself. Then the results come. */
export const alone = 4.4
const lengths: Record<FinaleScene, number> = { line: 2.1, wheel: 2.2, spin: 3.2, podium: Infinity }
const order: readonly FinaleScene[] = ['line', 'wheel', 'spin', 'podium']
const paints: readonly Paint[] = ['red', 'gold', 'blue', 'white', 'green', 'pink']

export class Finale implements Director {
  readonly focus = new T.Vector3()
  reach = 34
  station = 0
  shutter = 1 / 60
  readonly everyone = true
  readonly bare = true
  readonly state: SceneState
  readonly places: readonly number[]
  scene: FinaleScene = 'line'
  /** What there is to hear since the last frame. */
  readonly cues: FinaleCue[] = []
  /** 0 to 1: how far the results have pushed the podium to the right. */
  panel = 0
  showing = false
  /** This is the first picture of another place. */
  moved = false
  private at = 0
  private elapsed = 0
  private clock = -.75
  private lastShell = 0
  private volley = 0
  private readonly start: SceneState
  private readonly pose_: Pose = makePose()
  private readonly frame = makeTrackFrame()
  private readonly spot: PodiumSpot
  private readonly ring: number
  private readonly along: T.Vector3
  private cars: readonly VehicleModel[] = []
  private blinking = 0
  /** How bright each car's headlights were. */
  private readonly lamps: number[] = []
  private readonly goal: number
  private smoke = 0
  /** Whoever came over the line nose by nose with the person: the picture is taken from the line itself. */
  readonly tight?: readonly [first: number, then: number]
  /** When the first of the two touched the line, on the clock of this scene, and how long the picture has stood still. */
  private readonly touch: number = 0
  private stood = 0
  /** How fast this scene runs. */
  rate = 1
  /** Over the roofs of the two, in shares of the picture, once it has been taken. */
  readonly marks: { x: number, y: number, place: number }[] = []

  constructor(private readonly place: FinalePlace) {
    const { race } = place, { track } = race
    this.places = placed(race.racers)
    this.state = snapshot(race)
    this.start = snapshot(race)
    this.state.impact = 0
    this.goal = track.length * track.laps
    this.spot = place.spot ?? podiumSpot(track, place.height, place.sun)
    this.ring = spinSpot(track)
    this.along = new T.Vector3()
    const { racers } = this.start, me = racers[this.lead]
    let near: number | undefined
    racers.forEach((r, i) => {
      const gap = Math.abs(r.distance - me.distance)
      if (i !== this.lead && r.speed > 12 && gap < nose && gap < Math.abs((racers[near ?? -1]?.distance ?? Infinity) - me.distance)) near = i
    })
    if (near !== undefined && me.speed > 12) {
      this.tight = placed(race.racers).indexOf(near) < placed(race.racers).indexOf(this.lead) ? [near, this.lead] : [this.lead, near]
      const first = racers[this.tight[0]]
      this.touch = T.MathUtils.clamp((this.goal - first.distance) / first.speed, -.2, .02)
      this.clock = this.touch - .46
    }
  }

  /** Seconds since this scene began. */
  get seconds() { return this.at }
  private get track() { return this.place.race.track }
  private get lead() { return this.place.own[0] }

  /** Where a picture of the podium is about. */
  get heart() { return this.spot.centre.clone().setY(this.spot.centre.y + 2) }
  /** Give the cars back as they were. */
  release() { this.cars.forEach((car, i) => { if (this.lamps[i] !== undefined) car.lamps.emission.y = this.lamps[i] }) }

  /** Straight to the podium. */
  skip() {
    if (this.scene !== 'podium') this.go('podium')
  }
  private go(scene: FinaleScene) {
    this.scene = scene
    this.rate = 1
    this.marks.length = 0
    this.at = 0
    this.volley = this.lastShell = 0
    this.moved = true
    // The podium stands in clear air.
    if (scene === 'podium') this.place.art.dust.reset()
    if (scene === 'spin') this.cues.push('spin')
    if (scene === 'podium') this.cues.push('podium')
  }

  /** Move everything on by a frame, before it is drawn. */
  step(dt: number) {
    this.cues.length = 0
    this.moved = false
    this.at += dt
    this.elapsed += dt
    if (this.at >= lengths[this.scene] + (this.tight && this.scene === 'line' ? .9 : 0)) this.go(order[order.indexOf(this.scene) + 1])
    if (this.showing) this.panel = Math.min(1, this.panel + dt / 1.1)
    this[this.scene](dt)
    // Whoever was spinning at the line has landed by now.
    for (const r of this.state.racers) {
      r.reaction = null
      r.react = 0
      // Nor is he in the heath or in the air.
      r.stand = undefined
      r.air = r.heath = r.heave = r.tilt = r.climb = 0
    }
    for (const _ of this.place.art.fireworks.opened) this.cues.push('open')
    this.state.time = this.start.time + this.elapsed
    this.state.player = this.state.racers[0]
  }

  // The crossing again, from the foot of the arch.
  private line(dt: number) {
    const { state, start, lead } = this, before = this.clock
    if (this.tight) this.creep(dt)
    else {
      const near = Math.exp(-(((this.clock - .02) / .2) ** 2))
      this.clock += dt * mix(.92, .2, near)
      if (before < 0 && this.clock >= 0) this.cues.push('line')
    }
    state.racers.forEach((r, i) => {
      const from = start.racers[i]
      // On a photograph of the line it is the noses that count.
      r.distance = from.distance + from.speed * this.clock - (this.tight ? r.halfLength : 0)
      r.lateral = T.MathUtils.clamp(from.lateral + from.sideSpeed * this.clock, -this.track.width * .5 + 1, this.track.width * .5 - 1)
      r.speed = from.speed
      r.boost = i === lead && this.clock < .3
    })
    this.fly(this.clock, .02, 1.2, 1)
  }

  // Up to the line, still for half a second when the first nose touches it, and slowly on until the other one is over.
  private creep(dt: number) {
    const left = this.touch - this.clock, other = this.start.racers[this.tight![1]], late = (this.goal - other.distance) / other.speed
    if (left > 0) {
      this.rate = mix(.12, .95, ease(.02, .16, left))
      this.clock = Math.min(this.touch, this.clock + dt * this.rate)
      if (this.clock < this.touch) return
      this.cues.push('snap', 'line')
    } else if (this.stood < .62) {
      this.stood += dt
      this.rate = 0
    } else {
      this.rate = this.clock < late + .02 ? .07 : Math.min(1, this.rate + dt * 3)
      this.clock += dt * this.rate
    }
  }

  // Rolling out, everybody where they were round it.
  private wheel(dt: number) {
    const { state, start, lead } = this, u = this.at / lengths.wheel, own = start.racers[lead]
    void dt
    const speed = mix(Math.min(own.speed, 58), 21, ease(0, 1, u)), gone = own.speed * .2 + this.integral(Math.min(own.speed, 58), 21, lengths.wheel, u)
    state.racers.forEach((r, i) => {
      const from = start.racers[i], apart = from.distance - own.distance
      r.distance = own.distance + gone + (Math.abs(apart) < 7 && i !== lead ? Math.sign(apart || 1) * 7 : apart)
      r.speed = speed
      r.boost = false
      r.steer = r.yaw = 0
      r.brake = i === lead && u > .55
      r.lateral = from.lateral
    })
  }
  private integral(from: number, to: number, seconds: number, u: number) {
    // Of a smootherstep between two speeds.
    const share = u ** 6 - 3 * u ** 5 + 2.5 * u ** 4
    return seconds * (from * u + (to - from) * share)
  }

  // Round and round on the road, inside two walls of headlights.
  private spin(dt: number) {
    const { state, lead, place, places, track } = this, pair = place.own.length > 1, tall = hasTallCab(state.racers[lead].car)
    const parked = places.filter(i => !place.own.includes(i)), base = this.goal + this.ring
    parked.forEach((i, k) => {
      const r = state.racers[i], back = k % 2, lane = Math.floor(k / 2), wide = Math.min(track.width - 3, 13.6)
      r.distance = base + (back ? -1 : 1) * ((pair ? 24 : 17.5) + (lane % 2) * 1.1)
      r.lateral = (lane / Math.max(1, Math.ceil(parked.length / 2) - 1) - .5) * wide
      r.yaw = back ? 0 : Math.PI
      r.speed = r.steer = 0
      r.brake = r.boost = false
    })
    place.own.forEach((i, k) => {
      const r = state.racers[i], size = tall ? 4 : 3.3, way = k ? -1 : 1, turn = way * (2.2 + 5.1 * this.at), off = pair ? (k ? 1 : -1) * 8 : 0
      r.distance = base + off + size * Math.cos(turn)
      r.lateral = size * Math.sin(turn) * .96
      // The nose points into the ring: the back is what goes round.
      r.yaw = turn + way * (Math.PI / 2 + .62)
      r.speed = 13
      r.steer = -way * .85
      r.brake = false
      r.boost = false
    })
    state.drifting = true
    this.reek(dt)
  }
  // Dust and rubber off the back wheels.
  private reek(dt: number) {
    const { art, own } = this.place, { dust } = art
    this.smoke += dt * 46
    while (this.smoke >= 1) {
      this.smoke--
      for (const i of own) {
        const car = this.cars[i]
        if (!car) continue
        const side = dust.lot() > .5 ? 1 : -1, half = car.lamps.halfWidth * .82
        const p = this.along.set(side * half, .12, car.axles.rear + .2).applyMatrix4(car.root.matrixWorld)
        const back = this.back.set(0, 0, 1).transformDirection(car.root.matrixWorld), out = 5 + 5 * dust.lot()
        dust.puff({ x: p.x, y: p.y, z: p.z, vx: back.x * out + (dust.lot() - .5) * 2, vy: .6 + dust.lot() * 1.4, vz: back.z * out + (dust.lot() - .5) * 2,
          size: 1 + 1.1 * dust.lot(), life: .9 + 1.1 * dust.lot(), cover: .34, smoke: this.track.id === 'airport' ? .95 : .25, rise: .5 })
      }
    }
  }
  private readonly back = new T.Vector3()

  // The trailer, and everybody round it.
  private podium(dt: number) {
    const { state, places, spot, place, track } = this, { art } = place
    state.drifting = false
    const base = this.goal + spot.station
    places.forEach((i, k) => {
      const r = state.racers[i]
      r.speed = r.steer = 0
      r.brake = r.boost = false
      if (k < 3) {
        r.distance = base
        r.lateral = r.yaw = 0
        return
      }
      const n = k - 3, side = n % 2 ? 1 : -1, row = Math.floor(n / 2)
      r.distance = base + side * (15 + row * 5.4)
      r.lateral = Math.min(3.6, track.width * .22) * (row % 2 ? 1 : -1)
      r.yaw = side > 0 ? Math.PI + .3 * Math.sign(r.lateral) : -.3 * Math.sign(r.lateral)
    })
    const { root } = art.podium
    root.visible = true
    root.position.copy(spot.centre)
    root.rotation.set(0, Math.atan2(spot.facing.x, spot.facing.z), 0)
    root.updateMatrixWorld()
    if (this.at - dt <= 0 || this.at === 0) this.guns()
    for (let k = 0; k < 4; k++) {
      const x = [-6.7, 6.7, -8.9, 8.9][k], z = [2.2, 2.2, -1.5, -1.5][k]
      this.along.set(x, .3, z).applyMatrix4(root.matrixWorld)
      this.along.y = Math.max(this.along.y, place.height(this.along.x, this.along.z) + .2)
      const beat = this.at < 6 ? 1 : .35 + .65 * Math.max(0, Math.sin(this.at * .9 + (k >> 1) * 2.4))
      art.fireworks.spout(k, this.along, ease(0, .5, this.at - .12 * k) * beat)
    }
    this.fly(this.at, .25, 1.2, 4)
  }
  private guns() {
    const { art } = this.place, { root } = art.podium
    for (const side of [0, 1] as const) {
      this.along.set(side ? 6.2 : -6.2, .9, 2.8).applyMatrix4(root.matrixWorld)
      art.fireworks.paperFrom(side, this.along)
    }
    this.cues.push('paper')
  }

  /** Shells in front of the lens, one after the other: one over the line and four over the podium, and then the sky is quiet. */
  private fly(at: number, from: number, gap: number, atOnce: number) {
    if (at < from) return
    const due = Math.floor((at - from) / gap) + 1
    while (this.volley < due) {
      const k = this.volley++
      if (k < atOnce) this.shell(k)
    }
  }
  private readonly burst = new T.Vector3()
  private readonly look = new T.Vector3()
  private shell(k: number) {
    const { fireworks, dust } = this.place.art, { eye, target } = this.pose_
    // Beyond what the lens looks at, spread over the width of the picture.
    this.look.copy(target).sub(eye).setY(0).normalize()
    // Rolling out, the lens flies towards them: they are far ahead and open at once.
    const rolling = this.scene === 'wheel'
    const beyond = this.scene === 'podium' ? 95 + 55 * dust.lot() : rolling ? 240 + 60 * dust.lot() : 105 + 60 * dust.lot(), across = ((k * .618 + dust.lot() * .2) % 1 - .5) * beyond * 1.15
    this.burst.copy(eye).addScaledVector(this.look, beyond)
    this.burst.x -= this.look.z * across
    this.burst.z += this.look.x * across
    const ground = this.place.height(this.burst.x, this.burst.z)
    this.burst.y = Math.max(ground, eye.y - 6) + beyond * (.27 + .17 * dust.lot())
    const kinds: readonly Burst[] = this.scene === 'podium' ? ['peony', 'heart', 'willow', 'ring', 'peony', 'star', 'crackle'] : ['peony', 'ring', 'willow', 'peony', 'crackle']
    fireworks.launch(this.burst, ground, kinds[k % kinds.length], paints[(k * 5 + 1) % paints.length], this.look, (rolling ? 1.9 : .85) + .4 * dust.lot(), rolling ? .12 : undefined)
    this.cues.push('shell')
  }

  pose(cars: readonly VehicleModel[]) {
    this.cars = cars
    const { scene, place, places } = this
    if (scene === 'podium') {
      const { root } = place.art.podium
      for (let k = 0; k < 3; k++) {
        const car = cars[places[k]], { x, y } = steps[k]
        if (!car) continue
        car.root.position.set(x, y + .013, .28).applyMatrix4(root.matrixWorld)
        car.root.quaternion.copy(root.quaternion)
        car.root.rotateY(Math.PI)
      }
      // Somebody who came further down stands in front of the trailer, not behind it.
      place.own.filter(i => places.indexOf(i) > 2).forEach((i, k) => {
        const car = cars[i]
        if (!car) return
        this.along.set(k ? 6.2 : -6, 0, 5.6).applyMatrix4(root.matrixWorld)
        this.onRoad(this.along)
        car.root.position.copy(this.along)
        car.root.quaternion.copy(root.quaternion)
        car.root.rotateY(Math.PI + (k ? -.62 : .62))
      })
    }
    // Everybody flashes their lamps.
    this.blinking = this.scene === 'spin' || (scene === 'podium' && this.at < 6) ? 1 : 0
    cars.forEach((car, i) => {
      const usual = this.lamps[i] ??= car.lamps.emission.y
      car.lamps.emission.y = usual * (1 + this.blinking * 1.4 * Math.max(0, Math.sin(this.elapsed * 13 + i * 1.7)))
    })
    for (const car of cars) car.root.updateMatrixWorld()
  }
  /** Drop a place onto the road beside the podium. */
  private onRoad(p: T.Vector3) {
    const { track, frame, spot } = this
    track.at(spot.station, frame)
    const x = p.x - frame.position.x, z = p.z - frame.position.z, along = x * frame.forward.x + z * frame.forward.z
    const beside = T.MathUtils.clamp(x * frame.right.x + z * frame.right.z, -track.width * .5 + .6, track.width * .5 - .6)
    track.at(spot.station + along, frame)
    p.copy(frame.position).addScaledVector(frame.right, beside)
  }

  aim(cam: T.PerspectiveCamera, dt: number) {
    const { pose_: pose, track, frame, state, lead, elapsed } = this, { eye, target } = pose, car = state.racers[lead]
    void dt
    pose.roll = 0
    this.shutter = 1 / 60
    if (this.scene === 'line' && this.tight) this.judge(cam)
    else if (this.scene === 'line') {
      const side = car.lateral > 0 ? -1 : 1, u = this.at / lengths.line
      track.at(this.goal + 9.5 + 2 * u, frame)
      eye.copy(frame.position).addScaledVector(frame.right, side * (track.width * .5 - .3))
      eye.y += .72
      track.at(Math.max(car.distance, this.goal - 60) + 1, frame)
      target.copy(frame.position).addScaledVector(frame.right, car.lateral * .85)
      target.y += .95
      pose.fov = mix(21, 40, ease(-.4, .12, this.clock))
      this.shutter = mix(1 / 60, 1 / 240, Math.exp(-(((this.clock) / .22) ** 2)))
      this.station = this.goal
      this.reach = 40
    } else if (this.scene === 'wheel') {
      const u = this.at / lengths.wheel, model = this.cars[lead], side = car.lateral > 0 ? -1 : 1
      const wide = model?.lamps.halfWidth ?? .9, { rear, radius } = model?.axles ?? { rear: 1.3, radius: .33 }
      if (model) {
        eye.set(side * (wide + .74 - .1 * u), radius * 1.05 + .06, rear + 1.75 - .7 * u).applyMatrix4(model.root.matrixWorld)
        target.set(side * (wide + .1), 1.35 + .5 * u, -7).applyMatrix4(model.root.matrixWorld)
      }
      pose.fov = 62
      pose.roll = side * .06 + .008 * sway(elapsed * 6, 1)
      this.station = car.distance
      this.reach = 34
    } else if (this.scene === 'spin') {
      const pair = this.place.own.length > 1, u = this.at / lengths.spin
      track.at(this.goal + this.ring - (pair ? 13 : 8.4) + 1.6 * u, frame)
      eye.copy(frame.position).addScaledVector(frame.right, -(track.width * .5 - 2.4) + 1.2 * u)
      eye.y += .5 + .5 * u
      track.at(this.goal + this.ring, frame)
      target.copy(frame.position)
      if (!pair && this.cars[lead]) target.lerp(this.cars[lead].root.position, .68)
      target.y += 1.25 + .5 * u
      pose.fov = pair ? 60 : 47
      pose.roll = .012 * sway(elapsed * 3, 4)
      this.station = this.goal + this.ring
      this.reach = 30
      this.shutter = 1 / 80
    } else {
      const { root } = this.place.art.podium, t = this.at, rise = ease(-.3, 3.6, t), drift = Math.sin((t - 3.2) * .16) * ease(2.6, 7, t)
      eye.set(mix(-7.2, 2.6, rise) + mix(4.6, 3, ease(0, 1, this.panel)) * drift, mix(.5, 1.25, rise) + .3 * drift, mix(8.6, 10.7, rise) + 3.1 * ease(0, 1, this.panel)).applyMatrix4(root.matrixWorld)
      eye.y = Math.max(eye.y, this.place.height(eye.x, eye.z) + .7)
      // The results stand on either side, and the winner between them.
      const between = ease(0, 1, this.panel)
      target.set(mix(-2.4, .1, rise) + .25 * between, mix(1.5, 2.55, rise) + .2 * between, 0).applyMatrix4(root.matrixWorld)
      pose.fov = mix(52, 47, rise)
      this.station = this.goal + this.spot.station
      this.reach = 26
      this.shutter = 0
    }
    if (this.scene !== 'podium') eye.y = Math.max(eye.y, this.place.height(eye.x, eye.z) + .25)
    this.focus.copy(this.scene === 'podium' ? this.spot.centre : target)
    put(cam, pose)
    this.name(cam)
  }

  // From the line, straight across: it is the middle of the picture, and whoever is over it is over it.
  private judge(cam: T.PerspectiveCamera) {
    const { pose_: pose, track, frame, state, tight, goal } = this, { eye, target } = pose, [a, b] = tight!.map(i => state.racers[i])
    // Over the lower of the two.
    const [low, high] = hasTallCab(a.car) ? [b, a] : [a, b], near = low.lateral > high.lateral ? 1 : -1
    track.at(goal, frame)
    eye.copy(frame.position).addScaledVector(frame.right, near * (track.width * .5 - .3))
    eye.y += 1.75
    target.copy(frame.position).addScaledVector(frame.right, -near * track.width * .5)
    target.y += .35
    pose.fov = 47 / Math.max(1, cam.aspect / 1.9)
    this.shutter = this.stood > 0 && this.stood < .62 ? 0 : 1 / 500
    this.station = goal
    this.reach = 30
  }
  private name(cam: T.PerspectiveCamera) {
    const { marks, tight } = this
    marks.length = 0
    if (this.scene !== 'line' || !tight || this.clock < this.touch) return
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    tight.forEach(i => {
      const car = this.cars[i]
      if (!car) return
      const p = this.along.set(0, hasTallCab(this.state.racers[i].car) ? 3 : 1.75, 0).applyMatrix4(car.root.matrixWorld).project(cam)
      if (p.z < 1) marks.push({ x: p.x / 2 + .5, y: .5 - p.y / 2, place: this.places.indexOf(i) + 1 })
    })
  }
}
