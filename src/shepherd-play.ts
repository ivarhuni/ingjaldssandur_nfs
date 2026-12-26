import { write } from './party/album'
import { FixedClock, fixedStep } from './fixed-clock'
import { HerdDog, type Lead } from './herd-dog'
import { Drone } from './herd-drone'
import { foldPlan, foldWalls, middleSlots, Sorter } from './herd-fold'
import { angle, Flock, type Sheep, type Threat } from './herd-mind'
import { road624 } from './road-624'
import { RoamDrive } from './roam-drive'
import { longest, rise, SkySight, type Narrow } from './shepherd-sky'
import { bandsAt, behind, beyondFord, beyondRoad, crossing, fieldFence, fold, ford, gapPosts, gapWall, gather, homeward, leaderAt, lookout, oldWall, quadAt, roadside, washing, type Spot } from './shepherd-land'
import type { Car, Drive, Tune } from './types'

// The round-up, without pictures: find four bands on the hill, press them together
// and down over the old walls, stand before a bus while they cross the road, wait for
// the leader at Áin, and go home to the fold with the ram behind. Sorting them at the
// gate (part 6) is written here too, but the visit ends when all of them are in. Everything the players do and
// everything that answers them is here, so that a test can play it from end to end.

export type Controls = Drive & { lift?: number }
export const flockSize = 80
export const partCount = 5
/** part: where they are, exactly. It is missing at the end and in saves from before 1.6, which know only groups: 0 the hill, 1 the road, 2 the ram. */
type Progress = { groups: 0 | 1 | 2; part?: number; completed: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const key = 'sandur.shepherd.v1'
const pending = new WeakMap<Store, string>()
let session: string | null = null
const memory: Store = { getItem: () => session, setItem: (_, s) => { session = s } }
function storage() { try { return window.localStorage } catch { return memory } }
export function shepherdProgress(store: Store = storage()): Progress {
  try {
    const value = JSON.parse(pending.get(store) ?? store.getItem(key) ?? 'null')
    if (value && typeof value.completed === 'boolean' && (value.groups === 0 || value.groups === 1 || value.groups === 2)) {
      const { groups, completed, part } = value
      return Number.isInteger(part) && part >= 1 && part <= partCount ? { groups, part, completed } : { groups, completed }
    }
  } catch { /* No saved round-up. */ }
  return { groups: 0, completed: false }
}
function save(store: Store, progress: Progress) {
  const text = JSON.stringify(progress)
  try { write(store, key, text); pending.delete(store) } catch { pending.set(store, text) }
}
/** The parts at which a save without a part begins again. */
const saved = [1, 3, 5] as const
/** The part a visit goes on from. 1 is the beginning. */
export function shepherdAt(store: Store = storage()) { const { part, groups } = shepherdProgress(store); return part ?? saved[groups] }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z)
const heading = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, a.z - b.z)
/** Metres from the middle of the bus at its stop to the quad that stands before it. */
const beforeBus = 9.6
/** The two narrow places one sees from above, and how far before its mouth the lower edge of the first picture lies. */
type Mouth = Narrow & { low: number }
const fordMouth: Mouth = { x: ford.ax, z: ford.az, dx: 0, dz: -1, low: -8 }, foldMouth: Mouth = { x: fold.x, z: fold.z + 18.4, dx: 0, dz: -1, low: -17.6 }
const none: Drive = { steer: 0, throttle: 0, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }

export interface Land { height(x: number, z: number): number; wet(x: number, z: number): boolean; inYard(x: number, z: number): boolean }
export type FilmName = 'dawn' | 'saddle' | 'bus' | 'aboard' | 'jump' | 'shake' | 'ram' | 'pants' | 'home' | 'gate' | 'song'
/** Seconds of each film. All of them run on while the flock lives, and all can be skipped. */
export const films: Readonly<Record<FilmName, number>> = { dawn: 13, saddle: 5.2, bus: 4.6, aboard: 3.2, jump: 9, shake: 5, ram: 4.4, pants: 4.6, home: 1.75, gate: 3, song: .1 }
/** What just happened, for ears and hands. */
export type Cue = 'pulse' | 'found' | 'over' | 'whistle' | 'honk' | 'leader' | 'stomp' | 'shake' | 'pants' | 'hop' | 'burst' | 'open' | 'home' | 'right' | 'wrong' | 'swing' | 'three' | 'part' | 'done'

// The way down the hill.
const way = { x: .296, z: -.955 }
const past = (s: Spot, line: Spot) => (s.x - line.x) * way.x + (s.z - line.z) * way.z
const gapMouth: Mouth = { ...gapWall.middle, dx: way.x, dz: way.z, low: -13 }
/** How far to the side of the way down through a place. */
const beside = (s: Spot, line: Spot) => (s.x - line.x) * -way.z + (s.z - line.z) * way.x

export class ShepherdPlay {
  phase: 'intro' | 'drive' | 'outro' | 'done' = 'intro'
  part = 1
  film?: { name: FilmName; t: number; long: number }
  readonly flock: Flock
  readonly dog: HerdDog
  readonly drone: Drone
  readonly run: RoamDrive
  sorter?: Sorter
  readonly cues: Cue[] = []
  /** What the ring in the world is round, what it means, and whether it is lit. */
  readonly target = { x: 0, z: 0, r: 4, kind: 'none' as 'none' | 'band' | 'post' | 'park' | 'wait' | 'run', lit: false }
  /** 0 to 1 after somebody has whistled or rung. */
  pulse = 0
  /** Seconds since a hand last did anything, and seconds in this part. */
  idle = 0
  time = 0
  clock = 0
  /** Which of the bands on the hill have been found. */
  readonly found = bandsAt.map(() => false)
  readonly bus = { on: false, x: 0, z: 0, yaw: 0, d: 0, speed: 0, horn: 0, held: false, door: 0, going: false, honks: 0 }
  /** What the ram wears since he ran through the washing. */
  pants = false
  /** Somebody in the second seat plays the dog. */
  pair = false
  /** Where he looks when he has something on his head: at whoever laughs. */
  stare = 0
  private hopRest = 0
  /** How sure the leader is of the water, 0 to 1. */
  nerve = 0
  readonly ram = { mood: 'grazes' as 'grazes' | 'stomps' | 'runs' | 'home', gap: 99 }
  /** One sheep a round-up runs off, and the dog brings it back. */
  strays = 0
  private away = 0
  /** Seconds the flock has walked between the walls with the quad behind it. */
  private together = 0
  /** Seconds somebody has had the pedal down behind the flock. */
  private driven = 0
  /** Metres the drone or quad has to give before the sheep mind. */
  readonly machine: Threat
  guided = false
  /** The picture from high above, at the ford and at the mouth of the fold. */
  readonly sky = new SkySight()
  /** Whether it has been there at this place. */
  private flown = false
  private step = 0
  private leg = 0
  private hand = 0
  private held = false
  private readonly steps = new FixedClock()
  private readonly journal: Progress
  private readonly post = { x: 0, z: 0, id: -1 }
  private readonly stop: number
  private slots: Spot[] = []
  private stuck = 0
  private wait = 0
  private readonly wake = { x: 0, z: 0 }

