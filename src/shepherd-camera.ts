import * as T from 'three'
import { foldPlan } from './herd-fold'
import { road624 } from './road-624'
import { bandsAt, crossing, fold, ford, lookout, oldWall, washing } from './shepherd-land'
import { films, type FilmName, type ShepherdPlay } from './shepherd-play'

// The lens of the round-up. It never cuts: every film begins at the picture that
// is there and ends in the picture play goes on with. A film is a row of looks,
// each of them alive (it may follow a sheep or the bus), and flights between them.

export interface Look { eye: T.Vector3; aim: T.Vector3; fov: number }
export const look = (): Look => ({ eye: new T.Vector3(), aim: new T.Vector3(), fov: 50 })

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const soft = (u: number) => { const v = clamp(u); return v * v * v * (v * (6 * v - 15) + 10) }
const near = (a: number, b: number, rate: number, dt: number) => a + (b - a) * -Math.expm1(-rate * dt)
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const copy = (to: Look, from: Look) => { to.eye.copy(from.eye); to.aim.copy(from.aim); to.fov = from.fov }
/** What the lens may read of the world that is drawn. */
export interface Seen {
  /** Where the mouth of a sheep is. */
  muzzle(id: number, into: T.Vector3): T.Vector3
  /** Metres from the ground to the drone's camera, and the height of the bus's floor. */
  busAt(x: number, y: number, z: number, into: T.Vector3): T.Vector3
  water(x: number, z: number): number | undefined
}

export class ShepherdCamera {
  readonly now = look()
  /** Where the lens of play looks, clockwise from north: for the second seat's stick. */
  view = 0
  private readonly live = look()
  private readonly was = look()
  private readonly a = look()
  private readonly b = look()
  private film?: FilmName
  private bearing: number
  private boom = 7
  private lift = 4
  private side = 0
  /** How much the wheels climb, how high the bank behind them is, and how near they are to the old wall. */
  private climbs = 0
  private falls = 0
  private stones = 0
  private across = 0
  /** How much higher it goes to see over the brink of the bank. */
  private brink = 0
  private readonly there = look()
  private readonly high = look()
  /** The film before this one, how long ago it ended, and how far the lens turns on its way up. */
  private past?: FilmName
  private since = 0
  private round = 0
  private shake = 0
  private fresh = true
  private clock = 0
  private readonly v = new T.Vector3()
  constructor(private readonly play: ShepherdPlay, private readonly ground: (x: number, z: number) => number, private readonly seen: Seen) {
    this.bearing = play.part === 1 ? play.drone.yaw : play.run.yaw
  }
  /** A knock on the machine. */
  jolt(power: number) { this.shake = Math.max(this.shake, power) }

