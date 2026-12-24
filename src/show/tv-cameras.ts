import * as T from 'three'
import { hasTallCab } from '../cars'
import { parcels } from '../farm-parcels'
import { focusNext, filmFocus } from '../focus'
import { makePiecePose } from '../set-piece'
import { coursePieces, posePieceAt } from '../set-piece-director'
import { groundKinds, roughPlan } from '../rough-plan'
import { onGravel } from '../road-kind'
import { turnBoard } from '../road-signs'
import { runwayFraction } from '../airstrip'
import type { SceneState } from '../replay'
import { makeJumpPose, stuntFrame } from '../stunt-pose'
import { makeTrackFrame } from '../tracks'
import type { Track, VehicleModel } from '../types'
import { rampDecks, rampHalf } from '../race-jump-art'
import { jumpLip, rampRise } from '../race-jumps'
import { loopHalfWidth } from '../race-loops'
import { trickPlaces } from '../race-tricks'
import { trickHalf } from '../trick-deck'
import { gantries } from '../trick-signs'
import { ease, framed, mix, sway, type Height } from './camera-moves'
import type { Chapter, Cut, ShotKind } from './programme'
import { roundTheStunt } from '../open-track'
import { spot, type RaceTape } from './tape'

// The camera crew of the replay. Before a chapter they walk the course and
// pick their places: long lenses on tripods beside the bends, a small camera
// beside the road, one on a drone, one in a helicopter. While it runs, every one
// of them is a hand: it follows late, zooms gently and pulls the focus along.
// None comes nearer than three metres to a car, a flame or a frame.
export const lensRoom = 3.2

export type Ground = { track: Track, height: Height, sun: T.Vector3, tape: RaceTape }
/** Where one shot is taken from. A camera that rides along has no eye of its own. */
export type Stand = { eye?: T.Vector3, side: 1 | -1, score: number, /** The middle of what it shows, and how tall that is. */ centre?: T.Vector3, tall?: number }

const step = 6
const { clamp } = T.MathUtils
const turnBetween = (a: number, b: number) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d }

export class Scout {
  private readonly line: Float32Array
  /** What nobody sees through: houses, ramps on their legs, hay and stones of the heath. */
  private readonly homes: { x: number, z: number, r: number, top: number, /** Metres a camera keeps from it. */ off: number }[]
  /** Rings on their legs: one sees through them, but no camera stands among them. */
  private readonly frames: { x: number, z: number, r: number, top: number, off: number }[] = []
  /** The boards on their masts at a lip and the feet of the gantries: no lens stands among them or looks through them. */
  private readonly masts: { x: number, z: number, r: number, top: number, off: number }[] = []
  /** The road of every ring with the way up to it and down again, edge to edge: whoever stands under it sees no car on it. */
  private readonly decks: { strip: (readonly [T.Vector3, T.Vector3])[], middle: T.Vector3, reach: number }[] = []
  private readonly frame = makeTrackFrame()
  private readonly lift = makeJumpPose()
  private readonly at = spot()
  private readonly one = new T.Vector3()
  private readonly two = new T.Vector3()
  private readonly ray = new T.Ray()
  private readonly over = new T.Vector3()
  private readonly sunny: T.Vector3

