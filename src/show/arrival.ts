import * as T from 'three'
import type { Racer, Track, VehicleModel } from '../types'
import { coursePieces } from '../set-piece-director'
import type { PieceSpec } from '../set-piece'
import { makeTrackFrame } from '../tracks'
import { hasTallCab } from '../cars'
import { Cutter, ease, makePose, mix, put, seen, sway, through, type Height, type Pose } from './camera-moves'
import type { CourseLight } from './course-light'
import type { Director } from './director'
import { waitingRpm } from './pack-revs'

// The first dozen seconds of a race, before anybody counts: the whole valley
// from the air while a comet draws the course into it, a flight along the
// greatest construction, the comet coming home through the waiting field, two
// close looks at machines that want to go, and round the player's own car into
// the seat behind it. The race itself has not taken its first step.

export type ArrivalPlace = {
  track: Track
  racers: readonly Racer[]
  /** Everybody who drives here: one car, or two on a shared screen. */
  own: readonly number[]
  height: Height
  /** Towards the sun or the moon. */
  sun: T.Vector3
  course: CourseLight
  /** Seconds until the song's next beat, when it is known. */
  beat?: () => number | undefined
  /** Only the grid, for a course this family saw a moment ago. */
  short?: boolean
}

export type ArrivalScene = 'valley' | 'flight' | 'comet' | 'pipe' | 'wheel' | 'hero'
type Shot = { name: ArrivalScene, seconds: number, move(u: number, t: number, out: Pose, cam: T.PerspectiveCamera): void, reach: number, shutter: number, station(u: number): number }

/** The construction worth a flight: a ring if there is one, else whatever is longest. */
export function greatest(track: Track): PieceSpec | undefined {
  return [...coursePieces(track)].filter(p => p.kind !== 'ford').sort((a, b) => Number(b.kind === 'orbit') - Number(a.kind === 'orbit') || b.span - a.span)[0]
}

const up = new T.Vector3(0, 1, 0)

/** Where the whole lap lies in one picture: clear of the hills, the start line near, light from the side, and the sea behind it if there is one. */
export function lookout(track: Track, height: Height, sun: T.Vector3) {
  const points: T.Vector3[] = [], frame = makeTrackFrame()
  for (let s = 0; s < track.length; s += track.length / 72) points.push(track.at(s, frame).position.clone())
  const middle = new T.Box3().setFromPoints(points).getCenter(new T.Vector3())
  const reach = Math.max(...points.map(p => Math.hypot(p.x - middle.x, p.z - middle.z)))
  const eye = new T.Vector3(), side = new T.Vector3(), way = new T.Vector3(), light = sun.clone().setY(0).normalize()
  let best = { azimuth: 0, from: reach * 2, to: reach * 1.2, rise: reach * .5, score: -Infinity, middle, reach, clear: 0 }
  for (let k = 0; k < 48; k++) {
    const azimuth = k / 48 * Math.PI * 2
    way.set(-Math.sin(azimuth), 0, -Math.cos(azimuth))
    side.crossVectors(way, up)
    let wide = 0, near = Infinity, deep = -Infinity
    for (const p of points) {
      const along = (p.x - middle.x) * way.x + (p.z - middle.z) * way.z
      wide = Math.max(wide, Math.abs((p.x - middle.x) * side.x + (p.z - middle.z) * side.z))
      near = Math.min(near, along)
      deep = Math.max(deep, along)
    }
    // Ends with the near bend at the lower edge and starts a good way behind that.
    const to = Math.max(-near + 190, wide * 1.2), from = to + 430
    for (const rise of [210, 270, 340]) {
      let clear = 0, blocked = 0
      for (const [distance, share] of [[from, .5], [to, .5]] as const) {
        eye.set(middle.x - way.x * distance, middle.y + rise * (distance === from ? 1.25 : 1), middle.z - way.z * distance)
        if (eye.y < height(eye.x, eye.z) + 40) blocked++
        clear += share * seen(eye, points, height)
        // A shoulder of the mountain across the foot of the picture hides the valley.
        for (let d = 60; d < distance + near; d += 40) for (const across of [-.45, 0, .45])
          if (height(eye.x + (way.x + side.x * across) * d, eye.z + (way.z + side.z * across) * d) > eye.y - d * .62 - 6 && d < 420) blocked += .02
      }
      let beyond = 0
      for (const d of [900, 1500, 2300]) if (height(middle.x + way.x * d, middle.z + way.z * d) < 2) beyond += 1 / 3
      const start = ((points[0].x - middle.x) * way.x + (points[0].z - middle.z) * way.z) / reach, against = way.dot(light)
      const score = clear * 6 - blocked * 3 + beyond * .9 - start * .5 - Math.abs(against - .35) * .7 - (deep - near) / reach * .5 - rise / 900
      if (score > best.score) best = { azimuth, from, to, rise, score, middle, reach, clear }
    }
  }
  return best
}