  update(dt: number) {
    const { play, now, live } = this
    this.clock += dt
    this.shake = Math.max(0, this.shake - dt * 2.2)
    this.follow(dt)
    const film = play.film?.name
    // Whoever comes back in the middle of the round-up may begin with a film: then there is no picture yet, and it starts behind the quad.
    const { sky } = play
    if (film !== this.film) { copy(this.was, this.fresh ? live : now); this.past = this.film; this.since = 0; this.film = film }
    this.since += dt
    // The film at the river does not go back behind the quad: its last look goes on until the lens is up there.
    if (!film && this.past === 'jump' && sky.rising && sky.share < 1) shots.jump[1].to(now, films.jump + this.since, this)
    else if (!film) copy(now, live)
    else {
      const t = play.film!.t, keys = shots[film], out = film === 'song' || film === 'shake' || film === 'home' || film === 'jump' && sky.on ? 0 : film === 'dawn' ? 2.3 : film === 'aboard' ? 1.2 : 1.5
      let k = 0
      while (k + 1 < keys.length && t >= keys[k + 1].at) k++
      const key = keys[k], u = soft((t - key.at) / Math.max(.01, key.fly))
      key.to(this.a, t, this)
      if (u < 1) {
        // Out of the look before it, or out of the picture play left behind.
        if (k) keys[k - 1].to(this.b, t, this); else copy(this.b, this.was)
        if (!k && film === 'dawn') copy(this.b, this.a)
        this.mix(now, this.b, this.a, u)
      } else copy(now, this.a)
      if (out && t > films[film] - out) this.mix(now, now, live, soft((t - films[film] + out) / out))
    }
    if (sky.share > 0) this.climb(now, sky.look(this.high, (x, z) => this.seen.water(x, z) ?? this.ground(x, z)), sky.share)
    else this.round = 0
    if (this.fresh) { this.fresh = false }
    // Never in the ground, and never in the water.
    const low = this.floor(now.eye.x, now.eye.z)
    if (now.eye.y < low) now.eye.y = low
    if (this.shake > 0) { const s = this.shake * this.shake * .16; now.eye.y += s * Math.sin(this.clock * 61); now.aim.x += s * Math.sin(this.clock * 47); now.aim.y += s * Math.sin(this.clock * 53) }
    this.view = Math.atan2(now.aim.x - now.eye.x, now.eye.z - now.aim.z)
    return now
  }
  floor(x: number, z: number) { return Math.max(this.ground(x, z) + .42, (this.seen.water(x, z) ?? -99) + .35) }
  /** Up into the sight from above and down again, as a drone goes: round what one looks at, so that it stays in the picture all the way. */
  private climb(out: Look, to: Look, share: number) {
    const u = share * share * (3 - 2 * share), a = dirA.subVectors(out.eye, out.aim), b = dirB.subVectors(to.eye, to.aim), da = a.length() || 1, db = b.length() || 1
    const y = Math.atan2(a.x, a.z), p = Math.asin(clamp(a.y / da, -1, 1)), q = Math.asin(clamp(b.y / db, -1, 1))
    // Never the other way round half way there.
    this.round += turnTo(this.round, Math.atan2(b.x, b.z) - y)
    const yaw = y + this.round * u, pitch = p + (q - p) * u, far = da * (db / da) ** u, flat = Math.cos(pitch) * far
    out.aim.lerp(to.aim, u)
    out.eye.set(out.aim.x + Math.sin(yaw) * flat, out.aim.y + Math.sin(pitch) * far, out.aim.z + Math.cos(yaw) * flat)
    out.fov += (to.fov - out.fov) * u
  }
  private mix(out: Look, a: Look, b: Look, u: number) {
    // The line of sight turns; the lens goes on an arc that lifts off for a long way.
    const far = a.eye.distanceTo(b.eye), rise = Math.min(9, far * .10) * 4 * u * (1 - u)
    const da = this.v.copy(a.aim).sub(a.eye).length(), db = this.v.copy(b.aim).sub(b.eye).length()
    dirA.copy(a.aim).sub(a.eye).divideScalar(da || 1)
    dirB.copy(b.aim).sub(b.eye).divideScalar(db || 1)
    // By the same angle in every picture: straight from one to the other it would whip round half way.
    const wide = Math.acos(clamp(dirA.dot(dirB), -1, 1)), sine = Math.sin(wide)
    if (wide > 3) dirA.lerp(dirB, u).add(this.v.set(dirB.z, .1, -dirB.x).multiplyScalar(4 * u * (1 - u)))
    else if (sine > 1e-4) dirA.multiplyScalar(Math.sin((1 - u) * wide) / sine).addScaledVector(dirB, Math.sin(u * wide) / sine)
    dirA.normalize().multiplyScalar(da + (db - da) * u)
    out.eye.lerpVectors(a.eye, b.eye, u)
    out.eye.y += rise
    out.aim.copy(out.eye).add(dirA)
    out.aim.y -= rise * .3
    out.fov = a.fov + (b.fov - a.fov) * u
  }

