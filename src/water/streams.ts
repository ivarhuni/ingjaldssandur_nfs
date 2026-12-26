import * as T from 'three'
import { drain, type Steps } from '../steps'
import { film, type Banks as Land } from './level'

/** A stone that stands in a stream: how far across, how far up the stream, half its width, how far it stands out. */
export type Boulder = { stream: number, across: number, along: number, radius: number, rise: number, x: number, y: number, z: number, turn: number }

/** Metres of stream that share one place for a stone, and the most of them a stream can have. */
export const berth = 4, berths = 2048
const { clamp, lerp, smoothstep } = T.MathUtils
const fraction = (n: number) => n - Math.floor(n)
const hash = (a: number, b: number) => fraction(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)
/** Smooth noise along a line, -1 to 1. */
function sway(at: number, seed: number) {
  const i = Math.floor(at), f = at - i, u = f * f * (3 - 2 * f)
  return 2 * lerp(hash(i, seed), hash(i + 1, seed), u) - 1
}

// The surveyed line of a stream, walked in even steps, with what a river does
// between two bends: it lies still in a pool, runs over a sill of stones, falls
// white into the next pool, lays gravel on the inside of each bend and digs
// along the outside. How high it stands is asked of level.ts, as everybody does; the rest is only the look.
function* build(land: Land) {
  const places: number[] = [], flows: number[] = [], lies: number[] = [], banks: number[] = [], indices: number[] = []
  const boulders: Boulder[] = [], berthed = new Float32Array(berths * land.streams.length * 4), falls: { x: number, y: number, z: number, drop: number, white: number }[] = []
  for (const [stream, { line }] of land.streams.entries()) {
    yield
    const { main, sills, length } = line, here = (s: number) => line.here(s), grade = (s: number) => line.grade(s)
    // Even steps, and closer ones where the water falls.
    const stops: number[] = []
    const stride = main ? 2.4 : 3.4
    for (let s = 0, k = 0; s < length; s += stride) {
      stops.push(s)
      while (k < sills.length && sills[k].s < s) k++
      if (sills[k] && sills[k].s < s + stride) { const { s: at } = sills[k]; for (const d of main ? [-.7, 0, .7] : [-.45, .45]) if (at + d > s + .2 && at + d < s + stride - .2) stops.push(at + d) }
    }
    stops.push(length)
    const rows = main ? 11 : 5, base = places.length / 3
    let next = 0, white = 0, before = 0, run = 0
    // Foam is born at a sill and carried down: walk from the source.
    const foam = new Float32Array(stops.length)
    for (let i = stops.length - 1, k = sills.length - 1; i >= 0; i--) {
      const s = stops[i], g = grade(s)
      const gone = before ? before - s : 0
      white *= Math.exp(-gone / (main ? 5.5 : 3.2))
      while (k >= 0 && sills[k].s >= s) { white = Math.max(white, clamp(.26 + sills[k].drop * 1.5, 0, 1)); k-- }
      foam[i] = clamp(Math.max(white, smoothstep(g, .05, .30)), 0, 1)
      before = s
    }
    for (const [i, s] of stops.entries()) {
      if (!(i % 40)) yield
      const p = here(s), a = here(s - 3), b = here(s + 3), span = Math.hypot(b.x - a.x, b.z - a.z) || 1, { width } = p
      const tx = (b.x - a.x) / span, tz = (b.z - a.z) / span, nx = -tz, nz = tx
      const u = here(s - 9), v = here(s + 9)
      const bend = ((p.x - u.x) * (v.z - p.z) - (p.z - u.z) * (v.x - p.x)) / Math.max(1, Math.hypot(p.x - u.x, p.z - u.z) * Math.hypot(v.x - p.x, v.z - p.z)) / 9
      const g = grade(s)
      while (next < sills.length && sills[next].s < s - .001) next++
      // The surface: flat behind a sill, steep over it.
      const down = sills[next - 1], up = sills[next]
      let step = 0
      for (const sill of [down, up]) if (sill) step = Math.max(step, sill.drop * Math.max(0, 1 - Math.abs(s - sill.s) / .8))
      const mouth = smoothstep(s, 90, 160), calm = line.loose(s), level = p.y + film + line.lift(s, next)
      const across = (d: number) => land.height(p.x + nx * d, p.z + nz * d)
      const reach = line.reach(s)
      const turn = Math.abs(bend) > .001 ? .92 / Math.abs(bend) : Infinity
      const left = bend < 0 ? Math.min(reach, turn) : reach, right = bend > 0 ? Math.min(reach, turn) : reach
      // How deep it is: a hole under each sill, shallow above the next.
      let pool = main ? .36 : .22
      if (up) { const d = up.s - s; pool += (main ? .20 + .75 * up.drop : .30) * smoothstep(d, .4, 2.4) * (1 - smoothstep(d, 6, 19)) }
      if (down) pool *= 1 - .62 * (1 - smoothstep(s - down.s, 1.2, 9))
      pool *= 1 + .38 * sway(s / 31, stream + 7)
      // Gravel lies on the inside of a bend, and on alternate sides where the river runs straight.
      const lean = clamp(Math.sign(bend) * smoothstep(Math.abs(bend), .004, .026) + (main ? 1.15 : .5) * sway(s / 37, stream + 61), -1, 1), inside = lean * mouth
      const island = main ? smoothstep(sway(s / 43, stream + 41), .34, .74) * (1 - smoothstep(g, .018, .04)) * mouth : 0
      const drift = .34 * sway(s / 19, stream + 23)
      const speed = (main ? 1.15 : .9) + 5.5 * Math.min(.32, g) + 1.5 * step
      const banked = [across(-reach - 3) - level, across(reach + 3) - level]
      run += i ? (s - stops[i - 1]) / speed : 0
      for (let k = 0; k < rows; k++) {
        const e = k / (rows - 1) * 2 - 1, side = Math.sign(e) * Math.pow(Math.abs(e), .86), offset = side < 0 ? side * left : side * right
        const x = p.x + nx * offset, z = p.z + nz * offset, w = offset / reach, rim = Math.abs(e) === 1
        const ground = land.height(x, z)
        let bed = pool * (1 - Math.pow(Math.abs(w), 2.6))
        // Gravel on the inside of the bend, in tongues.
        const q = w * inside
        bed -= (pool + .24) * smoothstep(q, .10 + .12 * sway(s / 7.3, stream + 5), .86) * Math.abs(inside)
        bed += .55 * pool * smoothstep(-q, .1, .7) * Math.abs(inside)
        bed -= island * (pool + .20) * Math.exp(-(((w - drift) / .30) ** 2))
        // Never deeper than the cut it lies in, nor under its banks.
        const real = level - ground
        const depth = main || real < .1 ? Math.min(bed, real) : bed
        const rise = clamp(-bed, 0, .24) * .8 * calm
        let y = level + (depth < real - .05 ? rise : 0)
        if (!i || i === stops.length - 1 || rim) y = Math.min(y, ground - .12)
        if (p.y === 0) y = level - .44 * smoothstep(land.shoreline(x) - z, -3, 10)
        // A sill is never a straight line.
        let shift = 0
        for (const sill of [down, up]) if (sill) {
          const span = Math.min(11, sill.reach * .45), near = Math.max(0, 1 - Math.abs(s - sill.s) / span)
          shift += near * (sill.slant * w + (main ? 1.5 : .5) * sway(offset * .33, sill.seed) + .5 * sway(offset * 1.1, sill.seed + 7))
        }
        if (rim) shift = 0
        places.push(x + tx * shift, y, z + tz * shift)
        flows.push(-tx, -tz, speed * (1 - .72 * Math.min(1, w * w)), foam[i])
        lies.push(offset, s, depth, step)
        banks.push(banked[0], banked[1], reach, stream)
      }
      if (i) for (let k = 0; k < rows - 1; k++) {
        const n = base + i * rows + k, m = n - rows
        indices.push(m, m + 1, n, n, m + 1, n + 1)
      }
      if (step > .5 && p.y > 1) falls.push({ x: p.x, y: level, z: p.z, drop: step, white: foam[i] })
    }
    // Stones that stand out of the water, most of them where it runs. A sill is a row of them.
    const row = new Map<number, number>()
    if (main) for (const sill of sills) for (let k = Math.floor((sill.s - 3.2) / berth); k <= (sill.s + 3.2) / berth; k++) row.set(k, sill.s)
    for (let k = 14; k * berth < length - 8 && k < berths; k++) {
      if (!(k % 100)) yield
      const s = (k + .15 + .7 * hash(k, stream + 11)) * berth, g = grade(s), much = row.has(k) ? .95 : main ? .26 + .3 * smoothstep(g, .006, .03) : .55
      if (hash(k, stream + 13) > much) continue
      const p = here(s), a = here(s - 3), b = here(s + 3), span = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / span, nz = (b.x - a.x) / span
      const across = (2 * hash(k, stream + 17) - 1) * p.width * (main ? .92 : .62), x = p.x + nx * across, z = p.z + nz * across
      // Nor where somebody wades.
      if (land.roadEdge(x, z) < 2.5 || line.loose(s) < .5) continue
      const radius = (main ? .20 : .16) + (main ? .74 : .36) * hash(k, stream + 19) ** (row.has(k) ? 1.1 : 2.6), rise = radius * (.22 + .42 * hash(k, stream + 29))
      if (land.height(x, z) > p.y - .12) continue
      const n = 4 * (stream * berths + k)
      berthed[n] = across; berthed[n + 1] = s; berthed[n + 2] = radius; berthed[n + 3] = rise
      boulders.push({ stream, across, along: s, radius, rise, x, y: p.y + .04, z, turn: hash(k, stream + 31) * Math.PI * 2 })
    }
  }
  return {
    places: new Float32Array(places), flows: new Float32Array(flows), lies: new Float32Array(lies), banks: new Float32Array(banks),
    indices: new Uint32Array(indices), boulders, berthed, falls, streams: land.streams.length,
  }
}