  constructor(readonly ground: Ground) {
    const { track, height, sun } = ground, count = Math.ceil(track.length / step)
    this.line = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const { position } = track.at(i * step, this.frame)
      this.line[i * 2] = position.x
      this.line[i * 2 + 1] = position.z
    }
    this.homes = parcels.map(([, lat, lon, , w, l]) => {
      const x = (lon - track.lon) * 45400, z = (track.lat - lat) * 111500
      return { x, z, r: Math.hypot(w, l) / 2, top: height(x, z) + 6, off: 4 }
    })
    const pose = makePiecePose(), { frame } = this
    for (const { kind, start, span } of coursePieces(track)) {
      if (kind !== 'air' && kind !== 'orbit') continue
      if (kind === 'orbit') {
        const half = loopHalfWidth(track), strip: (readonly [T.Vector3, T.Vector3])[] = []
        for (let d = start; d <= start + span; d += 4) {
          track.at(d, frame)
          posePieceAt(track, d, 0, 40, frame, pose)
          const { position, right } = frame
          strip.push([position.clone().addScaledVector(right, -half), position.clone().addScaledVector(right, half)])
        }
        const box = new T.Box3().setFromPoints(strip.flat())
        this.decks.push({ strip, middle: box.getCenter(new T.Vector3()), reach: box.getSize(new T.Vector3()).length() / 2 })
      }
      for (let d = start; d < start + span; d += 5) {
        track.at(d, frame)
        if (!posePieceAt(track, d, 0, 40, frame, pose) || pose.airborne) continue
        const { x, y, z } = frame.position
        if (y - height(x, z) < (kind === 'air' ? 2 : 1)) continue
        if (kind === 'air') this.homes.push({ x, z, r: track.width / 2, top: y, off: lensRoom })
        else this.frames.push({ x, z, r: loopHalfWidth(track) + 1, top: y + 2, off: lensRoom })
      }
    }
    const mast = (distance: number, out: number, r: number, tall: number) => {
      const { position, right } = track.at(distance, frame)
      for (const side of [-out, out]) this.masts.push({ x: position.x + right.x * side, z: position.z + right.z * side, r, top: position.y + tall, off: lensRoom })
    }
    for (const { start, end, size = 1 } of rampDecks(track)) {
      const long = jumpLip * (end - start)
      mast(start + long, rampHalf(track, start) + 1.7, 1.3, rampRise(long, long) * size + 10.5)
    }
    for (const { spec } of trickPlaces(track)) for (const back of gantries) mast(spec.start - back, trickHalf(track) + 2.6, .9, 14.8)
    // Arrow boards along the outside of the bends: from behind they are black, and as tall as a lens on low legs.
    const from = onGravel(track) ? turnBoard.gravel : turnBoard.paved
    const beside = track.width / 2 + turnBoard.out
    for (let d = 35, pitch = 2; d < track.length - 35; d += pitch) {
      const { position, right, curvature } = track.at(d, frame), out = -Math.sign(curvature) * beside
      // Two metres apart where they stand, not in the middle of the road: a line without a gap.
      pitch = 2 / (1 + Math.abs(curvature) * beside)
      if (Math.abs(curvature) < from || runwayFraction(track, d)) continue
      this.masts.push({ x: position.x + right.x * out, z: position.z + right.z * out, r: 1.2, top: position.y + turnBoard.top, off: lensRoom })
    }
    if (track.openSides) for (const toy of roughPlan(track, false).toys) {
      if (toy.kind === 'shoe' || toy.kind === 'flowers' || toy.kind === 'fence' || toy.kind === 'puddle' || toy.kind === 'mud' || groundKinds.has(toy.kind)) continue
      const { position, right } = track.at(toy.s, frame), x = position.x + right.x * toy.x, z = position.z + right.z * toy.x
      this.homes.push({ x, z, r: Math.max(toy.length, toy.width) / 2, top: height(x, z) + (toy.kind === 'pyramid' ? 4 : toy.size), off: lensRoom })
    }
    this.sunny = sun.clone().setY(0).normalize()
  }

  /** Where a car was on the tape, in the valley, a little over its wheels. */
  where(tick: number, car: number, out: T.Vector3) {
    const { track, tape } = this.ground, { at, frame } = this
    tape.pose(tick, car, at)
    const round = roundTheStunt(track, at)
    // First the road, then what a ramp or a ring makes of it: the piece moves the frame it is given.
    track.at(at.distance, frame)
    if (!round) stuntFrame(track, at.distance, at.lateral, at.speed, frame, this.lift)
    out.copy(frame.position).addScaledVector(frame.right, at.lateral)
    // Beside the road it stands on the land, or over it.
    if (at.stand === at.stand && (round || Math.abs(at.lateral) > track.width / 2)) { out.y = at.stand + .8; return out }
    return out.addScaledVector(this.over.crossVectors(frame.right, frame.forward), .8)
  }

  /** Metres from the middle of the nearest road. */
  private road(x: number, z: number) {
    let least = Infinity
    for (let i = 0; i < this.line.length; i += 2) {
      const a = this.line[i] - x, b = this.line[i + 1] - z, d = a * a + b * b
      if (d < least) least = d
    }
    return Math.sqrt(least)
  }

  /** Nothing stands within three metres of a camera here, and no car drives there. */
  private free(x: number, z: number) {
    const near = (h: { x: number, z: number, r: number, off: number }) => Math.hypot(h.x - x, h.z - z) < h.r + h.off
    return this.road(x, z) >= this.ground.track.width / 2 + lensRoom - .1 && !this.homes.some(near) && !this.frames.some(near) && !this.masts.some(near)
  }
  /** How high a camera that flies has to be here to clear what stands on the ground. */
  ceiling(x: number, z: number) {
    let top = -Infinity
    for (const list of [this.homes, this.frames]) for (const h of list) if (Math.hypot(h.x - x, h.z - z) < h.r + h.off) top = Math.max(top, h.top + lensRoom)
    return top
  }

  /** The share of these places that neither a hill nor a house hides. */
  private clear(eye: T.Vector3, points: readonly T.Vector3[]) {
    const { height } = this.ground
    let open = 0
    for (const p of points) {
      let free = true
      for (let i = 1; i < 12 && free; i++) {
        const u = (i / 12) ** 1.4
        free = height(mix(eye.x, p.x, u), mix(eye.z, p.z, u)) < mix(eye.y, p.y, u) - .25
      }
      const dx = p.x - eye.x, dz = p.z - eye.z, long = dx * dx + dz * dz
      for (const list of [this.homes, this.masts]) for (const home of list) {
        if (!free) break
        // Whoever is on a ramp or beside a bale is not behind it.
        if (home.off < 4 && Math.hypot(home.x - p.x, home.z - p.z) < home.r + 2) continue
        const u = clamp(((home.x - eye.x) * dx + (home.z - eye.z) * dz) / long, 0, 1)
        free = Math.hypot(eye.x + dx * u - home.x, eye.z + dz * u - home.z) > home.r || mix(eye.y, p.y, u) > home.top
      }
      if (free) open++
    }
    return open / points.length
  }

  // A long lens beside the road, where the car comes towards it and goes by.
  private tripod(cut: Cut, side: 1 | -1, tight: boolean): Stand {
    const { track, tape, height } = this.ground, { frame } = this
    const points = Array.from({ length: 7 }, (_, i) => this.where(mix(cut.from, cut.to, i / 6), cut.car, new T.Vector3()))
    const station = tape.pose(mix(cut.from, cut.to, tight ? .55 : .5), cut.car, this.at).distance, run = points[6].clone().sub(points[0]).setY(0).normalize()
    const eye = new T.Vector3(), look = new T.Vector3()
    // A high flight needs a camera further out.
    const high = Math.max(...points.map(p => p.y)) - Math.min(points[0].y, points[6].y), far = 15 + .8 * high
    let best: Stand = { side, score: -1 }
    for (const ahead of tight ? [-10, 5, 20, 38, 58] : [-30, -5, 20, 45, 70, 100, 135]) for (const off of tight ? [lensRoom, 5, 8, 14, 22] : [lensRoom, 5, 9, 14, 21, 30, 42]) {
      track.at(station + ahead, frame)
      eye.copy(frame.position).addScaledVector(frame.right, side * (track.width / 2 + off))
      if (!this.free(eye.x, eye.z)) continue
      const under = height(eye.x, eye.z), road = frame.position.y
      for (const tall of tight ? [.7, 1.5] : [1.3, 2.8, 6]) {
        eye.y = Math.max(under, road - 1) + tall
        if (eye.y - road > 16 || under < road - 14) continue
        let open = this.clear(eye, points)
        if (open < (tight ? .55 : .7)) continue
        for (const { strip, middle, reach } of this.decks) if (points.some(p => p.distanceTo(middle) < reach + 8)) open = Math.min(open, this.through(eye, points, strip))
        if (open < (tight ? .55 : .7)) continue
        // How far, how much from the front, how fast it has to turn, where the light is.
        const mid = points[3], away = eye.distanceTo(mid)
        look.copy(mid).sub(eye).setY(0).normalize()
        const front = -look.dot(run), lit = look.dot(this.sunny)
        let fastest = 0
        for (let i = 0; i < 6; i++) {
          this.one.copy(points[i]).sub(eye)
          fastest = Math.max(fastest, this.one.angleTo(this.two.copy(points[i + 1]).sub(eye)) / ((cut.to - cut.from) / 6 / 120))
        }
        const nearest = Math.min(...points.map(p => p.distanceTo(eye)))
        let score = 3 * open + (tight ? -Math.abs(away - far) / far : -Math.abs(Math.log(away / 52)) * 1.1) + .8 * clamp(front, -.4, .75) - .45 * clamp(lit, -1, 1)
        score -= Math.max(0, fastest - (tight ? 1.8 : 1.1)) * (tight ? .7 : 1.2) + Math.max(0, 5 - nearest) * .3
        // From a little above one sees the road; from below, the sky.
        score += tight ? -.5 * Math.abs(tall - .7) : tall < 2 ? .16 : 0
        if (score > best.score) best = { side, score, eye: eye.clone() }
      }
    }
    return best
  }

  /** The share of points on a ring that its own road does not hide. */
  private through(eye: T.Vector3, points: readonly T.Vector3[], strip: readonly (readonly [T.Vector3, T.Vector3])[]) {
    let open = 0
    for (let i = 0; i < points.length; i++) {
      this.ray.origin.copy(eye)
      const long = this.ray.direction.copy(points[i]).sub(eye).length()
      this.ray.direction.divideScalar(long)
      let free = true
      for (let k = 0; k + 1 < strip.length && free; k++) {
        const [a, b] = strip[k], [c, d] = strip[k + 1]
        for (const hit of [this.ray.intersectTriangle(a, b, c, false, this.one), this.ray.intersectTriangle(b, d, c, false, this.two)])
          if (hit && hit.distanceTo(eye) < long - 2.5) free = false
      }
      if (free) open++
    }
    return open / points.length
  }

  // Far enough out for a whole ring.
  private ring(cut: Cut, side: 1 | -1): Stand {
    const { height } = this.ground, box = new T.Box3(), points = Array.from({ length: 25 }, (_, i) => this.where(mix(cut.from, cut.to, i / 24), cut.car, new T.Vector3()))
    // The ring itself, without the road to it.
    const foot = Math.min(...points.map(p => p.y)) + 2.5
    for (const p of points) if (p.y > foot) box.expandByPoint(p)
    if (box.isEmpty()) return { side, score: -1 }
    box.min.y = foot - 3.3
    // Its road and the way to it, as wide as they are: they hide whoever drives on them from a lens below.
    const centre = box.getCenter(new T.Vector3()), { strip } = this.decks.reduce((a, b) => b.middle.distanceTo(centre) < a.middle.distanceTo(centre) ? b : a), size = box.getSize(new T.Vector3()), tall = size.y + 3.4
    const run = points[24].clone().sub(points[0]).setY(0).normalize(), eye = new T.Vector3()
    let best: Stand = { side, score: -1, centre, tall }
    // From beside it one looks in and sees him all the way round; the further ahead of it, the more the way down hides the way up.
    for (const bend of [-.4, -.2, 0, .2, .35, .5, .7, .95]) for (const out of [.95, 1.2, 1.5, 1.9]) {
      const turn = bend, away = out * tall, c = Math.cos(turn), s = Math.sin(turn)
      eye.set(centre.x + (-run.z * side * c + run.x * s) * away, 0, centre.z + (run.x * side * c + run.z * s) * away)
      if (!this.free(eye.x, eye.z)) continue
      const under = height(eye.x, eye.z)
      // From the ground, or from a crane: whoever wants to see him go up, over and down again stands higher than the road to the ring.
      for (const high of [1.4, 5, 10, 16, 23, 31]) {
        eye.y = Math.max(under + high, box.min.y - 3)
        if (eye.y > centre.y + tall * .4) continue
        // To see him counts more than anything else here. A place that could not win is not looked at.
        const plain = -4 - Math.abs(out - 1.2) * .5 - Math.abs(bend - .35) * .4 - .4 * ((centre.x - eye.x) * this.sunny.x + (centre.z - eye.z) * this.sunny.z) / away - .012 * high
        const enough = Math.max(.75, (best.score - plain) / 7)
        if (enough >= 1) continue
        let open = this.clear(eye, points)
        if (open > enough) open = Math.min(open, this.through(eye, points, strip))
        if (open > enough) best = { side, score: 7 * open + plain, eye: eye.clone(), centre, tall }
      }
    }
    return best
  }

  /** Beside the road, as near as a camera may stand and high enough that the lamps do not lie flat along the road into it. */
  private kerb(station: number, side: 1 | -1, cut: Cut): Stand {
    const { track, height } = this.ground, eye = new T.Vector3(), points = Array.from({ length: 5 }, (_, i) => this.where(mix(cut.from, cut.to, i / 4), cut.car, new T.Vector3()))
    let best: Stand = { side, score: -1 }
    for (const off of [lensRoom, 4.6, 6.5, 9]) for (const along of [0, 5, -5, 10, -10]) {
      const { position, right } = track.at(station + along, this.frame)
      eye.copy(position).addScaledVector(right, side * (track.width / 2 + off))
      if (!this.free(eye.x, eye.z)) continue
      eye.y = Math.max(eye.y, height(eye.x, eye.z)) + 1.7
      const score = 3 * this.clear(eye, points)
      if (score > best.score) best = { side, eye: eye.clone(), score }
      // The nearest that sees nearly all of it.
      if (score > 2.3) break
    }
    return best
  }

  private stand(cut: Cut, side: 1 | -1): Stand {
    const { track, tape } = this.ground
    switch (cut.kind) {
      case 'tripod': return this.tripod(cut, side, false)
      case 'leap': return this.tripod(cut, side, true)
      case 'ring': return this.ring(cut, side)
      case 'lamps': return this.kerb(20, side, cut)
      case 'edge': return this.kerb(tape.pose(mix(cut.from, cut.to, .56), cut.car, this.at).distance, side, cut)
      case 'line': return this.kerb(track.length * track.laps + 21, side, cut)
      default: return { side, score: 2.4 }
    }
  }

  /** One side of the road for a whole chapter: nobody in it turns round between two shots. */
  walk(chapter: Chapter): Stand[] {
    const both = ([1, -1] as const).map(side => chapter.cuts.map(cut => this.stand(cut, side))), sum = (l: Stand[]) => l.reduce((a, s) => a + s.score, 0)
    return sum(both[0]) >= sum(both[1]) ? both[0] : both[1]
  }
  /** A shot that found no place is taken from the air. */
  static kind(cut: Cut, stand: Stand): ShotKind {
    // Nowhere to see a ring from: high over it.
    if (cut.kind === 'ring' && !stand.eye) return 'heli'
    return stand.eye || cut.kind === 'heli' || cut.kind === 'wing' ? cut.kind : 'drone'
  }
}
const up = new T.Vector3(0, 1, 0)

