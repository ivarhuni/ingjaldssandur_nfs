import type { PerspectiveCamera } from 'three'
import type { Impact } from './impact-events'

// Lattice hash for seeded value noise. Integer mixing keeps two runs with
// the same seed and the same render steps on identical samples. The result
// is a small integer, so a call never boxes a double on the frame path.
function lattice(seed:number, channel:number, index:number) {
  let h = Math.imul(index ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(channel + 1, 0xc2b2ae35)
  h ^= h >>> 13
  h = Math.imul(h, 0x27d4eb2f)
  h ^= h >>> 16
  return h >>> 2
}
const unit = 2 / 0x3fffffff

// Channel rates: two octaves each for sway, lift and roll, then the buzz.
const rates = [16, 31, 16, 31, 16, 31, 30] as const

const smooth = (u:number) => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u)

// A one-shot excursion: out over `rise`, home over `fall`. A new pulse
// during an old one starts from the current value, so the lens never jumps.
class Pulse {
  value = 0
  private from = 0
  private peak = 0
  private rise = 1
  private fall = 1
  private age = Infinity

  fire(amount:number, rise:number, fall:number) {
    if (!(amount > 0)) return
    this.from = this.value
    this.peak = Math.max(amount, this.value)
    this.rise = Math.max(1e-3, rise)
    this.fall = Math.max(1e-3, fall)
    this.age = 0
  }

  step(dt:number) {
    if (this.age === Infinity) return
    this.age += dt
    const { age, rise, fall } = this
    if (age < rise) this.value = this.from + (this.peak - this.from) * smooth(age / rise)
    else if (age < rise + fall) this.value = this.peak * (1 - smooth((age - rise) / fall))
    else this.clear()
  }

  clear() {
    this.value = this.from = this.peak = 0
    this.age = Infinity
  }
}

const lateralCap = .3, verticalCap = .2, rollCap = Math.PI / 180, rumbleCap = .008
const decay = 1.6

// Camera response to impacts, landings and road texture. Trauma squared
// scales seeded noise, so small knocks stay subtle and big ones read at
// once. `apply` runs after every camera branch has placed and aimed the
// lens; the director, loops, the descent rig and jumps need no knowledge of it.
export class CameraTrauma {
  /** 0..1, set every frame by the caller. Adds a fine road buzz. */
  rumble = 0
  private level = 0
  private time = 0
  private readonly kickPulse = new Pulse()
  private readonly thumpPulse = new Pulse()
  private readonly punchPulse = new Pulse()
  private x = 0
  private y = 0
  private z = 0
  private tilt = 0
  private widen = 0
  private readonly noise = new Float64Array(7)

  constructor(private readonly seed = 1) {}

  /** Current trauma, 0..1. */
  get trauma() { return this.level }
  /** Degrees to add to the camera's field of view this frame. */
  get fov() { return this.widen }
  /** Camera-space offsets of the last update, in metres and radians. */
  get lateral() { return this.x }
  get vertical() { return this.y }
  get back() { return this.z }
  get roll() { return this.tilt }

  add(amount:number) {
    if (amount > 0) this.level = Math.min(1, this.level + amount)
  }