export class Arrival implements Director {
  readonly focus = new T.Vector3()
  reach = 60
  station = 0
  shutter = 0
  done = false
  readonly shots: readonly Shot[]
  private index = 0
  /** Seconds in this shot, and since the arrival began. */
  private at = 0
  private elapsed = 0
  private readonly pose_ = makePose()
  private readonly cutter: Cutter
  private cars: readonly VehicleModel[] = []
  private readonly seat = new T.Vector3()
  private readonly frame = makeTrackFrame()
  private readonly own = { eye: new T.Vector3(), way: new T.Vector3() }
  /** How hard each engine works right now. */
  private readonly revs: number[] = []

  constructor(private readonly place: ArrivalPlace) {
    this.cutter = new Cutter(place.beat)
    const flight = this.flight()
    this.shots = place.short ? [this.comet(), this.hero(3.1)]
      : [this.valley(), ...(flight ? [flight] : []), this.comet(), this.pipe(), this.wheel(), this.hero(3.4)]
    this.begin()
  }

  get scene() { return this.shots[this.index].name }
  get seconds() { return this.elapsed }
  /** How long it means to be, without waiting for beats. */
  get length() { return this.shots.reduce((sum, s) => sum + s.seconds, 0) }

  skip() {
    this.done = true
    this.place.course.strength = 0
  }

  rpm(car: number) { return this.revs[car] ??= waitingRpm(0, car) }

  pose(cars: readonly VehicleModel[], dt: number) {
    this.cars = cars
    const near = this.scene !== 'valley' && this.scene !== 'flight'
    for (let i = 0; i < cars.length; i++) {
      const before = this.revs[i] ?? 900, now = waitingRpm(this.elapsed, i)
      this.revs[i] = now
      if (!near || dt <= 0) continue
      // Torque heaves the whole body over on its springs. The lens stands close enough to show it.
      const { frame } = cars[i].lamps, kick = T.MathUtils.clamp((now - before) / 5450 / dt, -7, 7)
      const rock = this.rocking[i] ??= { roll: 0, rate: 0 }
      rock.rate += (-rock.roll * 210 - rock.rate * 9 + kick * 1.5) * Math.min(dt, .033)
      rock.roll += rock.rate * Math.min(dt, .033)
      frame.rotation.z += T.MathUtils.clamp(rock.roll, -.04, .04) * (hasTallCab(this.place.racers[i].car) ? .8 : 1)
      frame.position.y += Math.sin(this.elapsed * 47 + i) * .0011 * (now / 2500)
    }
  }
  private readonly rocking: { roll: number, rate: number }[] = []

  aim(cam: T.PerspectiveCamera, dt: number) {
    if (this.done) return
    this.at += dt
    this.elapsed += dt
    if (this.cutter.due(this.at, this.shots[this.index].seconds)) {
      if (this.index === this.shots.length - 1) {
        this.done = true
        this.place.course.strength = 0
        return
      }
      this.index++
      this.begin()
    }
    const shot = this.shots[this.index], { pose_: pose } = this
    pose.roll = 0
    shot.move(this.at / shot.seconds, this.at, pose, cam)
    this.reach = shot.reach
    this.shutter = shot.shutter
    this.station = shot.station(this.at / shot.seconds)
    put(cam, pose)
  }

  private begin() { this.at = 0 }

  // The whole lap from a helicopter that comes in over the hills. The comet draws it.
  private valley(): Shot {
    const { track, height, sun, course } = this.place, view = lookout(track, height, sun), { middle } = view
    const comet = new T.Vector3(), turn = view.azimuth > Math.PI ? 1 : -1
    return { name: 'valley', seconds: 4.7, reach: 112, shutter: 0, station: () => 0, move: (u, t, out) => {
      const push = ease(-.35, 1.3, u), azimuth = view.azimuth + turn * (.13 - .26 * push), distance = mix(view.from, view.to, push)
      out.eye.set(middle.x + Math.sin(azimuth) * distance, middle.y + view.rise * mix(1.25, .92, push), middle.z + Math.cos(azimuth) * distance)
      out.eye.y = Math.max(out.eye.y, height(out.eye.x, out.eye.z) + 26)
      const run = ease(.08, .84, u)
      course.head = run * track.length
      course.strength = ease(0, .06, u)
      course.walls = .35
      course.at(course.head, comet)
      // The lens leans after the comet without ever losing the lap, and keeps the horizon.
      out.target.copy(middle).lerp(comet, .16 * Math.sin(Math.PI * Math.min(1, run)))
      out.target.y += view.rise * .16 + sway(t, 1) * 2
      out.fov = 54 - 4 * push
      out.roll = turn * .035 * Math.cos(Math.PI * push)
      this.focus.copy(middle)
    } }
  }

