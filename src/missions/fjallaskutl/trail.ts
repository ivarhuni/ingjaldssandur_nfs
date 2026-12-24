// The way over the mountain, as pure maths: along the edge of the plateau five
// hundred metres above Ingjaldssandur, down the scree of its north ridge, over
// a boulder field, through the heath and out on the sand to Sæból. s is metres
// along it, lat metres to the right of its middle.

export interface Land { height(x: number, z: number): number }
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)

const points: readonly (readonly [number, number])[] = [
  [-1968, -926], [-1800, -960], [-1700, -1012], [-1614, -1098], [-1592, -1250], [-1600, -1400], [-1640, -1560], [-1694, -1690],
  [-1706, -1800], [-1714, -1920], [-1722, -2050], [-1720, -2190], [-1700, -2310], [-1682, -2410],
  [-1630, -2492], [-1535, -2553], [-1420, -2598], [-1300, -2638], [-1190, -2674],
  [-1080, -2694], [-900, -2702], [-740, -2700], [-630, -2684],
]
export const step = .5
const px: number[] = [], pz: number[] = [], marks: number[] = []
{
  // Catmull-Rom through the points, then even steps along it.
  const fine: [number, number, number][] = [], n = points.length, at = (i: number) => points[clamp(i, 0, n - 1)]
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 80; k++) {
    const t = k / 80, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
    const f = (j: 0 | 1) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
    fine.push([f(0), f(1), k ? -1 : i])
  }
  fine.push([points[n - 1][0], points[n - 1][1], n - 1])
  let far = 0, next = 0
  fine.forEach((p, i) => {
    const q = fine[i - 1], d = q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0
    while (q && next <= far + d) { const t = (next - far) / d; px.push(mix(q[0], p[0], t)); pz.push(mix(q[1], p[1], t)); next += step }
    far += d
    if (p[2] >= 0) marks[p[2]] = far
  })
}
export const count = px.length, length = (count - 1) * step
const fx = new Float32Array(count), fz = new Float32Array(count), bend = new Float32Array(count)
for (let i = 0; i < count; i++) {
  const a = Math.max(0, i - 3), b = Math.min(count - 1, i + 3), dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz) || 1
  fx[i] = dx / l; fz[i] = dz / l
}
for (let i = 0; i < count; i++) { const a = Math.max(0, i - 6), b = Math.min(count - 1, i + 6); bend[i] = (fx[a] * fz[b] - fz[a] * fx[b]) / Math.max(step, (b - a) * step) }
const read = (t: ArrayLike<number>, s: number) => { const v = clamp(s / step, 0, count - 1.001), i = Math.floor(v); return mix(t[i], t[i + 1], v - i) }
export interface Spot { x: number, z: number, fx: number, fz: number }
/** A place on the way: right of it is (-fz, fx). */
export function spotAt(s: number, lat: number, out: Spot = { x: 0, z: 0, fx: 0, fz: 0 }) {
  const a = read(fx, s), b = read(fz, s), l = Math.hypot(a, b) || 1
  out.fx = a / l; out.fz = b / l
  out.x = read(px, s) - out.fz * lat; out.z = read(pz, s) + out.fx * lat
  return out
}
export const curveAt = (s: number) => read(bend, s)

