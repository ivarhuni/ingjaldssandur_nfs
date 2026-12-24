import { clamp, ease } from './trail'

// The cake as it feels: three soft layers on a tray, each on the one below. A
// jolt makes it wobble, a hard one leaves it leaning, and a very hard one makes
// it a little more of a pancake. And ten candles that do not like the wind: nine
// for the tens of years, and a small one for the bit. That one never goes out.

export const candles = 10, brave = 9
const stiffness = [260, 200, 150], yield_ = .012, most = [.05, .075, .10]
export interface Layer { /** Beside its place: right and back, metres. */ x: number, z: number, vx: number, vz: number, /** Where it has settled. */ rx: number, rz: number, /** How far it has slipped, 0 to 1, and which way. */ slump: number, dx: number, dz: number, /** Its height, 1 as it was baked. */ q: number, vq: number, rq: number }
const layer = (): Layer => ({ x: 0, z: 0, vx: 0, vz: 0, rx: 0, rz: 0, slump: 0, dx: 0, dz: 0, q: 1, vq: 0, rq: 1 })
const g = 9.81, hurts = .2
export type CakeEvent = { kind: 'out', candle: number } | { kind: 'lit', candle: number } | { kind: 'splat', hard: number } | { kind: 'rim', side: number }

export class Cake {
  readonly layers = [layer(), layer(), layer()]
  /** The whole of it on its tray. */
  x = 0; z = 0; vx = 0; vz = 0
  /** Each flame, 0 dark to 1. */
  readonly flame = new Float32Array(candles).fill(1)
  /** How much wax is left. */
  readonly wax = new Float32Array(candles).fill(1)
  /** Everything it has been through, 0 to 1: how far the cream has run. */
  hurt = 0
  strawberry = true
  events: CakeEvent[] = []
  /** 0 to 1: a hand, a hat or a whole grandfather between it and the wind. */
  shelter = 0
  private time = 0
  private readonly tired = Float32Array.from({ length: candles }, (_, i) => .5 + .5 * ((i * 7) % 5) / 4)
  private rimAt = -9