  constructor(resume: boolean, readonly land: Land, car: Car, tune: Tune, private readonly store: Store = storage()) {
    this.journal = shepherdProgress(store)
    this.flock = new Flock(land, { count: flockSize, seed: 11, groups: bandsAt })
    this.run = new RoamDrive({
      // The quad may go through the shallow place, and nowhere else.
      wet: (x, z) => land.wet(x, z) && !(Math.abs(x - ford.ax) < 7 && z > ford.bz - 6 && z < ford.az + 6), inYard: (x, z) => land.inYard(x, z),
    }, { ...car, topSpeed: 13.5 * 3.6, acceleration: 10.5, grip: 1.42 }, tune)
    this.drone = new Drone(lookout.x - 1.4, lookout.z - 1.2, .3)
    this.dog = new HerdDog(this.flock, lookout.x + 2.4, lookout.z + .4, land)
    this.machine = { x: this.drone.x, z: this.drone.z, vx: 0, vz: 0, reach: 12, force: .75 }
    this.flock.threats.push(this.machine)
    let stop = 6102
    while (road624.at(stop).position.x > crossing.x + 14.5) stop += .5
    this.stop = stop
    this.build()
    this.skipTo(resume ? shepherdAt(store) : 1)
    // Only the hill has the opening. Whoever comes back later on goes on where he was, without the words and the flight that begin the visit.
    if (this.part === 1) this.phase = 'intro'
    if (!resume) this.save()
  }
  /** Walls stand from the beginning; they have stood for three hundred years. */
  private build() {
    const { walls } = this.flock, [a, b] = oldWall.ends, [c, d] = gapWall.ends, [p, q] = gapPosts
    walls.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, low: oldWall.high })
    walls.push({ ax: c.x, az: c.z, bx: p.x, bz: p.z }, { ax: q.x, az: q.z, bx: d.x, bz: d.z })
    for (const [m, n] of fieldFence) walls.push({ ax: m.x, az: m.z, bx: n.x, bz: n.z })
    walls.push(...foldWalls(fold))
  }
  get safe() { let n = 0; for (const s of this.flock.sheep) if (s.kept >= 0) n++; return n }
  /** For the saga's trail: how far along they are. */
  get round() { return this.part - 1 }
  get calling() { return this.pulse > 0 }
  get distance() { const at = this.part === 1 ? this.drone : this.run; return dist(at, this.target) }
  get bearing() { const at = this.part === 1 ? this.drone : this.run; return angle(heading(at, this.target) - at.yaw) }
  get filming() { return !!this.film }
  /** The ram has it, and it is still on its way round the others. */
  get passing() { return this.part === 5 && this.leg < 3 }

  private save() {
    const done = this.phase === 'outro' || this.phase === 'done', groups = done ? 0 : Math.max(0, saved.filter(p => this.part >= p).length - 1) as Progress['groups']
    this.journal.completed ||= done
    save(this.store, { groups, ...(done ? {} : { part: this.part }), completed: this.journal.completed })
  }
  /** Begins at the beginning of a part, as if the ones before were done. 0 is the opening. */
  skipTo(part: number) {
    const { flock, run, dog, bus } = this
    this.part = clamp(Math.round(part), 1, partCount)
    this.phase = part < 1 ? 'intro' : 'drive'
    this.step = this.leg = this.time = this.nerve = this.hand = this.idle = 0
    this.flown = false
    this.sky.clear()
    this.sorter = undefined
    this.pants = this.part > 5
    this.strays = this.away = this.together = this.driven = 0
    this.dog.mood = 'heel'
    Object.assign(bus, { on: false, held: false, door: 0, going: false, honks: 0, horn: 0 })
    Object.assign(this.ram, { mood: 'grazes', gap: 99 })
    flock.goal = flock.ford = undefined
    flock.onward = false
    flock.restless = 0
    this.found.fill(this.part > 1)
    const put = (at: Spot, from: Spot & { yaw?: number }, yaw = heading(from, at)) => {
      flock.scatter([{ x: at.x, z: at.z, count: flockSize }])
      run.x = from.x; run.z = from.z; run.yaw = yaw; run.speed = run.steer = 0
      dog.x = from.x + 2.5; dog.z = from.z; dog.yaw = Math.PI - yaw
    }
    if (this.part === 1) {
      flock.scatter(bandsAt)
      Object.assign(flock.leader, { x: leaderAt.x, z: leaderAt.z, homeX: leaderAt.x, homeZ: leaderAt.z, yaw: leaderAt.yaw, act: 'stand', until: flock.clock + 5 })
      this.park(lookout)
      Object.assign(this.drone, { x: lookout.x - 1.4, z: lookout.z - 1.2, altitude: 1, yaw: heading(lookout, bandsAt[0]), vx: 0, vz: 0 })
      this.show('dawn')
    }
    if (this.part === 2) { put(gather, quadAt); this.show('saddle') }
    if (this.part === 3) { put({ x: roadside.x - 5, z: roadside.z + 14 }, { x: roadside.x - 12, z: roadside.z + 34 }); this.beginRoad() }
    if (this.part === 4) { put({ x: beyondRoad.x, z: beyondRoad.z - 40 }, { x: beyondRoad.x + 3, z: beyondRoad.z - 14 }); this.beginRiver() }
    if (this.part === 5) { put(beyondFord, behind, 0); this.beginRam() }
    if (this.part === 6) { this.allIn(true); this.beginSort() }
    this.aim()
  }
  /** The quad and the dog wait somewhere. */
  private park(at: Spot & { yaw: number }) { Object.assign(this.run, { x: at.x, z: at.z, yaw: at.yaw, speed: 0, steer: 0 }); this.dog.x = at.x + 2.4; this.dog.z = at.z + .4 }

  private show(name: FilmName) { this.film = { name, t: 0, long: films[name] } }
  private tell(cue: Cue) { if (this.cues.length < 32) this.cues.push(cue) }
  private to(part: number) { this.part = part; this.time = this.step = this.leg = this.idle = 0; this.tell('part'); this.save() }

  /** Confirm: a film ends, the round-up goes on. */
  advance() {
    if (this.phase === 'intro') { this.film = undefined; this.phase = 'drive'; this.drone.altitude = Math.max(3, this.drone.altitude) }
    else if (this.phase === 'outro') { if (this.film && this.film.t < this.film.long) this.film.t = this.film.long; else this.phase = 'done' }
    else if (this.film) this.film.t = Math.max(this.film.t, this.film.long - .9)
  }

  update(dt: number, input: Controls, second?: Drive & { up?: number }, view = 0) {
    // Afterwards they stand about and chew.
    if (this.phase === 'done') { this.flock.update(dt); return }
    if (this.phase === 'intro' && this.film && (this.film.t >= this.film.long || this.film.t > 3 && input.throttle > .5)) this.advance()
    const press = !!input.item && !this.held
    this.held = !!input.item
    if (this.phase === 'drive' && !this.film) {
      if (press) this.whistle()
      if (input.reset) this.recover()
      const busy = input.throttle > .1 || Math.abs(input.steer) > .1 || press || input.brake > .1
      this.idle = busy ? 0 : this.idle + Math.min(.1, dt)
    }
    // The second seat is the dog: its stick points where the dog runs, as seen on the screen.
    let lead: Lead | undefined
    this.pair = !!second
    if (second) {
      const right = second.steer, up = second.throttle - second.brake, s = Math.sin(view), c = Math.cos(view)
      lead = { x: s * up + c * right, z: -c * up + s * right, bark: !!second.item, down: !!second.handbrake }
    }
    this.steps.add(Math.min(.1, dt))
    while (this.steps.step()) {
      this.tick(fixedStep, input, lead)
      if (lead) lead.bark = false
      if ((this.phase as string) === 'done') break
    }
    this.steps.settle()
  }
  private recover() {
    if (this.part === 1) this.drone.reset(this.target)
    else if (this.part < 6) {
      const { middle } = this.flock, g = this.flock.goal ?? this.target, d = dist(middle, g) + 1e-6, r = middle.r + 9
      this.run.x = middle.x + (middle.x - g.x) / d * r
      this.run.z = middle.z + (middle.z - g.z) / d * r
      this.run.yaw = heading(this.run, middle)
      this.run.speed = this.run.steer = 0
    }
  }
  private whistle() {
    const { flock, dog, run } = this
    this.pulse = 1
    if (this.part === 1) { this.tell('pulse'); return }
    if (this.part === 6) { this.popcorn(); return }
    this.tell('whistle')
    flock.hark(run.x, run.z, 60)
    if (this.part === 4 && this.step === 1) this.nerve = Math.min(1, this.nerve + (flock.unrest < .2 ? .16 : 0))
    else dog.send()
  }

  // ---- hands and wheels
  /** The pedal, with a little of its own when nobody has touched anything for a quarter of a minute. */
  private gas(input: Drive) { return Math.max(input.throttle, this.idle > 15 ? .6 : 0) }
  /** Drives the quad: by hand when somebody steers, else to where a good shepherd would be. */
  private ride(dt: number, input: Drive, to: Spot, fast: number, halt = 1.5, round = true, creep = 1.6) {
    const { run, flock } = this, throttle = this.gas(input)
    this.hand = Math.abs(input.steer) > .08 ? 1.1 : Math.max(0, this.hand - dt)
    this.guided = this.hand <= 0 && throttle > .01 && input.brake < .05
    let drive: Drive = { ...none, throttle, steer: input.steer, brake: input.brake, boost: input.boost, handbrake: input.handbrake }
    // Slower the nearer they are in front of the wheels. It could not reach one if it tried.
    let room = 99
    const s = Math.sin(run.yaw), c = -Math.cos(run.yaw)
    for (const a of flock.sheep) {
      if (a.kept >= 0) continue
      const dx = a.x - run.x, dz = a.z - run.z, along = dx * s + dz * c, wide = Math.abs(dx * -c + dz * s)
      if (along > 0 && wide < 1.5 + along * .12) room = Math.min(room, along)
    }
    let cap = clamp((room - 2.6) * 1.5, 1.4, 99)
    if (this.guided) {
      let tx = to.x, tz = to.z
      const m = flock.middle, wide = m.r + 7.5, cx = run.x - m.x, cz = run.z - m.z, far = Math.hypot(cx, cz), px = to.x - m.x, pz = to.z - m.z, pd = Math.hypot(px, pz) + 1e-6
      // Round the outside, never through the middle of them.
      if (round && far < wide + 7 && far > .1 && (cx * px + cz * pz) / (far * pd) < .72) {
        const side = Math.sign(cx * pz - cz * px) || 1
        tx = run.x + (-cz * side / far) * 7 + cx / far * (wide - far) * .9
        tz = run.z + (cx * side / far) * 7 + cz / far * (wide - far) * .9
      }
      const gap = dist(run, to), err = angle(heading(run, { x: tx, z: tz }) - run.yaw)
      cap = Math.min(cap, Math.max(gap < halt ? 0 : creep, Math.min(fast * clamp(throttle * 1.4, .4), Math.max(0, gap - halt) * 1.5 + .6)) * (Math.abs(err) > .8 ? .55 : 1))
      drive = { ...none, throttle: run.speed < cap ? 1 : 0, brake: run.speed > cap + 1.5 ? .5 : 0, steer: clamp(err * 2.6, -1, 1), boost: input.boost && cap > 11 }
      if (gap < halt) drive = { ...none, handbrake: true }
      this.stuck = Math.abs(run.speed) < .4 && gap > halt + 1 ? this.stuck + dt : 0
      if (this.stuck > 3.5) { this.stuck = 0; this.recover() }
    } else if (run.speed > cap) drive.throttle = 0, drive.brake = Math.max(drive.brake, run.speed > cap + 1 ? .8 : .2)
    run.update(dt, drive)
    if (run.recovered) this.recover()
  }
  private mind(reach: number, force: number, half = .95) {
    const { machine, run, drone } = this, air = this.part === 1
    if (air) Object.assign(machine, { x: drone.x, z: drone.z, vx: drone.vx, vz: drone.vz, reach, force, half: undefined })
    else Object.assign(machine, { x: run.x, z: run.z, vx: Math.sin(run.yaw) * run.speed, vz: -Math.cos(run.yaw) * run.speed, reach, force, half })
  }

  private tick(dt: number, input: Controls, lead?: Lead) {
    this.clock += dt
    if (!this.film) this.time += dt
    this.pulse = Math.max(0, this.pulse - dt * .7)
    const { film } = this
    if (film) {
      film.t += dt
      if (film.t >= film.long && this.phase === 'drive') { this.film = undefined; this.after(film.name) }
    }
    const act = this.film || this.phase !== 'drive' ? none : input
    if (this.part === 1) this.find(dt, act)
    else if (this.part === 2) this.press(dt, act)
    else if (this.part === 3) this.road(dt, act)
    else if (this.part === 4) this.river(dt, act)
    else if (this.part === 5) this.chase(dt, act)
    else this.sort(dt, act)
    this.drive(dt)
    this.dog.update(dt, this.run, this.phase === 'drive' && this.part > 1 && this.part < 6 ? lead : undefined)
    this.flock.update(dt)
    this.watch(dt)
    this.aim(dt)
  }
  /** The picture of a narrow place from high above: once at each, when the flock is at its mouth and the quad looks through it. ahead: how far they run until the lens is up there. */
  private fly(place: Mouth, ahead = 0) {
    // A quad that the game steers may turn aside; whoever turns it away himself keeps his own picture.
    if (this.flown || dist(this.flock.middle, place) > 22 + ahead || !this.guided && !SkySight.faces(place, this.run.yaw)) return
    this.flown = true
    this.sky.begin(place, place.low)
  }
  /** The quad is at the lower edge of that picture. While it is far behind, the ones that wait at the mouth are. */
  private watch(dt: number) {
    const { place } = this.sky, { run } = this
    if (place) this.sky.update(dt, Math.max((run.x - place.x) * place.dx + (run.z - place.z) * place.dz - 1.4, (place as Mouth).low))
  }
  private after(name: FilmName) {
    if (name === 'aboard') { this.bus.going = true; this.to(4); this.beginRiver() }
    if (name === 'shake') { this.to(5); this.beginRam() }
    if (name === 'home') {
      this.allIn(false)
      // Whoever is not through the gate yet is in by the time one looks there again.
      for(const s of this.flock.sheep) if (Math.hypot(s.x - fold.x, s.z - fold.z) >= foldPlan.inner) this.house(s, true)
      this.run.speed = this.run.steer = 0
      this.phase = 'outro'
      this.show('song')
      this.tell('done')
      this.save()
    }
    if (name === 'gate') this.sorter = new Sorter(this.flock, fold)
  }

  // ---- 1. the hill at dawn
  private find(dt: number, input: Controls) {
    const { drone, flock, found } = this, b = this.nearest(), at = b >= 0 ? flock.bands[b] : gather
    // Low over them, from the far side.
    const dx = at.x - gather.x, dz = at.z - gather.z, d = Math.hypot(dx, dz) + 1e-6
    const behind = { x: at.x + dx / d * 7, z: at.z + dz / d * 7 }
    const go = this.idle > 15 ? { ...input, throttle: .6 } : input
    if (!this.film && this.phase === 'drive') drone.step(dt, go, b >= 0 ? behind : gather, at, dist(drone, at) < 26 ? 3.4 : 7)
    else if (this.film?.name === 'dawn') { const t = this.film.t; drone.altitude += ((t > 9.6 ? 3.4 : .9) - drone.altitude) * Math.min(1, dt * 1.6) }
    this.mind(13, .8)
    if (this.film || this.phase !== 'drive') this.machine.reach = 2
    flock.bands.forEach((band, i) => {
      if (!band.n || i >= found.length) return
      if (!found[i] && dist(drone, band) < band.r + (this.pulse > .5 ? 16 : 8) && !this.film && this.phase === 'drive') {
        found[i] = true
        flock.startle(drone.x, drone.z, 11, .6)
        band.errand = { x: gather.x, z: gather.z, pace: clamp(dist(band, gather) / 21, 5, 7.6), near: 9 }
        this.tell('found')
        this.idle = 0
      }
    })
    const main = flock.middle, all = found.every(Boolean)
    this.wait = all && dist(drone, gather) < 22 ? this.wait + dt : 0
    // The last ones may still be on their way: they come running while the engine starts.
    if (all && (main.n >= flockSize - 3 && dist(main, gather) < 16 || this.wait > 4 && dist(main, gather) < 24 || this.wait > 12)) {
      main.errand = undefined
      this.wait = 0
      this.to(2)
      this.park(quadAt)
      this.show('saddle')
    }
  }
  /** The band that nobody has found yet and that is nearest to the drone. */
  private nearest() {
    let best = -1, far = Infinity
    this.flock.bands.forEach((b, i) => { if (i < this.found.length && !this.found[i] && b.n) { const d = dist(b, this.drone) + (i ? 0 : -400); if (d < far) { far = d; best = i } } })
    return best
  }

  // ---- 2. together, and over the walls
  private press(dt: number, input: Drive) {
    const { flock } = this
    // Once, between the two walls, one of them has an idea of its own.
    this.together = this.leg === 1 && !this.film && dist(this.run, this.post) < 6 && Math.hypot(flock.middle.vx, flock.middle.vz) > .8 ? this.together + dt : 0
    if (this.together > 2 && !this.strays) this.runOff()
    const astray = flock.sheep.some(s => s.astray && s.kept < 0)
    if (astray && !this.away) this.strays++
    this.away = astray ? this.away + dt : 0
    // The dog goes by itself, so soon that one sees why.
    if (this.away > 1.2 && this.dog.mood !== 'fetch' && this.dog.mood !== 'led' && this.dog.mood !== 'down') { this.dog.send(); this.tell('whistle') }
    for (const b of flock.bands) if (b.n && b !== flock.middle) b.errand = { x: flock.middle.x, z: flock.middle.z, pace: 7.4, near: 4 }
    const total = flockSize - 2, far = dist(this.run, this.post)
    // They set off when the wheels are behind them, or when they have heard the engine for five seconds, and then they walk on
    // even while it swings about somewhere behind them. For somebody who has gone far away they wait.
    this.driven = this.film || this.gas(input) < .1 ? 0 : far < 6 ? Math.max(5, this.driven + dt) : this.driven + dt
    const going = this.driven >= 5 && far < 45
    if (this.leg === 0) {
      flock.goal = { x: oldWall.middle.x + way.x * 12, z: oldWall.middle.z + way.z * 12, pull: .55 }
      const over = this.count(s => past(s, oldWall.middle) > 1.5)
      if (over > 5 && !this.step) { this.step = 1; this.tell('over') }
      // The wheels behind them are enough: they set off together.
      const m = flock.middle
      m.errand = going ? { x: flock.goal.x, z: flock.goal.z, pace: 4, near: 5, gate: { ...oldWall.middle, dx: way.x, dz: way.z, half: 4 } } : undefined
      if (over >= total) { this.leg = 1; m.errand = undefined }
    } else if (this.leg === 1) {
      // While one of them is out they walk a little slower, and it stays in the picture until the dog has it.
      flock.middle.errand = going ? { x: gapWall.middle.x + way.x * 18, z: gapWall.middle.z + way.z * 18, pace: astray ? 3.3 : 4.6, near: 5, gate: { ...gapWall.middle, dx: way.x, dz: way.z, half: 1.6 } } : undefined
      flock.goal = { x: gapWall.middle.x + way.x * 18, z: gapWall.middle.z + way.z * 18, pull: .6, gate: { ...gapWall.middle, dx: way.x, dz: way.z } }
      // All of them, or all but two that have thought about it for ten seconds.
      const through = this.count(s => s.astray || past(s, gapWall.middle) > 1.5)
      this.wait = through >= total ? this.wait + dt : 0
      if (through >= flockSize || this.wait > 10) { this.leg = 2; this.wait = 0 }
    } else {
      flock.goal = { ...roadside, pull: .6 }
      flock.middle.errand = going ? { ...roadside, pace: 4.6, near: 5 } : undefined
      if (dist(flock.middle, roadside) < 17) { flock.middle.errand = undefined; this.to(3); this.beginRoad(); return }
      // Hands that do not find the gap are put down behind the flock.
      this.wait = past(this.run, gapWall.middle) < 0 ? this.wait + dt : 0
      if (this.wait > 15) { this.wait = 0; this.recover() }
    }
    if (this.film) { this.mind(6, .3); this.dogStays(dt); return }
    // They go by themselves: it stays behind all of them, and turns back for nobody.
    const g = flock.goal, gap = gapWall.middle, { post } = this, m = flock.middle, near = this.leg === 1 && past(m, gap) < 0
    const to = near ? { x: gap.x + way.x * 5, z: gap.z + way.z * 5 } : this.leg === 1 ? { x: m.x + way.x, z: m.z + way.z } : g
    const dx = m.x - to.x, dz = m.z - to.z, d = Math.hypot(dx, dz) + 1e-6, room = Math.max(4.5, m.r) + 5.5, last = -3.6
    post.x = m.x + dx / d * room; post.z = m.z + dz / d * room; post.id = -1
    let queue = false
    if (this.leg) {
      // While some are still to come it stays on this side of the wall, and never on the stones themselves.
      const there = past(post, gap), better = this.leg === 1 ? Math.min(there, last) : Math.abs(there) < 4 ? 4 : there
      post.x += way.x * (better - there); post.z += way.z * (better - there)
      queue = this.leg === 1 && there > -20
    }
    const gate = this.gapTo(post)
    // It rolls on slowly until the last one is through, as at the river, and is at the wall when the way is free.
    if (queue) {
      let n = 0, far = 0
      for (const s of flock.sheep) if (s.kept < 0 && past(s, gap) <= 1.5) { n++; far = Math.max(far, dist(s, gap)) }
      this.ride(dt, input, gate ?? post, clamp((last - .4 - past(this.run, gap)) / Math.max(.6, .1 * n, far / 5.5), 1.2, 11.5), .4, !gate, 1.2)
    }
    else this.ride(dt, input, gate ?? post, 11.5, 1.5, !gate)
    this.stones(dt)
    // The gap is the first narrow place on the way: they run together before it and fan out behind it. First the one that ran off is back.
    if (this.leg === 1 && this.strays && !astray) this.fly(gapMouth)
    else if (this.leg === 2 && past(this.run, gap) > 0) this.sky.end()
    if (astray && this.leg === 1) this.mind(6, .25)
    else this.mind(14, 1)
  }
  /** To a place on the other side of the wall that stands the way leads through the gap: first to its mouth, then down the middle. */
  private gapTo(to: Spot): Spot | undefined {
    const gap = gapWall.middle, here = past(this.run, gap), there = past(to, gap), side = Math.sign(here)
    if (here * there >= 0) return undefined
    const on = Math.abs(beside(this.run, gap)) > 1.6 ? side * Math.max(2.5, Math.abs(here) - 5) : here - side * 9
    return { x: gap.x + way.x * on, z: gap.z + way.z * on }
  }
  /** The wall that still stands stops the wheels too: they slide along it to the gap. */
  private stones(dt: number) {
    const { run } = this, gap = gapWall.middle, side = Math.abs(beside(run, gap)), gone = past(run, gap)
    if (side < gapWall.half - .8 || side > 88 || Math.abs(gone) > 1.5) return
    const push = (gone < 0 ? -1.5 : 1.5) - gone
    run.x += way.x * push; run.z += way.z * push
    run.speed *= Math.exp(-5 * dt)
  }
  /** The outermost one leaves the others, ahead and to the side, so that whoever drives behind them sees it go. */
  private runOff() {
    const { flock } = this, m = flock.middle
    let one: Sheep | undefined, far = 0
    for (const s of flock.sheep) {
      if (s.kept >= 0 || s.kind === 'leader' || s.kind === 'ram' || s.act === 'wade' || past(s, m) < -m.r * .5) continue
      const d = Math.abs(beside(s, m))
      if (d > far) { far = d; one = s }
    }
    if (!one) return
    const side = Math.sign(beside(one, m)) || 1, a = .75
    flock.stray(Math.atan2(way.x * Math.cos(a) - way.z * side * Math.sin(a), way.z * Math.cos(a) + way.x * side * Math.sin(a)), one.id)
    // Far enough for the dog to have something to do, near enough to be seen the whole time.
    one.bolt = 2.4
  }
  private dogStays(_: number) { this.run.speed *= .9 }
  private count(is: (s: Sheep) => boolean) { let n = 0; for (const s of this.flock.sheep) if (s.kept >= 0 || is(s)) n++; return n }

  // ---- 3. the bus
  private beginRoad() {
    const { bus, flock } = this
    Object.assign(bus, { on: true, d: this.stop - 78, speed: 15, held: false, door: 0, going: false, horn: 0, honks: 0 })
    flock.goal = { ...roadside, pull: .5 }
    this.drive(0)
    this.show('bus')
  }
  private drive(dt: number) {
    const { bus } = this
    if (!bus.on) return
    const left = this.stop - bus.d
    if (bus.going) bus.speed = Math.min(13, bus.speed + 4.6 * dt)
    else bus.speed = left > .05 ? Math.min(15, Math.sqrt(Math.max(0, left) * 7.6)) : 0
    bus.d += bus.speed * dt
    bus.horn = Math.max(0, bus.horn - dt)
    const p = road624.at(bus.d)
    bus.x = p.position.x; bus.z = p.position.z; bus.yaw = Math.atan2(p.forward.x, -p.forward.z)
    if (bus.going && bus.d > this.stop + 230) bus.on = false
  }
  /** Where the bus stops, along the road. */
  get halt() { return this.stop }
  /** Before the bumper of the bus. */
  get lane(): Spot { return this.along(beforeBus) }
  private readonly from = { x: 0, z: 0, yaw: 0 }
  private along(d: number): Spot { const p = road624.at(this.stop + d).position; return { x: p.x, z: p.z } }
  private road(dt: number, input: Drive) {
    const { flock, bus, run, dog } = this, { lane } = this
    flock.restless = 0
    if (this.film) {
      this.mind(8, .5)
      if (this.film.name === 'bus') { run.speed *= .95; if (this.film.t > 3.1 && !bus.honks) this.honk() }
      if (this.film.name === 'aboard') { this.makeWay(); if (this.film.t > .4) bus.going = true }
      return
    }
    const near = dist(run, lane) < 4.6
    if (this.step === 0) {
      flock.goal = { ...roadside, pull: .5 }
      bus.held = near && Math.abs(run.speed) < 1.6
      if (bus.held) { this.step = 1; this.leg = this.time; flock.goal = undefined }
      // Round the flock to the front of the bus, never through the middle of them.
      this.ride(dt, input, lane, 10, 2.2, !near)
      this.mind(near ? 5 : 12, near ? .3 : .9)
      return
    }
    // It stands before the bus, whatever anybody presses, until the last one is over.
    run.update(dt, { ...none, handbrake: true })
    run.x += (lane.x - run.x) * Math.min(1, 3 * dt); run.z += (lane.z - run.z) * Math.min(1, 3 * dt)
    run.yaw += clamp(angle(bus.yaw + Math.PI - run.yaw), -1.6 * dt, 1.6 * dt)
    run.speed = run.steer = 0
    // Behind the quad is the lane they go through; on its other side lies the dog.
    { const post = this.along(23.8); dog.guard(post.x, post.z) }
    this.mind(2.6, .2)
    // Nothing moves any more, so nobody has to fear anything: else they stand in a knot and none goes first.
    for (const s of flock.sheep) s.fear = Math.min(s.fear, .6)
    // The leader first, then all of them.
    if (this.step === 1 && this.time > this.leg + 1.6) {
      const gate = road624.at(this.stop + 19.2)
      this.step = 2
      flock.middle.errand = { x: beyondRoad.x, z: beyondRoad.z, pace: 4.8, near: 8, gate: { x: gate.position.x, z: gate.position.z, dx: gate.right.x, dz: gate.right.z, half: 1.9 } }
    }
    const over = this.count(s => s.z < crossing.z - 6), stood = this.time - this.leg
    if (over >= flockSize || stood > 22 && over >= flockSize - 3 || stood > 45) {
      dog.mood = 'heel'
      for (const s of flock.sheep) if (s.kept < 0 && s.z > crossing.z - 6) { s.x = beyondRoad.x + 6 * (s.seed - .5); s.z = crossing.z - 9 }
      Object.assign(this.from, { x: run.x, z: run.z, yaw: run.yaw })
      this.show('aboard')
      this.step = 3
    }
  }
  /** Backwards round a quarter of a circle, off the road on the side they came from, until its nose looks over the road. */
  private makeWay() {
    const { run, from } = this, round = 6, u = clamp((this.film!.t - .1) / 2.5), a = Math.PI / 2 * u * u * (3 - 2 * u)
    const bx = -Math.sin(from.yaw), bz = Math.cos(from.yaw), right = road624.at(this.stop + beforeBus).right, side = Math.sign(-bz * -right.x + bx * -right.z) || 1, sx = -bz * side, sz = bx * side
    run.x = from.x + round * (Math.sin(a) * bx + (1 - Math.cos(a)) * sx)
    run.z = from.z + round * (Math.sin(a) * bz + (1 - Math.cos(a)) * sz)
    // The nose points against the way it goes.
    run.yaw = Math.atan2(-(Math.cos(a) * bx + Math.sin(a) * sx), Math.cos(a) * bz + Math.sin(a) * sz)
    run.speed = -round * Math.PI / 2 * 6 * u * (1 - u) / 2.5
    run.steer = 0
  }
  private honk() {
    this.bus.horn = 3.4
    this.bus.honks++
    this.tell('honk')
  }

  // ---- 4. Áin
  private beginRiver() {
    const { flock } = this
    flock.ford = { ...ford, every: .4, open: false, drift: -1.75 }
    this.flown = false
    flock.goal = { x: ford.ax, z: ford.az + 1.5, pull: .6 }
    this.nerve = 0
  }
  /** Where the quad waits for the leader at the river: behind the last of them, and never nearer. */
  private get rest() { const m = this.flock.middle; return { x: ford.ax + 4, z: Math.max(ford.az + 19, m.z + m.r + 8) } }
  private river(dt: number, input: Drive) {
    const { flock, run } = this, f = flock.ford!, bank = { x: ford.ax, z: ford.az + 2 }
    const m = flock.middle
    if (this.step === 0) {
      if (m.errand && this.time > .2) m.errand = undefined
      flock.goal = { ...bank, pull: .6 }
      flock.post(bank.x, bank.z, this.post)
      this.ride(dt, input, this.post, 10.5)
      this.mind(14, 1)
      if (dist(m, bank) < 13 || this.count(s => dist(s, bank) < 14) > flockSize - 12) { this.step = 1; flock.restless = 0; m.errand = { ...bank, pace: 2.2, near: 6 } }
      return
    }
    if (this.step === 1) {
      // Now nothing helps but to wait. The closer the wheels, the less they dare.
      const away = dist(run, m), { rest } = this, left = dist(run, rest) - 2.5
      // It rolls on slowly all that time: a machine that stands still under a pedal that is down looks broken.
      this.ride(dt, input, rest, clamp(left / Math.max(.6, (1 - this.nerve) * 6.5), .8, 7), 2.5, true, .8)
      this.mind(12, .9)
      // Once it stands in its place the leader jumps within two seconds.
      const there = left < .4, calm = away > m.r + 5 && Math.abs(run.speed) < 3
      this.nerve = clamp(this.nerve + (there ? dt / (dist(flock.leader, bank) < 6.5 ? 1.5 : 1.9) : calm ? dt / 6.5 : away < m.r + 3 ? -dt / 3 : 0))
      // The crossing has its own minute, however long the way here was.
      if (this.nerve >= 1) { this.step = 2; this.time = 0; f.open = true; this.tell('leader'); this.show('jump') }
      return
    }
    this.mind(9, .55)
    // They stand in a wedge with its point in the water.
    const point = { x: ford.ax, z: ford.az - .5 }
    if (this.film) {
      run.speed *= .94
      if (this.film.name === 'shake') { m.errand = undefined; return }
      m.errand = { ...point, pace: 2.6, near: 3 }
      // The lens does not go back behind the quad from here. It goes up.
      if (this.film.t > this.film.long - rise) this.fly(fordMouth)
      return
    }
    flock.goal = { ...bank, pull: .8 }
    const over = flock.crossed
    if (this.step === 2) {
      this.fly(fordMouth)
      // The last ones want a push: the nearer the wheels, the quicker they jump, and the wedge before them drains into the string.
      let left = 0, last = bank.z
      for (const s of flock.sheep) if (!s.over && s.act !== 'wade' && s.kept < 0) { left++; last = Math.max(last, s.z) }
      const share = clamp(left / 60), to = bank.z + 1.2
      m.errand = { ...point, pace: 4.2, near: 2 }
      // To the lower edge of the picture, and from there slowly all the way down to the water: it is there with the last one, and never stands.
      const down = run.z > to
      this.post.x = down ? bank.x + 1.5 + 2.5 * share : run.x; this.post.z = down ? to : run.z; this.post.id = -1
      f.every = run.z > bank.z + 10 ? .42 : left > 27 ? .18 : .25
      // Straight at the place where they went in, so that it does not turn on the spot down there.
      const at = down ? { x: bank.x + 1, z: bank.z - 5 } : run
      this.ride(dt, input, at, clamp(Math.min(Math.max((run.z - to) / (left * f.every + 1), (run.z - bank.z - 8.4) * 1.2), run.z - last - 2.8), .6, 7.5), .3, false, .6)
      // Those on the other side go on up the slope.
      for (const s of flock.sheep) if (s.over && s.act === 'go' && s.kept < 0 && dist(s, beyondFord) > 9) { s.homeX = beyondFord.x; s.homeZ = beyondFord.z }
      if (!left || this.time > 60) {
        for (const s of flock.sheep) if (!s.over && s.act !== 'wade' && s.kept < 0) { s.over = true; s.x = ford.bx + 4 * (s.seed - .5); s.z = ford.bz - 2; s.wet = 1; s.act = 'go' }
        this.step = 3
        flock.onward = true
        m.errand = { ...beyondFord, pace: 4, near: 9 }
        flock.goal = undefined
      }
      return
    }
    m.errand = { ...beyondFord, pace: 4, near: 9 }
    // The lens comes down behind it as it goes into the water.
    if (run.z < ford.az) this.sky.end()
    // Through the water and up the bank after the last of them. It stays behind them.
    if (run.z > ford.bz - 3 && !this.leg) this.ride(dt, input, { x: ford.bx, z: ford.bz - 5 }, 6.5, 1, false)
    else { this.leg = 1; this.ride(dt, input, behind, 6.5, 2, false) }
    // Everybody is over and as wet as can be. The leader begins, and it goes through all of them.
    if (this.leg && over >= flockSize && dist(run, behind) < 5) {
      const l = flock.leader
      m.errand = undefined
      flock.hark(l.x, l.z, 60)
      flock.quake(l.x, l.z, 1.2)
      this.dog.shakeOff(2.1)
      this.show('shake')
      this.tell('shake')
    }
  }

  // ---- 5. the ram
  private beginRam() {
    const { flock } = this
    flock.ford = undefined
    flock.goal = undefined
    flock.restless = 0
    flock.middle.errand = undefined
    this.leg = this.poured = 0
    this.flown = false
    this.ram.mood = 'stomps'
    this.show('ram')
  }
  /** The one with the temper. */
  get tup() { return this.flock.sheep[1] }
  private chase(dt: number, input: Drive) {
    const { flock, run, ram, tup } = this, m = flock.middle
    this.mind(5, .3)
    if (this.film?.name === 'ram') {
      run.speed *= .93
      // He comes out of the flock, looks at the machine, and scrapes the ground.
      const s = Math.sin(run.yaw), c = -Math.cos(run.yaw), at = { x: run.x + s * 9 - c * 3, z: run.z + c * 9 + s * 3 }
      if (this.film.t < 1.2 && dist(tup, at) > 30) { tup.x = at.x + 6; tup.z = at.z }
      tup.act = 'charge'; tup.until = this.flock.clock + .2
      const far = dist(tup, at)
      tup.boltYaw = far > 1 ? Math.atan2(at.x - tup.x, at.z - tup.z) : Math.atan2(run.x - tup.x, run.z - tup.z)
      tup.paw = far < 1.4 ? Math.min(1, tup.paw + dt * 3) : 0
      if (far < 1.4) { tup.act = 'stand'; tup.pace *= .8; const off = angle(Math.atan2(run.x - tup.x, run.z - tup.z) - tup.yaw); tup.yaw += clamp(off, -4 * dt, 4 * dt); if (this.film.t > 2.6 && this.step === 0) { this.step = 1; this.tell('stomp') } }
      return
    }
    if (this.film?.name === 'home') { this.goIn(dt); return }
    if (this.film?.name === 'pants') {
      // He stops, shakes his head, and looks at us. It does not come off.
      const { t } = this.film
      run.speed *= .95
      tup.act = 'charge'; tup.rush = 0; tup.pace *= .9; tup.until = flock.clock + .2; tup.fear = 0
      if (t < .1) flock.hark(tup.x, tup.z, 40)
      tup.yaw = angle(tup.yaw + clamp(angle(this.stare - tup.yaw), -4.5 * dt, 4.5 * dt)); tup.boltYaw = tup.yaw
      if (t > .9 && t < 1 || t > 2.1 && t < 2.2) tup.shake = .8
      m.errand = { x: tup.x, z: tup.z, pace: 4, near: 6 }
      return
    }
    if (this.film) return
    tup.paw = 0
    if (this.step === 2) { this.pourIn(dt, input); return }
    // Away from him, round the others, home, and all of them after.
    let to = homeward[Math.min(this.leg, homeward.length - 1)]
    if (dist(run, to) < 9 && this.leg < homeward.length - 1) to = homeward[++this.leg]
    // Whoever drives his own way past them is on the way home just as well.
    else if (this.leg < homeward.length - 1 && run.z < to.z) to = homeward[++this.leg]
    const gap = ram.gap = dist(tup, run)
    this.ride(dt, input, to, input.boost ? 9.6 : gap > 7 ? 5 : 6.1, .5, false)
    // He trots behind and never comes near enough to touch it. When it stands, he stands, and while he is before the wheels he lets it by.
    const s = Math.sin(run.yaw), c = -Math.cos(run.yaw), before = (tup.x - run.x) * s + (tup.z - run.z) * c > 0
    const waits = gap < (before ? 6.5 : 4) || Math.abs(run.speed) < .5 && gap < 6
    tup.act = 'charge'
    if (waits) tup.pace *= Math.exp(-9 * dt)
    tup.until = flock.clock + .2
    tup.rush = waits ? 0 : gap > 8 ? 10.5 : gap > 5 ? 8.4 : Math.abs(run.speed)
    tup.fear = 0
    this.dog.guard(run.x + s * 1.3 + c * 2.7, run.z + c * 1.3 - s * 2.7)
    tup.astray = false
    ram.mood = 'runs'
    tup.boltYaw = Math.atan2(run.x - tup.x, run.z - tup.z)
    if (gap > 16) { tup.x += Math.sin(tup.boltYaw) * 3 * dt; tup.z += Math.cos(tup.boltYaw) * 3 * dt }
    if (!this.pants && (tup.x - washing.x) * washing.dx + (tup.z - washing.z) * washing.dz > 0) { this.pants = true; this.stare = this.toLens(); this.show('pants'); this.tell('pants') }
    // The whole flock runs where the fun is, once the two have come past it.
    this.wake.x = tup.x; this.wake.z = tup.z
    if (this.leg >= 3 || run.z < m.z - 18) m.errand = { x: this.wake.x + (this.wake.x - run.x) * .4, z: this.wake.z + (this.wake.z - run.z) * .4, pace: 6.4, near: 4 }
    if (this.leg >= homeward.length - 2 && run.z < homeward[homeward.length - 2].z - 4) { this.slots = middleSlots(fold, flockSize); this.step = 2; this.tell('open') }
  }
  /** Seconds since they began to run into the fold, and until the next one goes in. */
  private poured = 0
  private nextIn = 0
  /** Eighty run into the fold like water into a bowl. The quad lets them by and closes the way behind the last of them. */
  private pourIn(dt: number, input: Drive) {
    const { flock, run } = this, m = flock.middle, late = (this.poured += dt) > longest
    this.fly(foldMouth, 2.6 * Math.hypot(m.vx, m.vz))
    let last = -99
    for (const s of flock.sheep) if (s.kept < 0) last = Math.max(last, s.z)
    // First out of their way, then round behind them.
    const by = m.z < fold.z + 35 || this.poured > 7, to = by ? { x: fold.x + 1.5, z: Math.max(fold.z + 25, last + 4.5) } : { x: fold.x + 14, z: fold.z + 34 }
    this.ride(dt, input, to, by ? 5.5 : clamp(dist(run, to) / Math.max(.6, (m.z - fold.z - 35) / Math.max(2, Math.hypot(m.vx, m.vz))), 1.2, 8), 1.5, false, 0)
    this.mind(3, .1)
    { const s = Math.sin(run.yaw), c = -Math.cos(run.yaw); this.dog.guard(run.x + s * 1.3 + c * 2.7, run.z + c * 1.3 - s * 2.7) }
    this.nextIn -= dt
    this.toMouth(s => { if (this.nextIn <= 0) { this.nextIn = .125; this.house(s) } }, { pace: 6.4, near: 2.5, deep: 27 })
    if (this.safe >= 78 || late) { this.sky.clear(); this.show('home'); this.tell('home'); this.ram.mood = 'home' }
  }
  /** All that are still outside go to the mouth between the two arms; the nearest one that stands before the gate may go in. */
  private toMouth(into: (s: Sheep) => void, { pace, near, deep: stop }: { pace: number; near: number; deep: number }) {
    const { flock, run } = this, mouth = { x: fold.x - .5, z: fold.z + 32 }
    let next: Sheep | undefined, best = 1e9
    flock.goal = undefined
    for (const s of flock.sheep) {
      if (s.kept >= 0) continue
      const deep = s.z - fold.z, d = Math.hypot(s.x - fold.x, deep - 18)
      if (s.kind === 'ram') {
        // Round the quad, should it still stand in his way.
        const ox = s.x - run.x, oz = s.z - run.z, off = Math.hypot(ox, oz) + 1e-6, tx = mouth.x - s.x, tz = mouth.z - 4 - s.z, far = Math.hypot(tx, tz) + 1e-6, shy = 1.8 * clamp((5.5 - off) / 2)
        s.act = 'charge'; s.until = flock.clock + .2; s.rush = Math.min(Math.max(s.rush, 5), 7); s.boltYaw = Math.atan2(tx / far + ox / off * shy, tz / far + oz / off * shy)
      }
      if (deep < 34 && Math.abs(s.x - fold.x) < 2 + Math.max(0, deep - 18.6) * .5 && d < best) { best = d; next = s }
    }
    if (next) into(next)
    flock.middle.errand = { x: mouth.x, z: fold.z + stop, pace, near }
  }
  /** Between the quad and the lens of the chase, which is on its right side: there he looks when he stops. */
  private toLens() {
    const { run, tup } = this, s = Math.sin(run.yaw), c = -Math.cos(run.yaw), quad = Math.atan2(run.x - tup.x, run.z - tup.z)
    return quad + .7 * (Math.sign(angle(Math.atan2(-c, s) - quad)) || 1)
  }
  /** Straight on into the fold, while the quad turns aside at the last moment. */
  private goIn(dt: number) {
    const { flock, run } = this, t = this.film!.t, aside = { x: fold.x + 27, z: fold.z + 29 }, gate = { x: fold.x, z: fold.z + 18 }
    this.ride(dt, { ...none, throttle: dist(run, aside) > 3 ? 1 : 0 }, aside, 9, 2, false)
    this.mind(3, .1)
    flock.goal = undefined
    // First to the mouth between the two arms, and then in.
    const mouth = { x: fold.x - .5, z: fold.z + 32 }
    for (const s of flock.sheep) {
      if (s.kept >= 0) continue
      const deep = s.z - fold.z
      if (s.kind === 'ram') { s.act = 'charge'; s.until = flock.clock + .2; s.boltYaw = Math.atan2(mouth.x - s.x, mouth.z - s.z) }
      if (deep < 34 && Math.abs(s.x - gate.x) < 2 + Math.max(0, deep - 18.6) * .5 || t > this.film!.long - 1.2) this.house(s, t > this.film!.long - .4)
    }
    flock.middle.errand = { x: mouth.x, z: mouth.z - 2, pace: 7.4, near: 1 }
    if (t > this.film!.long - .2) this.allIn(false)
  }
  private house(s: Sheep, now = false) {
    const at = this.slots.shift() ?? { x: fold.x, z: fold.z }
    this.flock.keep(s.id, 9, at.x, at.z, fold.x + clamp((s.x - fold.x) * .3, -1.7, 1.7), fold.z + 15)
    s.haste = 1.9
    if (now) { s.x = at.x; s.z = at.z; s.viaX = NaN }
  }
  private allIn(now: boolean) {
    if (!this.slots.length) this.slots = middleSlots(fold, flockSize)
    for (const s of this.flock.sheep) if (s.kept < 0 || now && s.kept !== 8) this.house(s, now)
  }

  // ---- 6. the gate
  /** A whistle at the fold, and all of them jump, those nearest to the gate first. For no reason at all. */
  private popcorn() {
    if (this.clock < this.hopRest) return
    this.hopRest = this.clock + 1.7
    for (const s of this.flock.sheep) if (s.kept >= 0 && s.act !== 'charge') s.pop = .04 + Math.hypot(s.x - fold.x, s.z - fold.z + 14) / 26
    this.dog.bark(0)
    this.tell('hop')
  }
  private beginSort() {
    const { run } = this
    this.flock.ford = this.flock.goal = undefined
    if (dist(run, fold) > 48) { run.x = fold.x + 27; run.z = fold.z + 29; run.yaw = heading(run, fold) }
    run.speed = 0
    this.dog.x = fold.x + 9; this.dog.z = fold.z - 21.5
    this.show('gate')
  }
  private sort(dt: number, input: Drive) {
    const { sorter } = this
    this.mind(2, 0)
    this.dog.guard(fold.x + 4.5, fold.z - 19.2)
    this.run.update(dt, { ...none, handbrake: true })
    if (!sorter) return
    // One tap swings it. The pedal alone leaves most of it to the wind.
    const side = input.steer > .35 ? -1 : input.steer < -.35 ? 1 : 0
    if (this.phase === 'drive' && !this.film) {
      const was = sorter.gate
      if (side) { sorter.gate = side; this.hand = 4 } else if (input.throttle > .5 && this.hand > 0 && sorter.done >= sorter.third) sorter.gate = 0
      if (sorter.gate !== was) this.tell('swing')
    }
    this.hand = Math.max(0, this.hand - dt)
    const before = sorter.done, hands = this.hand > 0
    sorter.update(dt, hands ? sorter.done < 4 ? .8 : 0 : sorter.done < 3 ? 1 : .86)
    if (before < sorter.third && sorter.done >= sorter.third) this.tell('three')
    for (const n of sorter.news.splice(0)) { this.tell(n.right ? 'right' : 'wrong'); if (this.flock.sheep[n.id].kind === 'ram') this.tell('burst') }
    if (sorter.settled && this.phase === 'drive') { this.phase = 'outro'; this.show('song'); this.tell('done'); this.save() }
  }

  /** Where the ring lies and what it asks for. */
  private aim(dt = 0) {
    this.point()
    const { target } = this, { kind, lit, r } = target, far = this.distance
    // The place behind the flock goes along with them, on the way as at the river, so it is only shown to somebody who has been away from it for three seconds, and never beside the wheels.
    const along = kind === 'post' || kind === 'wait' && this.part === 4
    this.lost = !along || far <= 6 ? 0 : far > 12 || this.lost > 3 ? this.lost + dt : 0
    // The others until whoever drives is in them.
    target.lit = along ? this.lost > 3 : kind !== 'none' && kind !== 'run' && far >= (lit ? r : r + 1.5)
  }
  /** Seconds the quad has been away from its place behind the flock. */
  private lost = 0
  private point() {
    const { target, flock } = this
    const set = (at: Spot, r: number, kind: typeof target.kind) => { target.x = at.x; target.z = at.z; target.r = r; target.kind = kind }
    if (this.film || this.phase !== 'drive') { target.kind = 'none'; return }
    if (this.part === 1) { const b = this.nearest(); if (b >= 0) set(flock.bands[b], flock.bands[b].r + 3, 'band'); else set(gather, 9, 'wait') }
    else if (this.part === 2) set(this.post, 2.4, 'post')
    else if (this.part === 3) { if (this.step) target.kind = 'none'; else set(this.lane, 2.6, 'park') }
    else if (this.part === 4) {
      if (this.step === 1) set(this.rest, 3, 'wait')
      else if (this.step === 3 && this.leg) set(behind, 3, 'post')
      // Through the water it is straight on after the last ones. Only somebody who has left that way is shown it.
      else if (this.step === 3) set({ x: ford.bx, z: ford.bz - 5 }, 3, Math.abs(this.run.x - ford.bx) > 9 ? 'post' : 'run')
      else set(this.post, 2.4, 'post')
    }
    else if (this.part === 5) set(homeward[Math.min(this.leg, homeward.length - 1)], 3, 'run')
    else target.kind = 'none'
  }
}