  /**
   * Respond to an impact event as the lens of `seat`. A seat event belongs
   * to that lens; a world event reaches it by distance. An explicit shake,
   * kick or punch on the event overrides the defaults.
   */
  hear(e:Readonly<Impact>, seat:number, lens:Readonly<{x:number, y:number, z:number}>) {
    if (e.seat >= 0 && e.seat !== seat) return
    const own = e.seat === seat
    let shake = e.shake
    if (!shake) {
      if (own) shake = e.kind === 'crash' ? .25 + .45 * e.intensity : e.kind === 'landing' ? .15 + .35 * e.intensity : .6 * e.intensity
      else {
        const dx = e.x - lens.x, dy = e.y - lens.y, dz = e.z - lens.z
        const reach = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / 30)
        shake = .6 * e.intensity * reach * reach
      }
    }
    this.add(shake)
    if (!own) return
    if (e.kind === 'landing') this.thump(.12 * e.intensity)
    this.kick(e.kick)
    this.punch(e.punch)
  }

  /** Pull the lens back: out in 120 ms, home in 300 ms. */
  kick(metres:number) { this.kickPulse.fire(metres, .12, .3) }

  /** The same shape as `kick`, downward. Landings use it. */
  thump(metres:number) { this.thumpPulse.fire(metres, .12, .3) }

  /** Widen the field of view, by default out in 80 ms and home in 250 ms. */
  punch(degrees:number, seconds = .08) { this.punchPulse.fire(degrees, seconds, .25) }

  update(dt:number, enabled:boolean) {
    if (!enabled) {
      this.reset()
      return
    }
    // A paused render clock holds the current pose.
    if (!(dt > 0)) return
    this.time += dt
    this.level = Math.max(0, this.level - decay * dt)
    // Rounding leaves a residue after many small steps. End the shake cleanly.
    if (this.level < 1e-9) this.level = 0
    this.kickPulse.step(dt)
    this.thumpPulse.step(dt)
    this.punchPulse.step(dt)
    const shake = this.level * this.level
    const { seed, time } = this
    const buzz = Math.max(0, Math.min(1, this.rumble))
    // Two octaves, 16 Hz and 31 Hz, on three decorrelated channels. The
    // faster one roughens the sway without reading as a vibrating sine.
    const n = this.noise
    // Smoothstep value noise in [-1, 1], inline so no sample is boxed.
    for (let c = shake ? 0 : 6; c < (buzz ? 7 : 6); c++) {
      const t = time * rates[c], i = Math.floor(t), u = t - i
      const a = lattice(seed, c, i), b = lattice(seed, c, i + 1)
      n[c] = (a + (b - a) * u * u * (3 - 2 * u)) * unit - 1
    }
    let x = 0, y = 0, tilt = 0
    if (shake) {
      x = lateralCap * shake * (.65 * n[0] + .35 * n[1])
      y = verticalCap * shake * (.65 * n[2] + .35 * n[3])
      tilt = rollCap * shake * (.65 * n[4] + .35 * n[5])
    }
    if (buzz) y += rumbleCap * buzz * n[6]
    this.x = x
    this.y = y - this.thumpPulse.value
    this.z = this.kickPulse.value
    this.tilt = tilt
    this.widen = this.punchPulse.value
  }

  /**
   * Offset an already aimed camera in its own frame. `roll` scales the
   * tilt (0 keeps a level horizon) and `travel` scales every translation.
   */
  apply(cam:PerspectiveCamera, roll = 1, travel = 1) {
    const q = cam.quaternion
    const { x: qx, y: qy, z: qz, w: qw } = q
    if (this.x || this.y || this.z) {
      // The lens's own axes, from the rotation matrix of its quaternion,
      // written inline so the frame path stays free of temporaries.
      const sx = this.x * travel, sy = this.y * travel, sz = this.z * travel
      const p = cam.position
      p.x += sx * (1 - 2 * (qy * qy + qz * qz)) + sy * 2 * (qx * qy - qz * qw) + sz * 2 * (qx * qz + qy * qw)
      p.y += sx * 2 * (qx * qy + qz * qw) + sy * (1 - 2 * (qx * qx + qz * qz)) + sz * 2 * (qy * qz - qx * qw)
      p.z += sx * 2 * (qx * qz - qy * qw) + sy * 2 * (qy * qz + qx * qw) + sz * (1 - 2 * (qx * qx + qy * qy))
    }
    if (this.tilt && roll) {
      // Post-multiply by a turn about the viewing axis, as rotateZ does.
      const half = .5 * this.tilt * roll, s = Math.sin(half), c = Math.cos(half)
      q.set(qx * c + qy * s, qy * c - qx * s, qz * c + qw * s, qw * c - qz * s)
    }
  }

  reset() {
    this.level = this.time = this.rumble = 0
    this.x = this.y = this.z = this.tilt = this.widen = 0
    this.kickPulse.clear()
    this.thumpPulse.clear()
    this.punchPulse.clear()
  }
}