// ---- the parts ----
export type PartId = 'start' | 'wall' | 'bog' | 'crag' | 'snow' | 'rim' | 'scree' | 'rocks' | 'heath' | 'sand'
export interface Part { id: PartId, from: number, to: number, /** Metres a second for whoever just holds on. */ pace: number, /** Half the width that carries. */ half: number, /** How much one has to balance. */ narrow: number }
/** Over the clouds it gets dark: here one world ends and the next begins. */
export const cloudAt = marks[7]
/** And here it begins again, below the cloud and in the dark. */
export const nightAt = marks[8] + 54
const beach = marks[18] + 24
export const parts: readonly Part[] = [
  { id: 'start', from: 0, to: 56, pace: 8, half: 3, narrow: 0 },
  { id: 'wall', from: 56, to: 160, pace: 6, half: .46, narrow: .8 },
  { id: 'bog', from: 190, to: 292, pace: 6.4, half: .42, narrow: .55 },
  { id: 'crag', from: 326, to: 470, pace: 4.6, half: 2.3, narrow: .15 },
  { id: 'snow', from: 514, to: 650, pace: 5.2, half: 1.5, narrow: .35 },
  { id: 'rim', from: 676, to: cloudAt - 14, pace: 9.5, half: 1.25, narrow: .7 },
  { id: 'scree', from: nightAt + 4, to: marks[11] - 40, pace: 14, half: 8, narrow: .1 },
  { id: 'rocks', from: marks[11] - 6, to: marks[13] - 8, pace: 5.6, half: 1.5, narrow: .3 },
  { id: 'heath', from: marks[13], to: beach, pace: 15, half: 3, narrow: 0 },
  { id: 'sand', from: beach, to: length, pace: 10, half: 13, narrow: 0 },
]
export const part = (id: PartId) => parts.find(p => p.id === id)!
export function partAt(s: number) { let at = parts[0]; for (const p of parts) if (s >= p.from) at = p; return at }
/** 0 on the open ground between two parts, 1 well inside one. */
export const within = (p: Part, s: number, soft = 4) => smooth(p.from, p.from + soft, s) * smooth(p.to, p.to - soft, s)

/** Edges that ask for a hop: where it starts, where it comes down. */
export interface Hop { at: number, to: number, /** 0 to 1. */ big: number, id: PartId }
export const hops: Hop[] = []
const wall = part('wall'), bog = part('bog'), crag = part('crag'), snow = part('snow'), rim = part('rim'), scree = part('scree'), rocks = part('rocks'), heath = part('heath'), sand = part('sand')

// The wall has fallen in two places.
export const breaks: readonly number[] = [wall.from + 34, wall.from + 70]
for (const b of breaks) hops.push({ at: b - 1.9, to: b + 2.1, big: .3, id: 'wall' })
/** Planks over the bog: from, to, and how far beside the middle. */
export const planks: { from: number, to: number, lat: number, dip: number }[] = []
for (let s = bog.from + 1, i = 0; s < bog.to - 5; i++) {
  const long = 5.6 + 1.7 * ((i * 7) % 3), gap = i % 3 === 2 ? 1.5 : .5
  planks.push({ from: s, to: Math.min(bog.to, s + long), lat: .26 * Math.sin(i * 2.1), dip: 0 })
  if (gap > 1) hops.push({ at: s + long - .95, to: s + long + gap + 1.0, big: .3, id: 'bog' })
  s += long + gap
}
/** The steps the water falls over. */
export const stair: { at: number, up: number }[] = []
export const cragHigh = 13.2
for (let i = 0; i < 11; i++) { const at = crag.from + 8 + i * 7.1; stair.push({ at, up: cragHigh / 11 }); hops.push({ at: at - 1.05, to: at + 1.15, big: .5, id: 'crag' }) }
const cragTop = crag.from + 8 + 11 * 7.1 - 3
/** Two clefts in the snow, with a bridge each: middle and half width. */
export const clefts: readonly (readonly [at: number, half: number])[] = [[snow.from + 42, 7], [snow.from + 98, 9]]
/** Boulders: s, lat, how wide, how high above the brook. */
export const boulders: { s: number, lat: number, r: number, up: number }[] = []
for (let s = rocks.from + 6, i = 0; s < rocks.to - 5; i++) {
  const r = 2.0 + 1.0 * ((i * 5) % 4) / 3, up = 1.15 + .55 * Math.sin(i * 1.9) + .25 * Math.sin(i * 4.1)
  boulders.push({ s: s + r, lat: .5 * Math.sin(i * 2.7), r, up })
  const gap = .95 + .6 * ((i * 3) % 5) / 4
  hops.push({ at: s + 2 * r - 1.0, to: s + 2 * r + gap + 1.05, big: .4, id: 'rocks' })
  s += 2 * r + gap
}
hops.pop()
/** Ledges in the scree. */
export const ledges: readonly number[] = [scree.from + 84, scree.from + 168, scree.from + 250]
for (const at of ledges) hops.push({ at: at - .6, to: at + 9, big: .6, id: 'scree' })
/** Humps in the heath that throw. */
export const humps: readonly (readonly [at: number, high: number])[] = [[heath.from + 70, 1.0], [heath.from + 158, 1.25], [heath.from + 262, 1.1], [heath.from + 366, 1.5]].filter(h => h[0] < heath.to - 50) as [number, number][]
for (const [at] of humps) hops.push({ at: at - .3, to: at + 11, big: .8, id: 'heath' })
hops.sort((a, b) => a.at - b.at)

