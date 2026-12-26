import * as T from 'three'
import { smallRow } from './creatures/coats'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { Beast, dogWay, near, Rig } from './creatures/rig'
import { cryOut } from './ear'
import { angle, type Flock, type Threat } from './herd-mind'
import type { FlockSetting } from './herd-body'

// The sheepdog. Alone it runs at the wheel of its people and goes where a whistle
// sends it: round the outside, behind whoever ran off, and home with it. With two
// players the second one is the dog. It never bites, it only means it.

const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export type DogMood = 'heel' | 'guard' | 'fetch' | 'press' | 'down' | 'led' | 'still'
export interface Master { x: number; z: number; /** forward is (sin yaw, -cos yaw), as for every vehicle */ yaw: number; speed: number }
/** What the second seat asks for, in the directions of the world. */
export interface Lead { x: number; z: number; bark: boolean; down: boolean }

export class HerdDog {
  x: number; z: number; yaw = 0; pace = 0; vx = 0; vz = 0
  air = 0; vy = 0; wet = 0; shake = 0
  mood: DogMood = 'heel'
  /** Whom it is after, or -1. */
  after = -1
  /** Counts up with every bark. */
  barks = 0
  readonly threat: Threat
  private clock = 0
  private jaw = 0
  private until = 0
  private idle = 9
  private side = 1
  constructor(private readonly flock: Flock, x: number, z: number, private readonly land: { wet?(x: number, z: number): boolean } = {}) {
    this.x = x
    this.z = z
    this.threat = { x, z, vx: 0, vz: 0, reach: 5, force: .3 }
    flock.threats.push(this.threat)
  }
  /** A whistle: whoever is away is brought back, and if nobody is, it presses them together from the far side. */
  send() {
    let best = -1, far = 0
    const { sheep, middle } = this.flock
    for (const s of sheep) if (s.astray && s.kept < 0) { const d = Math.hypot(s.x - middle.x, s.z - middle.z); if (d > far) { far = d; best = s.id } }
    this.after = best
    this.mood = best >= 0 ? 'fetch' : 'press'
    this.until = this.clock + (best >= 0 ? 16 : 6)
    const cross = (this.x - middle.x) * middle.vz - (this.z - middle.z) * middle.vx
    this.side = cross >= 0 ? 1 : -1
    return best >= 0
  }
  /** To a place, and there it lies and keeps its eyes on them. It moves with the place. */
  guard(x: number, z: number) { if (this.mood !== 'led' && this.mood !== 'down') this.mood = 'guard'; this.watchX = x; this.watchZ = z }
  /** It is as wet as they are: so many seconds from now it does the same. */
  shakeOff(after: number) { this.drip = after }
  private drip = 0
  private watchX = 0
  private watchZ = 0
  bark(hard = 1) {
    this.jaw = 1
    this.barks++
    this.flock.startle(this.x + Math.sin(this.yaw), this.z + Math.cos(this.yaw), 7 + 3 * hard, .32 + .2 * hard)
    cryOut('dog', this.x, 0, this.z, 7)
  }
  update(dt: number, master: Master, lead?: Lead) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .05)
    const clock = this.clock += dt, { flock, threat } = this, { middle } = flock
    let tx = this.x, tz = this.z, fast = 0
    if (lead) {
      const hand = Math.hypot(lead.x, lead.z)
      this.idle = hand > .2 || lead.bark || lead.down ? 0 : this.idle + dt
      if (this.idle < 7) this.mood = lead.down ? 'down' : 'led'
      else if (this.mood === 'led' || this.mood === 'down') this.mood = 'heel'
      if (this.mood === 'led') { tx = this.x + lead.x * 4; tz = this.z + lead.z * 4; fast = hand > .2 ? 10.5 * Math.min(1, hand) : 0 }
      if (this.mood === 'led' && fast) {
        // It is a sheepdog: never further off than where it is of use, so whoever plays it has it in the picture.
        const ex = middle.x - master.x, ez = middle.z - master.z, u = clamp(((tx - master.x) * ex + (tz - master.z) * ez) / (ex * ex + ez * ez + 1e-6))
        const qx = master.x + ex * u, qz = master.z + ez * u, o = Math.hypot(tx - qx, tz - qz), r = 9 + (middle.r - 2) * u
        if (o > r) { tx = qx + (tx - qx) / o * r; tz = qz + (tz - qz) / o * r; fast = Math.min(15, Math.max(fast, Math.abs(master.speed) * 1.05 + 2)) }
      }
      if (lead.bark) this.bark(1)
    }
    if (this.mood === 'fetch') {
      const s = flock.sheep[this.after]
      if (!s || !s.astray || clock > this.until) this.mood = 'heel'
      else {
        // Out past it, then in from behind.
        const dx = s.x - middle.x, dz = s.z - middle.z, d = Math.hypot(dx, dz) + 1e-6, ux = dx / d, uz = dz / d
        const beyond = (this.x - s.x) * ux + (this.z - s.z) * uz, wide = (this.x - s.x) * -uz + (this.z - s.z) * ux
        if (beyond < 2) { const w = Math.sign(wide || 1) * 6; tx = s.x + ux * 7 - uz * w; tz = s.z + uz * 7 + ux * w }
        else {
          tx = s.x + ux * 1.5; tz = s.z + uz * 1.5
          // It sees the dog, turns, and goes home on its own legs. No bark is needed.
          s.bolt = 0; s.alone = 20
        }
        fast = 11.5
      }
    }
    if (this.mood === 'press') {
      // Half round the back of them, low and quick, without a word.
      const go = Math.atan2(middle.vx, middle.vz), a = go + Math.PI + this.side * (1.35 - 2.7 * clamp((this.until - clock) / 6)), r = middle.r + 5
      tx = middle.x + Math.sin(a) * r
      tz = middle.z + Math.cos(a) * r
      fast = 11
      if (clock > this.until) this.mood = 'heel'
    }
    if (this.mood === 'heel') {
      const s = Math.sin(master.yaw), c = -Math.cos(master.yaw), hold = Math.abs(master.speed) < .8 ? 2.6 : 2.4
      tx = master.x - c * hold * this.sideOf(master) - s * .4
      tz = master.z + s * hold * this.sideOf(master) - c * .4
      const d = Math.hypot(tx - this.x, tz - this.z)
      fast = d < .7 ? 0 : Math.min(12.5, Math.abs(master.speed) * .96 + d * 1.5)
    }
    if (this.mood === 'guard') { tx = this.watchX; tz = this.watchZ; const d = Math.hypot(tx - this.x, tz - this.z); fast = d < .5 ? 0 : Math.min(12.5, 1 + d * 2.6 + Math.abs(master.speed) * .9) }
    if (this.mood === 'still' || this.mood === 'down') fast = 0
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz)
    if (fast > 0 && d > .15) {
      const off = angle(Math.atan2(dx, dz) - this.yaw)
      this.yaw = angle(this.yaw + clamp(off, -9 * dt, 9 * dt))
      this.pace += clamp(fast * Math.max(.12, Math.cos(clamp(off, -1.5, 1.5))) - this.pace, -26 * dt, 17 * dt)
    } else {
      this.pace = Math.max(0, this.pace - 24 * dt)
      if (this.pace < .2) {
        // It never takes its eyes off them.
        const off = angle(Math.atan2(middle.x - this.x, middle.z - this.z) - this.yaw)
        if (Math.abs(off) > .5) this.yaw = angle(this.yaw + clamp(off, -3 * dt, 3 * dt))
      }
    }
    this.vx = Math.sin(this.yaw) * this.pace
    this.vz = Math.cos(this.yaw) * this.pace
    this.x += this.vx * dt
    this.z += this.vz * dt
    // Room for the machine: it is the quicker of the two.
    const mx = this.x - master.x, mz = this.z - master.z, gap = Math.hypot(mx, mz) + 1e-6
    if (gap < 2.05) { this.x += mx / gap * Math.min(2.05 - gap, 14 * dt); this.z += mz / gap * Math.min(2.05 - gap, 14 * dt) }
    for (const s of flock.sheep) {
      const ox = this.x - s.x, oz = this.z - s.z, o = Math.hypot(ox, oz) + 1e-6
      if (o < .95) { this.x += ox / o * (.95 - o); this.z += oz / o * (.95 - o) }
    }
    if (this.air === 0) for (const w of flock.walls) {
      const ex = w.bx - w.ax, ez = w.bz - w.az, u = clamp(((this.x - w.ax) * ex + (this.z - w.az) * ez) / (ex * ex + ez * ez)), nx = this.x - w.ax - ex * u, nz = this.z - w.az - ez * u, l = Math.hypot(nx, nz)
      if (!w.open && l < .5 + this.pace * .1 && this.vx * nx + this.vz * nz < 0) { this.vy = Math.sqrt(22 * ((w.low ?? 1.0) + .3)); this.air = 1e-3 }
    }
    if (this.air > 0) { this.vy -= 11 * dt; this.air += this.vy * dt; if (this.air <= 0) this.air = this.vy = 0 }
    const wet = !!this.land.wet?.(this.x, this.z)
    if (wet) this.wet = 1
    else if (this.wet > 0) { this.wet = Math.max(0, this.wet - dt / 60); if (this.wet > .9 && this.pace < 3) { this.shake = 1; this.wet = .8 } }
    if (this.drip > 0 && (this.drip -= dt) <= 0) { this.shake = 1.6; this.wet = Math.max(this.wet, .6) }
    this.shake = Math.max(0, this.shake - dt)
    this.jaw = Math.max(0, this.jaw - dt * 5)
    const works = this.mood === 'fetch' || this.mood === 'press' || this.mood === 'led' && this.pace > 1
    // In front of them a dog that is led does not turn them back: they go where it goes.
    let ahead = 0
    if (this.mood === 'led' && flock.goal) {
      const gx = flock.goal.x - middle.x, gz = flock.goal.z - middle.z
      ahead = clamp(((this.x - middle.x) * gx + (this.z - middle.z) * gz) / (Math.hypot(gx, gz) + 1e-6) / (middle.r + 1) * 1.6)
    }
    Object.assign(threat, { x: this.x, z: this.z, vx: this.vx, vz: this.vz, reach: works ? 8.5 - 5 * ahead : 3.6, force: works ? .72 - .6 * ahead : .25 })
  }
  private sideOf(master: Master) {
    // On the side away from the flock's middle, unless it is there already.
    const { middle } = this.flock, s = Math.sin(master.yaw), c = -Math.cos(master.yaw)
    const w = (middle.x - master.x) * -c + (middle.z - master.z) * s
    if (Math.abs(w) > 6) this.side = w > 0 ? -1 : 1
    return this.side
  }
  get flockMiddle() { return this.flock }
  get open() { return Math.sin(Math.PI * Math.min(1, this.jaw)) ** .7 }
}