  /** ax right, ay up, az forward: what the rack feels. wind: metres a second round the candles. */
  update(dt: number, felt: { x: number, y: number, z: number }, wind: number) {
    this.time += dt
    // Cream gives way to a jolt and not to a long hill.
    this.slowX = ease(this.slowX, felt.x, 1.2, dt); this.slowZ = ease(this.slowZ, felt.z, 1.2, dt)
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, ax = clamp(felt.x - .7 * this.slowX, -40, 40), az = clamp(felt.z - .8 * this.slowZ, -40, 40), ay = clamp(felt.y, -50, 90)
    for (let k = 0; k < n; k++) {
      // The tray is greased with cream. It has a rim.
      const slide = Math.hypot(ax, az), grip = 5.2 * clamp(1 + ay / g, .1, 3)
      const v = Math.hypot(this.vx, this.vz)
      if (slide > grip || v > .01) {
        const rub = grip * .8
        this.vx += (-ax - (v > .001 ? this.vx / v * rub : 0)) * h; this.vz += (az - (v > .001 ? this.vz / v * rub : 0)) * h
        if (slide < grip && v < rub * h * 1.5) this.vx = this.vz = 0
        this.x += this.vx * h; this.z += this.vz * h
        const far = Math.hypot(this.x, this.z)
        if (far > .055) {
          const nx = this.x / far, nz = this.z / far, into = this.vx * nx + this.vz * nz
          this.x = nx * .055; this.z = nz * .055
          if (into > 0) { this.vx -= 1.4 * into * nx; this.vz -= 1.4 * into * nz; if (into > .25 && this.time - this.rimAt > .4) { this.rimAt = this.time; this.events.push({ kind: 'rim', side: Math.sign(nx) || 1 }) } for (const l of this.layers) { l.vx += into * nx * .7; l.vz += into * nz * .7 } }
        }
      }
      this.layers.forEach((l, i) => {
        const s = stiffness[i], damp = 6.5 - i
        l.vx += (-(l.x - l.rx) * s - l.vx * damp - ax * (.62 + .25 * i)) * h
        l.vz += (-(l.z - l.rz) * s - l.vz * damp + az * (.62 + .25 * i)) * h
        l.x += l.vx * h; l.z += l.vz * h
        const bent = Math.hypot(l.x - l.rx, l.z - l.rz)
        if (bent > yield_ + .016) { const share = (bent - yield_ - .016) / bent * h * 2.1; this.give(i, l, (l.x - l.rx) * share, (l.z - l.rz) * share) }
        const gone = Math.hypot(l.x, l.z), end = most[i] * 1.5
        if (gone > end) { l.x *= end / gone; l.z *= end / gone }
        // Squeezed from above by everything that comes to a stop.
        l.vq += ((l.rq - l.q) * 420 - l.vq * 13 - ay * (1.35 + .28 * (2 - i))) * h
        l.q = clamp(l.q + l.vq * h, .22, 1.35)
        if (l.q < l.rq * .84) { const d = (l.rq * .84 - l.q) * h * 2.6; l.rq = Math.max(.30, l.rq - d); this.hurt += d * 6 * hurts }
      })
    }
    if (ay > 34 && this.time - this.splat > .5) { this.splat = this.time; this.events.push({ kind: 'splat', hard: ay }) }
    this.burn(dt, wind, Math.hypot(ax, ay * .4, az))
  }
  private slowX = 0
  private slowZ = 0
  private splat = -9
  private burn(dt: number, wind: number, shake: number) {
    const blow = Math.max(0, wind * (1 - .72 * this.shelter) - 5) * .056 + Math.max(0, shake - 13) * .012
    for (let i = 0; i < candles; i++) {
      if (this.flame[i] <= 0) continue
      this.wax[i] = Math.max(.25, this.wax[i] - dt * .0016)
      const least = i === brave ? .22 : 0
      this.flame[i] = clamp(this.flame[i] + ((i === brave ? .9 : .30) - blow * (1.6 - .9 * this.tired[i]) * (1 + .35 * Math.sin(this.time * 2.3 + i * 1.7))) * dt, least, 1)
      if (this.flame[i] <= 0) this.events.push({ kind: 'out', candle: i })
    }
  }
  /** A layer slips a little on the cream below it, and never quite comes back. */
  private give(i: number, l: Layer, x: number, z: number) {
    const s = Math.hypot(x, z)
    this.hurt += s * hurts
    l.slump = Math.min(1, l.slump + s * hurts * (1 - .45 * l.slump) * 1.1)
    l.dx += x; l.dz += z
    const far = Math.hypot(l.dx, l.dz) || 1, keep = most[i] * l.slump / far
    if (far > .4) { l.dx *= .4 / far; l.dz *= .4 / far }
    l.rx += (l.dx * keep - l.rx) * .02; l.rz += (l.dz * keep - l.rz) * .02
  }
  /** A lantern by the way: the next dark ones catch fire again. */
  light(n: number) {
    for (let i = 0; i < candles && n > 0; i++) if (this.flame[i] <= 0) { this.flame[i] = 1; n--; this.events.push({ kind: 'lit', candle: i }) }
  }
  get lit() { let n = 0; for (const f of this.flame) if (f > 0) n++; return n }
  /** 1 as it left the kitchen, 0 a pancake. */
  get whole() {
    let lean = 0, high = 0
    this.layers.forEach(l => { lean += l.slump / 3; high += (l.rq - .30) / .70 / 3 })
    return clamp(.45 * (1 - lean) + .45 * high + .10 * (1 - clamp(this.hurt / 3)))
  }
  /** Seven tenths of what was there: enough for a clear look at it. */
  get shape(): 'tower' | 'leaning' | 'pancake' { const w = this.whole; return w > .62 ? 'tower' : w > .36 ? 'leaning' : 'pancake' }
}
