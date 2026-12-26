import type { Bend } from './course'

// How high the water of one stream stands and how far it comes. Both sheets ask here, the one of High (streams.ts) and the plain one (plain.ts),
// and what they draw is the water for the wheels, the sheep and the rescue (drawn.ts). Between two bends a river lies still in a pool, runs over a sill of stones and falls into the next pool.

/** A place where somebody wades: there the water lies as level as the survey has it, whatever the river does before and after. */
export type Still = { x: number, z: number, /** Level so far out, */ r: number, /** and its own again so much farther. */ on: number }
/** A sill, how far the water falls there, how far its pool reaches, how far it lies askew. */
export type Sill = { s: number, drop: number, reach: number, slant: number, seed: number }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a: number, b: number, t: number) => (1 - t) * a + t * b
const hash = (a: number, b: number) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n) }

/** Metres from the middle to the rim of the sheet that is drawn, at the most: it runs on into the bank, and the bank hides the rest. How far it comes at one place says StreamLine.reach. */
export const sheetReach = (width: number, turn = 0) => width * 1.23 + .55 + 1.3 * Math.abs(turn)
/** The sheet lies so much over the line of the river. */
export const film = .04

/** One stream, counted in metres from its mouth. */
export class StreamLine {
  readonly length: number
  readonly main: boolean
  readonly sills: Sill[] = []
  private readonly far: Float64Array
  private readonly rim: Float64Array
  constructor(private readonly points: readonly ({ x: number, y: number, z: number } & Partial<Bend>)[], private readonly usual: number, stream: number, private readonly still: readonly Still[] = []) {
    const main = this.main = usual > 5, far = this.far = new Float64Array(points.length)
    for (let i = 1; i < points.length; i++) far[i] = far[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
    const length = this.length = far[points.length - 1]
    this.rim = Float64Array.from(points, p => sheetReach(p.width ?? usual, p.turn))
    // Sills, the further apart the flatter the valley is.
    // slant: the stones lie across the stream at an angle, hardly ever square to it.
    for (let s = 60 + 20 * hash(stream, 3); s < length - 4;) {
      const g = this.grade(s), gap = clamp((main ? .62 : .42) / Math.max(.004, g), main ? 24 : 5, 110) * (.55 + .95 * hash(s, stream))
      const seed = hash(s, stream + 3)
      if (g > .0045 && (!main || seed > .22) && this.loose(s) > .5) this.sills.push({ s, drop: Math.min(main ? .58 : .9, g * gap * .8) * (main ? .35 + .85 * seed : 1), reach: gap, slant: (hash(s, stream + 9) - .5) * (main ? 5.2 : 1.6), seed: s })
      s += gap
    }
  }
  /** Once, when the ground lies there: how far the sheet comes at each point. Steep banks pinch it, towards the source it runs out, and a brook in its gully is thin. */
  measure(height: (x: number, z: number) => number, brook: boolean) {
    const { points, far, rim, usual, length } = this, last = points.length - 1
    for (const [i, p] of points.entries()) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(last, i + 1)], width = p.width ?? usual, out = .72 * width / (Math.hypot(b.x - a.x, b.z - a.z) || 1), nx = (a.z - b.z) * out, nz = (b.x - a.x) * out
      const narrow = smooth(Math.min(height(p.x + nx, p.z + nz), height(p.x - nx, p.z - nz)) - p.y - film, -.25, 1.9)
      rim[i] = sheetReach(width, p.turn) * (1 - .33 * narrow) * (.24 + .76 * smooth(length - far[i], 0, 26)) * (brook ? 1 - .45 * smooth(p.y, 18, 55) : 1)
    }
  }
  /** Metres from the middle to the rim of the drawn sheet, here. Both sheets are cut by it. */
  reach(s: number) {
    const { far, rim } = this
    let cell = 0, end = rim.length - 1
    while (end - cell > 1) { const m = (cell + end) >> 1; if (far[m] < s) cell = m; else end = m }
    return lerp(rim[cell], rim[end], clamp((s - far[cell]) / Math.max(.01, far[end] - far[cell])))
  }
  /** The middle of the stream, its half width and how it turns. */
  here(s: number) {
    const { points, far, usual } = this, last = points.length - 1
    s = clamp(s, 0, this.length)
    let cell = 0, end = last
    while (end - cell > 1) { const m = (cell + end) >> 1; if (far[m] < s) cell = m; else end = m }
    const a = points[Math.max(0, cell - 1)], b = points[cell], c = points[cell + 1], d = points[Math.min(last, cell + 2)]
    const u = clamp((s - far[cell]) / Math.max(.01, far[cell + 1] - far[cell])), v = u * u, w = v * u
    const x = .5 * (2 * b.x + (c.x - a.x) * u + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * v + (3 * b.x - a.x - 3 * c.x + d.x) * w)
    const z = .5 * (2 * b.z + (c.z - a.z) * u + (2 * a.z - 5 * b.z + 4 * c.z - d.z) * v + (3 * b.z - a.z - 3 * c.z + d.z) * w)
    return { x, y: lerp(b.y, c.y, u), z, width: lerp(b.width ?? usual, c.width ?? usual, u), turn: lerp(b.turn ?? 0, c.turn ?? 0, u) }
  }
  grade(s: number) { return Math.max(0, (this.here(s + 14).y - this.here(s - 14).y) / Math.max(1, Math.min(this.length, s + 14) - Math.max(0, s - 14))) }
  /** 0 where the water has to lie level, 1 where it may do as it likes. */
  loose(s: number) {
    let free = 1
    if (this.still.length) { const p = this.here(s); for (const f of this.still) free *= smooth(Math.hypot(p.x - f.x, p.z - f.z), f.r, f.r + f.on) }
    return free
  }
  /** The first sill from s on upstream: the water falls over the one before it, and rests behind this one. */
  next(s: number) {
    let lo = 0, hi = this.sills.length
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.sills[m].s < s - .001) lo = m + 1; else hi = m }
    return lo
  }
  /** How far the surface stands over the line of the river, or under it: flat behind a sill, steep over it. */
  lift(s: number, next = this.next(s)) {
    let lift = 0
    for (let k = next - 1; k <= next; k++) {
      const sill = this.sills[k]
      if (!sill) continue
      const d = s - sill.s
      lift += sill.drop * (smooth(d, -.7, .7) - .5) * Math.exp(-Math.abs(d) / Math.max(3, .32 * sill.reach))
    }
    return lift && lift * smooth(s, 90, 160) * this.loose(s)
  }
}

/** What somebody has to know of the land to draw its rivers. */
export type Banks = {
  streams: readonly { points: readonly ({ x: number, y: number, z: number } & Partial<Bend>)[], width: number, brook: boolean, line: StreamLine }[]
  height(x: number, z: number): number, shoreline(x: number): number, roadEdge(x: number, z: number): number, runway: { continuation?: unknown }
}