  // A drone that races the comet past the greatest construction.
  private flight(): Shot | undefined {
    const { track, height, course } = this.place, piece = greatest(track)
    if (!piece) return
    const { frame } = this, middle = piece.start + piece.span * .5, ring = piece.kind === 'orbit'
    track.at(middle, frame)
    // From the side where the ground lies lower, so no bank stands in the way.
    const reach = track.width * .5 + (ring ? 24 : 17)
    const lie = (side: number) => height(frame.position.x + frame.right.x * reach * side, frame.position.z + frame.right.z * reach * side)
    const side = lie(1) < lie(-1) ? 1 : -1
    const path = ([[-190, 5, 8], [-105, 11, 5.2], [-34, reach, ring ? 5 : 3.4], [46, reach * .86, ring ? 8 : 5], [124, 9, 13]] as const).map(([along, out, over]) => {
      track.at(middle + along * Math.max(1, piece.span / 175), frame)
      const p = frame.position.clone().addScaledVector(frame.right, out * side)
      p.y = Math.max(p.y, height(p.x, p.z)) + over
      return p
    })
    const comet = new T.Vector3(), look = new T.Vector3(), from = middle - 190 * Math.max(1, piece.span / 175) + 74
    let started = false
    return { name: 'flight', seconds: 3, reach: 90, shutter: 1 / 110, station: u => middle - 150 + 300 * u, move: (u, t, out) => {
      const run = T.MathUtils.clamp(u, 0, 1.15)
      course.head = Math.min(track.length, from + (piece.span + 250) * (run * .8 + run * run * .2))
      course.strength = 1
      course.walls = 1
      course.at(course.head, comet)
      through(path, run * .92 + .02, out.eye)
      out.eye.y = Math.max(out.eye.y, height(out.eye.x, out.eye.z) + 2)
      if (!started) look.copy(comet)
      started = true
      look.lerp(comet, .24)
      out.target.copy(look)
      out.roll = -side * .24 * Math.sin(Math.PI * Math.min(1, run)) + sway(t * 1.4, 3) * .02
      out.fov = 66 - 8 * Math.sin(Math.PI * Math.min(1, run))
      this.focus.copy(out.eye).lerp(comet, .5)
    } }
  }

  // The field from in front of the first row, looking back. The light comes home through it.
  private comet(): Shot {
    const { track, racers, course } = this.place, frame = makeTrackFrame()
    const front = Math.max(...racers.map(r => r.distance)), first = racers.find(r => r.distance === front)!
    const lane = first.lateral > 0 ? -1 : 1, spot = new T.Vector3()
    return { name: 'comet', seconds: 1.9, reach: 34, shutter: 1 / 80, station: () => front, move: (u, t, out) => {
      track.at(front + 9.5 - 2.2 * u, frame)
      out.eye.copy(frame.position).addScaledVector(frame.right, lane * (2.1 + .5 * u))
      out.eye.y += .62 + .1 * u
      track.at(front - 15, frame)
      out.target.copy(frame.position).addScaledVector(frame.right, lane * -.2)
      out.target.y += 1.15 - .1 * u
      out.fov = 42 - 5 * u + .2 * sway(t, 2)
      const lap = track.length, run = ease(.0, .62, u)
      course.head = u < .62 ? lap - 330 + (330 + front + 70) * run : lap
      course.strength = 1 - ease(.55, .95, u)
      course.walls = 1
      track.at(front - 8, frame)
      this.focus.copy(spot.copy(frame.position))
    } }
  }

  // The local place of a point of a car, in the world.
  private on(car: number, x: number, y: number, z: number, out: T.Vector3) {
    const model = this.cars[car]
    return model ? out.set(x, y, z).applyMatrix4(model.root.matrixWorld) : out
  }