  /** The picture of play. */
  private follow(dt: number) {
    const { play, live: { eye, aim }, live, ground } = this, { part } = play
    const jump = !dt || this.fresh
    const ease = (a: number, b: number, rate: number) => jump ? b : near(a, b, rate, dt)
    if (part === 1) {
      const d = play.drone, y = ground(d.x, d.z) + d.altitude, band = play.target.kind === 'band' ? play.target : undefined
      this.bearing += turnTo(this.bearing, d.yaw) * (jump ? 1 : -Math.expm1(-dt * 7))
      const s = Math.sin(this.bearing), c = -Math.cos(this.bearing), fast = Math.hypot(d.vx, d.vz)
      // Above the rotors, so that whoever is under them is seen over them.
      this.boom = ease(this.boom, 5.4 + fast * .07, 3)
      eye.set(d.x - s * this.boom, y + 2.7 + d.altitude * .10, d.z - c * this.boom)
      eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 2.4)
      const ahead = 9 + d.altitude * .8
      aim.set(d.x + s * ahead, Math.max(ground(d.x + s * ahead, d.z + c * ahead) + .9, y - d.altitude * .8 - 1.6), d.z + c * ahead)
      // A band close by comes into the picture by itself.
      if (band && !play.film) { const far = Math.hypot(band.x - d.x, band.z - d.z), k = .45 * clamp((34 - far) / 20); aim.lerp(this.v.set(band.x, ground(band.x, band.z) + .6, band.z), k) }
      live.fov = ease(live.fov, 55 + Math.min(9, fast * .35), 3)
      return
    }
    const { run, flock } = play, m = flock.middle, y = ground(run.x, run.z)
    if (part === 6 || play.phase === 'outro' || play.phase === 'done') {
      // Over the gate, looking back into the fold: white to the left, dark to the right, brown towards us.
      const gate = ground(fold.x, fold.z - 14), sway = .35 * Math.sin(this.clock * .3)
      eye.set(fold.x + sway, gate + 4.7, fold.z - foldPlan.bay - 1.5)
      aim.set(fold.x, gate + .75, fold.z - 11.4)
      live.fov = 49
      this.bearing = Math.PI
      return
    }
    if (part === 5) {
      // Behind the machine and to its right: he trots between, at its heels, and hides nothing.
      this.bearing += turnTo(this.bearing, run.yaw) * (jump ? 1 : -Math.expm1(-dt * 2.2))
      const s = Math.sin(this.bearing), c = -Math.cos(this.bearing), tup = play.tup
      // Round the end of the washing line, not through it: the lens is past it before he is.
      const by = (run.x - washing.x) * washing.dx + (run.z - washing.z) * washing.dz, close = by > -12 && by < 9
      this.boom = ease(this.boom, close ? 2.8 : 8.6 + Math.min(.9, Math.abs(run.speed) * .1), close ? 1.7 : .8)
      // While it goes round the flock the lens is on the other side, so that they stay in the picture.
      this.side = ease(this.side, play.passing ? -5.8 : 5.8, 1.6)
      eye.set(run.x - s * this.boom - c * this.side, 0, run.z - c * this.boom + s * this.side)
      eye.y = Math.max(ground(eye.x, eye.z) + 2.2, y + 2.9)
      const gx = tup.x - run.x, gz = tup.z - run.z, g = Math.hypot(gx, gz) + .01, k = Math.min(g, 6) * .42 / g
      aim.set(run.x + gx * k, y + .9, run.z + gz * k)
      live.fov = 52
      return
    }
    // Behind the quad, turned a little towards the flock, higher the farther they spread.
    const want = Math.atan2(m.x - run.x, run.z - m.z), far = Math.hypot(m.x - run.x, m.z - run.z), off = clamp(turnTo(run.yaw, want), -1.25, 1.25)
    const still = play.part === 3 && play.bus.held && play.film?.name !== 'aboard' ? 1 : 0, ahead = run.yaw + off * (.42 + .3 * clamp(1 - Math.abs(run.speed) / 4)), heading = ahead + this.both(ahead)
    this.bearing += turnTo(this.bearing, heading) * (jump ? 1 : -Math.expm1(-dt * 2.6))
    const s = Math.sin(this.bearing), c = -Math.cos(this.bearing), wide = clamp((m.r - 5) / 14)
    // Up a bank it stays low and farther back, or it would look down on their helmets. Over the old wall it goes higher, away from the stones.
    const fx = Math.sin(run.yaw), fz = -Math.cos(run.yaw), slope = Math.max(ground(run.x + fx * 3.5, run.z + fz * 3.5) - y, y - ground(run.x - fx * 2.5, run.z - fz * 2.5)) / 3
    this.climbs = ease(this.climbs, clamp((slope - .16) / .3), 3)
    // Down the bank into the river the lens still stands up there: farther back it looks over the edge instead of down.
    this.falls = ease(this.falls, part === 4 ? clamp(((ground(run.x - fx * 6, run.z - fz * 6) - y) / 6 - .16) / .2) : 0, 3)
    this.stones = ease(this.stones, part === 2 && Math.abs((run.x - oldWall.middle.x) * .296 - (run.z - oldWall.middle.z) * .955 + 2) < 8 ? 1 : 0, 2)
    this.boom = ease(this.boom, 6.3 + 1.6 * wide + 1.8 * still + Math.min(1.2, Math.abs(run.speed) * .08), 1.6)
    this.lift = ease(this.lift, 2.9 + 2.2 * wide + 1.3 * still, 1.6)
    const back = this.boom + 1.8 * this.climbs + 3.2 * this.falls + .6 * this.stones, up = this.lift + (2.1 - this.lift) * .8 * this.climbs + this.stones
    eye.set(run.x - s * back, 0, run.z - c * back)
    eye.y = Math.max(y + up, ground(eye.x, eye.z) + 1.7)
    // The brink of the bank never stands between the lens and the wheels: it rises until it sees over it, but not so high that it looks down on their helmets.
    let need = eye.y
    if (part === 4) for (let u = .1; u < 1; u += .06) need = Math.max(need, y + .6 + (ground(run.x - s * back * u, run.z - c * back * u) - y - .25) / u)
    this.brink = ease(this.brink, Math.max(0, Math.min(need, y + .5 + back * .5) - eye.y), 4)
    eye.y += this.brink
    const lead = Math.min(16, Math.max(7, far * .7))
    aim.set(run.x + s * lead, 0, run.z + c * lead)
    aim.y = Math.min(y + 1.5, Math.max(y - 6, ground(aim.x, aim.z) + .6))
    live.fov = ease(live.fov, 54 + Math.min(7, Math.abs(run.speed) * .5), 3)
    // Bumper to bumper with the bus: from the other side of the road, so that eighty come straight at us behind the quad.
    this.across = clamp(this.across + (still ? 1 / 1.9 : -9) * dt)
    if (this.across > 0) {
      const at = this.there, stop = play.lane, road = road624.at(play.bus.d + 11), { right, position: p } = road, u = play.time
      at.eye.set(p.x + right.x * 11.5, 0, p.z + right.z * 11.5)
      at.eye.y = Math.max(ground(at.eye.x, at.eye.z) + 1.9, ground(stop.x, stop.z) + 2.9) + .12 * Math.sin(u * .6)
      at.aim.set(p.x + .4 * Math.sin(u * .4), ground(p.x, p.z) + .55, p.z)
      at.fov = 50
      this.mix(live, live, at, soft(this.across))
    }
  }

  /** How far the lens has to turn so that the one that ran off and the dog that fetches it are both in the picture. */
  private both(ahead: number) {
    const { play, live: { eye } } = this, one = play.part === 2 && !play.film ? play.flock.sheep.find(s => s.astray && s.kept < 0) : undefined
    if (!one) return 0
    const to = (a: { x: number; z: number }) => turnTo(ahead, Math.atan2(a.x - eye.x, eye.z - a.z)), a = to(one), b = to(play.dog), lo = Math.min(a, b), hi = Math.max(a, b), edge = .46
    return clamp(hi - lo > 2 * edge ? (hi + lo) / 2 : hi > edge ? hi - edge : lo < -edge ? lo + edge : 0, -.8, .8)
  }

  // ---- what the films need to know
  get p() { return this.play }
  get g() { return this.ground }
  get s() { return this.seen }
}
const dirA = new T.Vector3(), dirB = new T.Vector3(), spot = new T.Vector3()
type Shot = (out: Look, t: number, c: ShepherdCamera) => void
const shots: Record<FilmName, readonly { at: number; fly: number; to: Shot }[]> = {
  // The leader alone against the first light. Then the whole valley under its fog, and down to those who wait.
  dawn: [
    { at: 0, fly: 0, to(o, t, { p, s }) {
      const l = p.flock.leader
      s.muzzle(l.id, spot)
      const push = 1 - .22 * soft(t / 4.6)
      o.eye.set(l.x + 1.5 * push, spot.y - .22 + .05 * t, l.z + 2.5 * push)
      o.aim.set(l.x * .4 + spot.x * .6, spot.y - .02, l.z * .4 + spot.z * .6)
      o.fov = 37
    } },
    { at: 4.1, fly: 4.0, to(o, t, { g }) {
      // Low over their backs: the fog, the fjord, and the light behind it.
      const { x, z } = bandsAt[0], y = g(x, z), u = t - 4
      o.eye.set(x - 3 - u * .5, y + 3.4 + u * .55, z + 17 + u * .3)
      o.aim.set(x + 34, y - 11, z - 110)
      o.fov = 48
    } },
    { at: 8.5, fly: 2.7, to(o, t, { g }) {
      const y = g(lookout.x, lookout.z), a = .5 + .10 * (t - 8)
      o.eye.set(lookout.x + 6.4 * Math.sin(a), y + 1.9, lookout.z - 6.4 * Math.cos(a))
      o.aim.set(lookout.x - .3, y + 1.0, lookout.z)
      o.fov = 44
    } },
  ],
  // Everybody is together. The dog jumps up, the engine starts.
  saddle: [
    { at: 0, fly: 2.0, to(o, t, { p, g }) {
      const { x, z } = p.run, m = p.flock.middle, y = g(x, z), a = Math.atan2(m.x - x, z - m.z) + Math.PI + .5 - .13 * t
      o.eye.set(x + 5.4 * Math.sin(a), y + 1.35 + .1 * t, z - 5.4 * Math.cos(a))
      o.aim.set(x + (m.x - x) * .12, y + 1.0, z + (m.z - z) * .12)
      o.fov = 46
    } },
  ],
  // Something yellow comes round the bend, far too fast for its horn.
  bus: [
    { at: 0, fly: 1.5, to(o, t, { p, g }) {
      const { bus } = p, c = crossing
      o.eye.set(c.x - 5 + .5 * t, g(c.x - 5, c.z + 8) + 1.5, c.z + 8.5)
      o.aim.set(bus.x, bus.on ? g(bus.x, bus.z) + 1.5 : 30, bus.z)
      o.fov = 40
    } },
  ],
  // From the roadside: the quad backs away, and the bus drives on. The lens crosses the road before the bus does,
  // so that it is on the quad's own side and nothing yellow comes between them when play goes on.
  aboard: [
    { at: 0, fly: 1.4, to(o, t, { p, g, s }) {
      const { right, position: q } = road624.at(p.halt + 26), x = q.x - right.x * 11.5, z = q.z - right.z * 11.5, { run } = p
      o.eye.set(x, Math.max(g(x, z) + 1.9, g(q.x, q.z) + 2.6), z)
      s.busAt(0, 1.3, -1, o.aim)
      o.aim.lerp(spot.set(run.x, g(run.x, run.z) + .9, run.z), .55 + .4 * soft((t - .6) / 1.8))
      o.fov = 50
    } },
  ],
  // Down at the water. One jumps, and everybody sees it.
  jump: [
    { at: 0, fly: .9, to(o, t, { p, g, s }) {
      const l = p.flock.leader, w = s.water(ford.ax, (ford.az + ford.bz) / 2) ?? g(ford.ax, ford.az)
      o.eye.set(ford.ax + 6.4, w + .75, ford.az - 8 - .5 * t)
      o.aim.set(l.x, Math.max(g(l.x, l.z), w) + .55 + l.air, l.z)
      o.fov = 40
    } },
    // From the other bank: a string of heads through the water, straight at us.
    { at: 3.3, fly: 1.8, to(o, t, { p, g, s }) {
      // The lens swims before the leader, and behind him comes the whole string.
      const l = p.flock.leader, w = s.water(ford.ax, (ford.az + ford.bz) / 2) ?? g(ford.ax, ford.az), z = Math.max(ford.bz + 1, l.z)
      o.eye.set(ford.bx - 2.3, Math.max(w + .62, g(ford.bx - 2.3, z - 5) + .55), z - 5)
      o.aim.set(l.x + .3, w + .42 + .04 * (t - 3.3), z + 1.5)
      o.fov = 44
    } },
  ],
  // Eighty wet sheep, and the low sun behind them. One begins.
  shake: [
    { at: 0, fly: 1.1, to(o, t, { p, g, s }) {
      const l = p.flock.leader
      s.muzzle(l.id, spot)
      // Over the backs of those that stand between.
      o.eye.set(l.x + 1.2, g(l.x + 1.2, l.z + 3.3) + 1.85, l.z + 3.3 - .08 * t)
      o.aim.set(l.x * .6 + spot.x * .4, g(l.x, l.z) + .85, l.z)
      o.fov = 38
    } },
    { at: 2.2, fly: 1.5, to(o, t, { p, g }) {
      const m = p.flock.middle, far = Math.max(8, m.r + 5.5) - .5 * (t - 2.2), y = g(m.x, m.z)
      o.eye.set(m.x + 3.5, Math.max(g(m.x + 3.5, m.z + far) + 1.2, y + 2.3 + .2 * (t - 2.2)), m.z + far)
      o.aim.set(m.x, y + .8, m.z)
      o.fov = 50
    } },
  ],
  // He has had enough of that machine.
  ram: [
    { at: 0, fly: 1.2, to(o, t, { p, g }) {
      const { tup, run } = p, dx = run.x - tup.x, dz = run.z - tup.z, d = Math.hypot(dx, dz) + .01, y = g(tup.x, tup.z)
      o.eye.set(tup.x + dx / d * (3.3 - .2 * t) - dz / d * 1.1, y + 1.3, tup.z + dz / d * (3.3 - .2 * t) + dx / d * 1.1)
      o.aim.set(tup.x, y + .72, tup.z)
      o.fov = 42
    } },
  ],
  // He has run through somebody's washing.
  pants: [
    { at: 0, fly: .8, to(o, t, { p, g, s }) {
      const { tup } = p, a = p.stare + .10 - .05 * t, far = 2.75 - .15 * t, y = g(tup.x, tup.z)
      s.muzzle(tup.id, spot)
      o.eye.set(spot.x + Math.sin(a) * far, y + .95, spot.z + Math.cos(a) * far)
      o.aim.set(spot.x * .6 + tup.x * .4, spot.y * .5 + (y + 1.02) * .5, spot.z * .6 + tup.z * .4)
      o.fov = 38
    } },
  ],
  // The whole valley's flock pours into the fold. The lens goes up behind them and round the right side, until it looks back over the full ring.
  home: [
    { at: 0, fly: 1.7, to(o, t, { g }) {
      const y = g(fold.x, fold.z), u = clamp(t / films.home), v = u * u * (3 - 2 * u), a = 2.72 * v, far = 38 - 13 * v, z = fold.z + 14 - 12 * v
      o.eye.set(fold.x + far * Math.sin(a), y + 9 + 1.5 * v, z + far * Math.cos(a))
      o.aim.set(fold.x, y + .4, z)
      o.fov = 50
    } },
  ],
  gate: [
    { at: 0, fly: 1.5, to(o, t, { g }) {
      const y = g(fold.x, fold.z)
      o.eye.set(fold.x + 2 - 1.2 * t, y + 9, fold.z - 12 - 3 * t)
      o.aim.set(fold.x, y, fold.z)
      o.fov = 50
    } },
  ],
  // Up over the full ring, until all of them, those who sing at the rail and the farm are in the picture.
  song: [
    { at: 0, fly: 2.6, to(o, t, { g }) {
      const y = g(fold.x, fold.z), a = -.95 + .045 * t, far = 23
      o.eye.set(fold.x + far * Math.sin(a), y + 11 + .35 * t, fold.z - far * Math.cos(a))
      o.aim.set(fold.x + 2, y - .3, fold.z + 1)
      o.fov = 46
    } },
  ],
}