/** The hands on the camera. */
export class Operator {
  readonly focus = new T.Vector3()
  reach = 30
  /** How much of the headlamps' light it takes: less, the more it looks into them. */
  glare = 1
  private readonly eye = new T.Vector3()
  private readonly want = new T.Vector3()
  private readonly offset = new T.Vector3()
  private readonly second = new T.Vector3()
  private readonly ahead = new T.Vector3()
  private readonly out = new T.Vector3()
  private readonly frame = makeTrackFrame()
  private yaw = 0
  private pitch = 0
  private yawRate = 0
  private pitchRate = 0
  private lastYaw = 0
  private lastPitch = 0
  private fov = 30
  private sharp = 20
  private fresh = true
  private clock = 0
  /** Metres it stands higher than it would, out of somebody's way. */
  private lifted = 0
  private readonly local = new T.Vector3()

  constructor(private readonly ground: Ground, private readonly scout: Scout) {}

  /** The next picture is another shot. */
  cut() { this.fresh = true; this.clock = 0 }

  // Turn the lens after a point: late at first, then with it.
  private follow(dt: number, stiff: number) {
    const { want, eye } = this, dx = want.x - eye.x, dy = want.y - eye.y, dz = want.z - eye.z
    const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz))
    if (this.fresh) {
      this.yaw = yaw
      this.pitch = pitch
      this.yawRate = this.pitchRate = 0
    } else if (dt > 0) {
      const yr = turnBetween(this.lastYaw, yaw) / dt, pr = (pitch - this.lastPitch) / dt
      for (let left = dt; left > 1e-6;) {
        const h = Math.min(left, 1 / 240)
        // The target of this small step, on the way from the last picture to this one.
        const back = left - h
        this.yawRate += (stiff * stiff * turnBetween(this.yaw, yaw - yr * back) + 1.7 * stiff * (yr * .97 - this.yawRate)) * h
        this.pitchRate += (stiff * stiff * (pitch - pr * back - this.pitch) + 1.7 * stiff * (pr * .97 - this.pitchRate)) * h
        this.yaw += this.yawRate * h
        this.pitch += this.pitchRate * h
        left = back
      }
    }
    this.lastYaw = yaw
    this.lastPitch = pitch
  }

  // Up and over whoever comes too near, and over whatever stands there.
  private keepOff(dt: number, flies: boolean, state: SceneState, cars: readonly VehicleModel[]) {
    const { eye, local } = this
    let floor = flies ? this.scout.ceiling(eye.x, eye.z) : -Infinity, least = -Infinity
    for (let i = 0; i < cars.length && i < state.racers.length; i++) {
      const { root, lamps } = cars[i], car = state.racers[i].car, tall = hasTallCab(car) ? 2.7 : 1.5
      if (!root.visible || eye.y < root.position.y - lensRoom) continue
      root.worldToLocal(local.copy(eye))
      // The flame of the bottle is as long as a man behind the car.
      const away = Math.hypot(Math.max(0, Math.abs(local.x) - (lamps.halfWidth ?? .9)), Math.max(0, -local.z - 2.3, local.z - 4.3))
      if (away < lensRoom) floor = Math.max(floor, root.position.y + tall + Math.sqrt(lensRoom ** 2 - away ** 2))
      if (away < lensRoom - .05) least = Math.max(least, root.position.y + tall + Math.sqrt((lensRoom - .05) ** 2 - away ** 2))
    }
    const need = Math.max(0, floor - eye.y)
    this.lifted = this.fresh ? need : mix(this.lifted, need, -Math.expm1(-(need > this.lifted ? 14 : 2.5) * dt))
    // It rises softly, but nobody who rushes by underneath comes any nearer.
    this.lifted = Math.max(this.lifted, least - eye.y)
    eye.y += this.lifted
  }

  aim(cam: T.PerspectiveCamera, dt: number, kind: ShotKind, cut: Cut, stand: Stand, u: number, state: SceneState, cars: readonly VehicleModel[]) {
    const { ground, eye, want, offset, frame, ahead } = this, { track, height } = ground, { side } = stand
    const r = state.racers[cut.car], root = cars[cut.car].root.position
    this.clock += dt
    const { clock } = this
    track.at(r.distance, frame)
    ahead.copy(frame.forward)
    want.copy(root).addScaledVector(up, .72)
    let fov = 27, stiff = 9, hand = 1, open = 1
    this.reach = 30
    // Two in the picture, when both fit.
    const mate = cut.other !== undefined ? cars[cut.other] : undefined, gap = mate ? mate.root.position.distanceTo(root) : Infinity
    let span = 0
    const pair = (reach: number) => {
      if (!mate || gap > reach) return
      const share = .42 * (1 - ease(reach * .7, reach, gap))
      this.second.copy(mate.root.position).addScaledVector(up, .72)
      want.lerp(this.second, share)
      span = gap * share * 2
    }
    if (kind === 'tripod' || kind === 'leap' || kind === 'line' || kind === 'edge' || kind === 'lamps') {
      eye.copy(stand.eye!)
      if (kind === 'tripod') pair(30)
      const away = Math.max(2, eye.distanceTo(want)), across = Math.sqrt(Math.max(0, 1 - (this.out.copy(want).sub(eye).normalize().dot(ahead)) ** 2))
      // Metres of picture, top to bottom, and room in front of the nose.
      const tall = kind === 'leap' ? 7.8 : kind === 'line' ? 7.4 : 6.4 + .55 * span * across
      want.addScaledVector(ahead, (kind === 'leap' ? .5 : .9) * across)
      // The arch belongs to the finish.
      if (kind === 'line') want.y += 1.9 * ease(8, 22, away)
      fov = 2 * T.MathUtils.radToDeg(Math.atan(tall / 2 / away))
      if (kind === 'tripod') fov = clamp(fov, 4.6, 30)
      else if (kind === 'leap') { fov = clamp(fov, 8, 48); stiff = 11 }
      else if (kind === 'line') { fov = clamp(fov, 6.5, 40); stiff = 12 }
      else if (kind === 'edge') { fov = 40; stiff = 15; hand = .4 }
      else {
        // The lamps and the faces of the cars under them, then whoever drives here goes by.
        track.at(-5, frame)
        this.second.copy(frame.position).addScaledVector(up, 3.1)
        want.lerpVectors(this.second, want, ease(.58, .86, u))
        fov = mix(mix(41, 31, ease(0, .56, u)), 44, ease(.55, .9, u))
        stiff = 13
        hand = .4
      }
      open = kind === 'edge' || kind === 'lamps' ? .6 : 1
    } else if (kind === 'ring') {
      eye.copy(stand.eye!)
      // The ring whole, and then nearer and nearer to the car in it.
      const near = ease(.1, .6, u)
      want.lerp(stand.centre!, mix(.4, .2, near))
      fov = clamp(2 * T.MathUtils.radToDeg(Math.atan(stand.tall! * mix(.33, .2, near) / eye.distanceTo(want))), 9, 54)
      stiff = 6
      open = .35
      this.reach = 44
    } else if (kind === 'heli') {
      offset.set(0, 0, 0).addScaledVector(ahead, 52 - 44 * u).addScaledVector(frame.right, side * (24 + 10 * u)).addScaledVector(up, 19 + 5 * u)
      eye.copy(root).add(offset)
      eye.y = Math.max(eye.y, height(eye.x, eye.z) + 13)
      want.y += 1.8
      fov = 18
      stiff = 6
      open = .3
      this.reach = 60
    } else {
      // A drone that hangs on a fight, further out behind a tractor.
      pair(26)
      const tractor = hasTallCab(r.car) ? 1 : 0
      const wing = cut.kind === 'leap' || kind === 'wing'
      if (wing) this.out.set(0, 0, 0).addScaledVector(ahead, 5.4 - 6.6 * u).addScaledVector(frame.right, side * 6.6).addScaledVector(up, -.5 + 1.1 * u)
      else this.out.set(0, 0, 0).addScaledVector(ahead, -9.8 - 5 * tractor + 3 * u - .3 * span).addScaledVector(frame.right, side * (3 + 2.2 * u)).addScaledVector(up, 3.3 + 1.6 * tractor + .9 * u + .08 * span)
      if (this.fresh) offset.copy(this.out)
      else offset.lerp(this.out, -Math.expm1(-3 * dt))
      eye.copy(root).add(offset)
      eye.y = Math.max(eye.y, height(eye.x, eye.z) + 1.2)
      if (!wing) want.addScaledVector(ahead, 3.2)
      fov = 37
      stiff = 7
      open = .22
      this.reach = 34
    }
    this.keepOff(dt, kind === 'drone' || kind === 'wing' || kind === 'heli', state, cars)
    this.follow(dt, stiff)
    this.fov = this.fresh ? fov : mix(this.fov, fov, -Math.expm1(-(kind === 'line' ? 6 : 2.6) * dt))
    const away = eye.distanceTo(root)
    this.sharp = this.fresh ? away : mix(this.sharp, away, -Math.expm1(-7 * dt))
    // The longer the lens, the more of the hand one sees; a hand holds it down as it can.
    const shake = hand * (.0011 + .00006 * this.fov), yaw = this.yaw + shake * sway(clock * 2.3, 3), pitch = this.pitch + shake * sway(clock * 2.7, 8)
    this.out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    cam.position.copy(eye)
    cam.lookAt(this.second.copy(eye).add(this.out))
    cam.fov = framed(this.fov, cam.aspect)
    this.focus.copy(root)
    // out is where the lens looks, ahead becomes where the lamps of this car do.
    this.glare = 1 - .84 * ease(-.1, .7, -this.out.dot(ahead.set(0, 0, -1).applyQuaternion(cars[cut.car].root.quaternion)))
    const focus = filmFocus(eye, root, this.fov, open)
    focus.at = this.sharp
    focusNext(focus)
    this.fresh = false
  }
}