type Beds = ReturnType<typeof build> extends Generator<unknown, infer B, unknown> ? B : never
const kept = new WeakMap<Land, Beds>()
export const streamBeds = (land: Land) => kept.get(land) ?? drain(bedSteps(land))
/** Walks the streams a step at a time, for a menu that is on the screen. */
export function* bedSteps(land: Land): Steps<Beds> {
  let beds = kept.get(land)
  if (!beds) kept.set(land, beds = yield* build(land))
  return beds
}

export function streamGeometry(land: Land) {
  const { places, flows, lies, banks, indices } = streamBeds(land), mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.BufferAttribute(places, 3))
  mesh.setAttribute('flow', new T.BufferAttribute(flows, 4))
  mesh.setAttribute('lie', new T.BufferAttribute(lies, 4))
  mesh.setAttribute('banks', new T.BufferAttribute(banks, 4))
  mesh.setIndex(new T.BufferAttribute(indices, 1))
  // Lit as a level sheet; the waves are the shader's.
  const up = new Int8Array(places.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 127
  mesh.setAttribute('normal', new T.BufferAttribute(up, 3, true))
  mesh.computeBoundingSphere()
  return mesh
}

/** Where the stones stand, for the water that has to run round them. */
export function berthMap(land: Land) {
  const { berthed, streams } = streamBeds(land)
  const map = new T.DataTexture(berthed, berths, streams, T.RGBAFormat, T.FloatType)
  map.name = 'Áin · stones in the stream'
  map.needsUpdate = true
  return map
}