const wobbly = (s: number) => Math.sin(s * 1.7) * .5 + Math.sin(s * 3.9 + 1) * .3 + Math.sin(s * 7.3 + 2) * .2
/** The middle of what carries, metres beside the middle of the way. */
export function lineAt(s: number) {
  if (s > bog.from - 3 && s < bog.to + 3) { let best = 0, near = 9; for (const p of planks) { const d = s < p.from ? p.from - s : s > p.to ? s - p.to : 0; if (d < near) { near = d; best = p.lat } } return best * within(bog, s, 3) }
  if (s > rocks.from - 2 && s < rocks.to + 2) { let best = 0, near = 9; for (const b of boulders) { const d = Math.abs(s - b.s) - b.r; if (d < near) { near = d; best = b.lat } } return best }
  if (s > crag.from && s < cragTop) return .8
  return 0
}
/** Half the width that carries, here. */
export function halfAt(s: number) {
  const p = partAt(s)
  if (p.id === 'rim') return p.half + .7 * Math.sin(s * .05) ** 2
  if (p.id === 'snow') { let k = 5; for (const [at, half] of clefts) k = Math.min(k, mix(1.25, 5, smooth(half - 1, half + 5, Math.abs(s - at)))); return k }
  if (p.id === 'crag') return mix(2.6, 1.1, smooth(cragTop + 12, cragTop + 22, s))
  return mix(3, p.half, within(p, s, 5))
}

/** How far the skin reaches to either side, and how much of it follows the way exactly. */
export const reach = 19
const inner: Readonly<Record<PartId, number>> = { start: 5, wall: 5, bog: 7, crag: 3.3, snow: 7.5, rim: 2.6, scree: 9, rocks: 7, heath: 6.4, sand: 14 }
const around: Spot = { x: 0, z: 0, fx: 0, fz: 0 }
const near_ = new Map<number, number[]>(), room = 16, key = (i: number, j: number) => i * 4096 + j
for (let i = 0; i < count; i += 2) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
  const k = key(Math.floor(px[i] / room) + a, Math.floor(pz[i] / room) + b), list = near_.get(k)
  if (list) list.push(i); else near_.set(k, [i])
}
/** The nearest place on the way, if there is one within a stone's throw. */
export function nearest(x: number, z: number): { s: number, lat: number } | undefined {
  const list = near_.get(key(Math.floor(x / room), Math.floor(z / room)))
  if (!list) return undefined
  let best = Infinity, at = 0
  for (const i of list) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < best) { best = d; at = i } }
  const dx = x - px[at], dz = z - pz[at]
  return { s: clamp(at * step + dx * fx[at] + dz * fz[at], 0, length), lat: -dx * fz[at] + dz * fx[at] }
}

export class Trail {
  /** How high the middle of the way lies, and how it leans to the right, metres a metre. */
  readonly level = new Float32Array(count)
  readonly tilt = new Float32Array(count)
  /** Bridges that have come down: 0 whole, 1 gone. */
  readonly fallen = [0, 0]
  /** A wave that comes along the sand: where its back is, how high and how long. */
  readonly swell = { s: 0, high: 0, wide: 7 }