/** What one sees of it. */
export class DogBody {
  readonly root = new T.Group()
  readonly beast: Beast
  private readonly herd?: Herd
  private clock = 0
  constructor(private readonly dog: HerdDog, private readonly set: FlockSetting, coat = 'dogBlack', size = 1.25) {
    const pack = packOf('dog')
    this.beast = new Beast(dog.x, dog.z, dog.yaw, size, .37)
    this.beast.coat = smallRow(coat)
    this.root.name = 'Fjárhundurinn'
    if (!pack) return
    this.herd = new Herd(pack, new Rig(pack, dogWay), 1, 'dog of the round-up', pack.measure.tall, { near: 34, middle: 90, far: 700 }, set.light === 'aurora')
    this.herd.beasts.push(this.beast)
    this.root.add(this.herd.root)
  }
  private readonly stand = (x: number, z: number) => {
    const y = this.set.ground(x, z), w = this.set.water?.(x, z)
    return w === undefined ? y : Math.max(y, w - .34)
  }
  update(dt: number, eyes: readonly T.Vector3[]) {
    const { dog, beast: b } = this, clock = this.clock += dt, { middle } = dog.flockMiddle
    if (Math.hypot(b.x - dog.x, b.z - dog.z) > Math.max(3, 60 * dt)) b.fresh = true
    Object.assign(b, { x: dog.x, z: dog.z, yaw: dog.yaw, vx: dog.vx, vz: dog.vz, air: dog.air, tuck: Math.min(1, dog.air * 2.2), wet: dog.wet, shake: dog.shake > 0 ? 1 : 0, bark: dog.open })
    const rest = dog.pace < .3
    b.sit = rest && dog.mood === 'heel' ? 1 : 0
    b.lie = (dog.mood === 'down' || dog.mood === 'guard') && rest ? 1 : 0
    b.look = 1
    b.lookX = middle.x; b.lookZ = middle.z; b.lookY = b.y + .5
    b.wag = near(b.wag, rest ? 1 : .35, 4, dt)
    b.perk = near(b.perk, 1, 4, dt)
    const t = clock % 3.3
    b.blink = t < .16 ? Math.sin(Math.PI * t / .16) : 0
    this.herd?.update(dt, eyes, this.stand)
  }
  dispose() { this.herd?.dispose() }
}