  // A row of tailpipes at knee height.
  private pipe(): Shot {
    const low = new Set(['lancer', 'corolla', 'legacy01', 'legacy03']), open = new Set(['motorbike', 'rover', 'toggi', 'lundi'])
    const { racers, own } = this.place
    // An outside car of the back rows with a real pipe: nobody stands behind the lens.
    const car = racers.map((r, i) => ({ r, i })).filter(({ r, i }) => i && !own.includes(i) && !hasTallCab(r.car) && !open.has(r.car.id) && Math.abs(r.lateral) > 2)
      .sort((a, b) => Number(low.has(b.r.car.id)) - Number(low.has(a.r.car.id)) || a.r.distance - b.r.distance)[0]?.i ?? own[0]
    return { name: 'pipe', seconds: 1.45, reach: 26, shutter: 1 / 60, station: () => racers[car].distance, move: (u, t, out) => {
      this.cars[car]?.root.updateMatrixWorld()
      const [half, high, z] = this.cars[car]?.lamps.exhaust ?? [.5, .3, 2.1], side = racers[car].lateral > 0 ? 1 : -1
      this.on(car, side * (half + .95 - .35 * u), high + .13 + .05 * u, z + 1.75 - .3 * u, out.eye)
      this.on(car, side * (half - .25), high + .16, z - .3, out.target)
      out.eye.y += sway(t * 2, 5) * .006
      out.fov = 38 - 3 * u
      this.focus.copy(out.target)
    } }
  }

  // A front wheel, the body working above it.
  private wheel(): Shot {
    const { racers, own } = this.place, car = own[0], side = racers[car].lateral > 0 ? 1 : -1
    return { name: 'wheel', seconds: 1.45, reach: 26, shutter: 1 / 60, station: () => racers[car].distance, move: (u, t, out) => {
      this.cars[car]?.root.updateMatrixWorld()
      const axle = this.cars[car]?.axles ?? { front: -1.3, rear: 1.3, radius: .33 }, wide = this.cars[car]?.lamps.halfWidth ?? .9
      this.on(car, side * (wide + 1.62 - .16 * u), axle.radius * 1.02, axle.front - 1.6 + .62 * u, out.eye)
      this.on(car, side * (wide - .16), axle.radius * 1.32, axle.front + .28 + .12 * u, out.target)
      out.eye.y += sway(t * 2, 7) * .005
      out.fov = 35
      this.focus.copy(out.target)
    } }
  }

  // Round the player's own car, from its face to the seat behind it. The last
  // frame is the first frame of the race.
  private hero(seconds: number): Shot {
    const { racers, own } = this.place, pair = own.length > 1, from = new T.Vector3(), centre = new T.Vector3(), ahead = new T.Vector3(), right = new T.Vector3()
    const lead = racers[own[0]], tall = own.some(i => hasTallCab(racers[i].car)), outside = lead.lateral > 0 ? 1 : -1
    return { name: 'hero', seconds, reach: 30, shutter: 1 / 60, station: () => lead.distance, move: (u, t, out, cam) => {
      centre.setScalar(0)
      for (const i of own) if (this.cars[i]) centre.addScaledVector(this.cars[i].root.position, 1 / own.length)
      this.place.track.at(lead.distance, this.frame)
      ahead.copy(this.frame.forward)
      right.copy(this.frame.right)
      // Where the race wants the lens, seen from the car: turn, reach and height.
      const { eye, way } = this.own
      eye.copy(cam.position)
      way.set(0, 0, -1).applyQuaternion(cam.quaternion)
      from.copy(eye).sub(centre)
      const endReach = Math.hypot(from.dot(ahead), from.dot(right)), endTurn = Math.atan2(from.dot(right), -from.dot(ahead)), endHigh = from.y
      const home = ease(.3, 1, u), sweep = ease(-.25, 1, u)
      // Starts at the headlights on the open side of the grid.
      const turn = mix(outside * 2.62, endTurn, sweep), size = tall ? 1.3 : 1
      const reach = mix((pair ? 6.6 : 4.5) * size, endReach, home) + .5 * Math.sin(Math.PI * sweep), high = mix((tall ? 1.05 : .62) + .25 * u, endHigh, home)
      out.eye.copy(centre).addScaledVector(ahead, -Math.cos(turn) * reach).addScaledVector(right, Math.sin(turn) * reach)
      out.eye.y += high
      const far = mix(1, endReach + 11, ease(.45, 1, u))
      out.target.copy(centre)
      out.target.y += tall ? 1.3 : .72
      ahead.copy(eye).addScaledVector(way, far)
      out.target.lerp(ahead, ease(.4, 1, u))
      out.fov = mix(37, cam.fov, home)
      this.seat.copy(centre)
      this.focus.copy(centre)
      if (u >= 1) {
        // Hand over exactly.
        out.eye.copy(eye)
        out.target.copy(eye).add(way)
        out.fov = cam.fov
      }
    } }
  }
}