  constructor(readonly land: Land) {
    const raw = new Float32Array(count), lean = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const s = i * step, p = partAt(s), free = p.id === 'scree' || p.id === 'heath' || p.id === 'sand', spot = spotAt(s, 0)
      const at = (lat: number) => land.height(spot.x - spot.fz * lat, spot.z + spot.fx * lat)
      const wide = free ? 7 : p.id === 'rocks' ? 5 : 3.4
      const slope = lean[i] = free ? clamp((at(wide) - at(-wide)) / (2 * wide), -.34, .34) : 0
      let top = -Infinity
      for (let lat = -wide; lat <= wide + .01; lat += wide / 4) top = Math.max(top, at(lat) - slope * lat)
      raw[i] = top + .3
    }
    const even = (from: Float32Array, to: Float32Array, reach: number) => { for (let i = 0; i < count; i++) { let sum = 0, n = 0; for (let k = -reach; k <= reach; k += 2) { const j = clamp(i + k, 0, count - 1), w = 1 + Math.cos(Math.PI * k / (reach + 1)); sum += from[j] * w; n += w } to[i] = sum / n } }
    even(lean, this.tilt, 24)
    // Evened, and then lifted over whatever would come through.
    even(raw, this.level, 20)
    const need = new Float32Array(count)
    for (let i = 0; i < count; i++) need[i] = Math.max(0, raw[i] - .12 - this.level[i])
    const wide = new Float32Array(count)
    for (let i = 0; i < count; i++) for (let k = -16; k <= 16; k++) wide[i] = Math.max(wide[i], need[clamp(i + k, 0, count - 1)])
    even(wide, need, 16)
    for (let i = 0; i < count; i++) this.level[i] += need[i]
  }

  /** The open ground of the way, before anything was built on it. */
  floor(s: number, lat = 0) { return read(this.level, s) + read(this.tilt, s) * lat }
  /** How high the wall, the crag, the ridge stand over it in the middle. */
  rise(s: number) {
    if (s > crag.from && s < crag.to) {
      let up = 0
      for (const t of stair) up += t.up * smooth(t.at - .16, t.at + .16, s)
      return up * smooth(crag.to, cragTop + 6, s)
    }
    if (s > rim.from && s < rim.to) return (1.5 + .5 * Math.sin(s * .07) + .16 * wobbly(s * .8)) * within(rim, s, 14)
    if (s > snow.from && s < snow.to) return .45 * within(snow, s, 8)
    return 0
  }
  /** Everything the wheels stand on. */
  height(s: number, lat: number) {
    const p = partAt(s), floor = this.floor(s, lat), side = Math.abs(lat)
    switch (p.id) {
      case 'wall': {
        const top = this.wallTop(s), off = side - .46
        return floor + (off < 0 ? top : top * smooth(.16, 0, off))
      }
      case 'bog': {
        let up = -.30 + .05 * Math.sin(s * .9 + lat * 1.3)
        up *= smooth(2.2, 1.0, Math.abs(lat) - 3) * within(bog, s, 3)
        for (const q of planks) if (s > q.from && s < q.to && Math.abs(lat - q.lat) < .52) up = .17 - .05 * q.dip
        return floor + up
      }
      case 'crag': return floor + this.rise(s) * smooth(0, 1, 1) + .035 * wobbly(s * 1.6 + lat * 2) - this.edge(s, lat, 1.6)
      case 'snow': {
        const up = this.rise(s) + .05 * wobbly(s * .5 + lat)
        for (const [i, [at, half]] of clefts.entries()) {
          const d = Math.abs(s - at)
          if (d < half) {
            // The bridge: a back of snow, a little lower in its middle.
            const bridge = side < 1.35 ? -.10 * (1 - (d / half) ** 2) : -9 * smooth(1.35, 1.8, side)
            const gone = -2.4 * smooth(half, half - 2.6, d)
            return floor + up + mix(bridge, gone, this.fallen[i])
          }
        }
        return floor + up
      }
      case 'rim': return floor + this.rise(s) + .055 * wobbly(s * .42) + .02 * wobbly(s) - this.edge(s, lat, 1.1)
      case 'scree': {
        let up = .05 * wobbly(s * .7 + lat * 1.1) + .06 * Math.sin(lat * 2.1 + s * .4)
        for (const at of ledges) up += .75 * smooth(at - 9, at - .2, s) * (s < at ? 1 : 0)
        return floor + up * within(p, s, 6)
      }
      case 'rocks': {
        let up = -.55 * within(rocks, s, 3) * smooth(5, 3.4, side)
        for (const b of boulders) { const ds = Math.abs(s - b.s), dl = Math.abs(lat - b.lat); if (ds < b.r && dl < b.r * 1.15) { const e = Math.max(ds / b.r, dl / (b.r * 1.15)); up = Math.max(up, b.up * (1 - .16 * e ** 2 - .55 * smooth(.90, 1, e))) } }
        return floor + up
      }
      case 'heath': {
        let up = .05 * Math.sin(s * .5) + .03 * Math.sin(s * 1.3 + lat)
        for (const [at, high] of humps) up += high * (s < at ? smooth(at - 7, at, s) ** 1.4 : smooth(at + 13, at + 1.5, s) * .96)
        return floor + up * within(p, s, 5) * smooth(6, 4, side)
      }
      default: return floor + .03 * Math.sin(s * .7 + lat * .8)
    }
  }
  /** Water that carries them, over the ground. */
  wave(s: number) { const { swell: w } = this; return w.high > .01 ? w.high * Math.exp(-(((s - w.s) / w.wide) ** 2)) : 0 }
  /** The ground alone: no wall, no planks, no boulders, and the clefts wide open. */
  soil(s: number, lat: number) {
    const p = partAt(s), floor = this.floor(s, lat), side = Math.abs(lat)
    if (p.id === 'wall') {
      const ramp = Math.max(smooth(wall.from + 7, wall.from + 5.5, s), smooth(wall.to - 7, wall.to - 5.5, s)), top = this.wallTop(s) * ramp
      return floor + Math.max(0, top - Math.max(0, side - .62) * .9) + .04 * Math.sin(s * .8 + lat)
    }
    if (p.id === 'bog') return floor + (-.34 + .06 * Math.sin(s * .9 + lat * 1.3) + .05 * Math.sin(s * 2.3 - lat * 2)) * smooth(6.5, 3.5, side) * within(bog, s, 3)
    if (p.id === 'snow') { let up = this.rise(s) + .05 * wobbly(s * .5 + lat); for (const [at, half] of clefts) up -= 7.5 * smooth(half, half - 1.6, Math.abs(s - at) + .5 * Math.sin(lat * 1.7)); return floor + up }
    if (p.id === 'rocks') return floor - (.62 + .1 * Math.sin(s * 1.3 + lat * 2)) * within(rocks, s, 3) * smooth(6.5, 4, side)
    if (p.id === 'crag') return this.height(s, lat) - .05
    return this.height(s, lat) - (side < 1.4 ? .012 : 0)
  }
  /** The whole skin that is laid over the mountain, out to where it dives under it. */
  skin(s: number, lat: number) {
    const id = partAt(s).id, side = Math.abs(lat), sign = Math.sign(lat), in_ = inner[id]
    // Where it begins it comes up out of the grass, and not along a ruler.
    const born = s < 16 ? smooth(11.5 + 2.4 * Math.sin(lat * .7 + 1) + 1.1 * Math.sin(lat * 1.9), 4, s) : 0
    if (side <= in_ && !born) return this.soil(s, lat)
    const p = spotAt(s, lat, around), under = this.land.height(p.x, p.z)
    if (side <= in_) return mix(this.soil(s, lat), under - .6, born)
    const t = clamp((side - in_) / (reach - in_)), from = this.soil(s, sign * in_)
    const rough = .5 * Math.sin(s * .53 + lat * .9) + .35 * Math.sin(s * 1.31 - lat * 1.7) + .15 * Math.sin(s * 3.1 + lat * 3)
    const drop = Math.max(0, from - under), y = mix(from, under - .4, smooth(0, 1, t ** (drop > 3 ? .62 : .9))) + rough * Math.min(1.1, drop * .22) * Math.sin(Math.PI * t)
    // Where the ground lies level the hem wanders in and out; under a ridge it has to reach the foot.
    const ragged = .5 + .5 * Math.sin(s * .21 + sign * 1.7 + 1.9 * Math.sin(s * .083 + sign)) * Math.cos(s * .47 + sign * 2), cut = .86 - .60 * ragged * smooth(2.4, .5, drop)
    return mix(t > cut ? mix(Math.max(y, under + .02), under - .5, clamp((t - cut) / .14)) : Math.max(y, under + .03), under - .6, born)
  }
  /** Whatever is on top at a place in the valley. */
  ground(x: number, z: number, plain = (x: number, z: number) => this.land.height(x, z)) {
    const at = nearest(x, z)
    return at && Math.abs(at.lat) < reach ? Math.max(plain(x, z), Math.max(this.skin(at.s, at.lat), Math.abs(at.lat) < 1.6 ? this.height(at.s, at.lat) : -1e4)) : plain(x, z)
  }
  /** What is lost beyond the edge of a ridge. */
  private edge(s: number, lat: number, steep: number) { const off = Math.abs(lat) - halfAt(s); return off > 0 ? Math.min(this.rise(s), off * steep + .1) : 0 }
  /** The back of the wall: stones, a ramp of turf at both ends, and where it has fallen. */
  wallTop(s: number) {
    let up = 1.12 * smooth(wall.from, wall.from + 6.5, s) * smooth(wall.to, wall.to - 6.5, s)
    for (const b of breaks) up *= 1 - .62 * smooth(1.1, .75, Math.abs(s - b))
    return up + (up > .3 ? .035 * wobbly(s * 2.1) : 0)
  }
  /** Whether the brook, the bog or the sea stands here. */
  wet(s: number, lat: number) {
    const p = partAt(s)
    if (p.id === 'bog') return this.height(s, lat) < this.floor(s, lat) - .1
    if (p.id === 'rocks') return this.height(s, lat) < this.floor(s, lat) - .3
    return p.id === 'crag' && s < cragTop && lat < -.6
  }
}

// ---- how fast they go by themselves ----
const pace = new Float32Array(count)
for (let i = 0; i < count; i++) { const s = i * step, p = partAt(s); pace[i] = s > p.to ? 8.5 : p.pace; if (p.id === 'crag' && s > cragTop) pace[i] = 6.5; if (Math.abs(bend[i]) > .004) pace[i] = Math.min(pace[i], Math.sqrt(7 / Math.abs(bend[i]))) }
for (let i = count - 2; i >= 0; i--) pace[i] = Math.min(pace[i], Math.sqrt(pace[i + 1] ** 2 + 2 * 3.2 * step))
export const paceAt = (s: number) => read(pace, s)
export const place = (trail: Trail, s: number, lat: number, up = 0): [number, number, number] => { const p = spotAt(s, lat); return [p.x, trail.height(s, lat) + up, p.z] }

/** Cairns with a lantern: whoever passes lights a candle or two again. */
export const cairns: readonly { s: number, lat: number }[] = [
  { s: 176, lat: 2.6 }, { s: 310, lat: -2.8 }, { s: 490, lat: 3.0 }, { s: 664, lat: -3.2 }, { s: (rim.from + rim.to) / 2, lat: 3.4 },
  { s: rocks.from - 14, lat: 3.4 }, { s: rocks.to + 5, lat: -3.2 }, { s: heath.from + 212, lat: 4.2 }, { s: heath.to - 14, lat: -4.4 },
]
/** The wind on the pass: from the left (+) or the right, how strong, and where. */
export const gusts: readonly (readonly [at: number, half: number, push: number])[] = [[rim.from + 52, 20, 1], [rim.from + 128, 20, -1], [rim.from + 214, 24, 1],
  // And one on the beach that sends the spray of a wave over everything.
  [sand.from + 104, 22, .85]]
export function windAt(s: number, time: number) {
  let w = 0
  for (const [at, half, push] of gusts) w += push * smooth(half, half * .55, Math.abs(s - at))
  return w * (.75 + .25 * Math.sin(time * 1.7) + .12 * Math.sin(time * 5.3))
}
export const foxAt = rim.from + 90
export { cragTop }
/** The same dice every time. */
export const lots_ = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
