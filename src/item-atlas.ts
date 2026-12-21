// The item effects atlas, baked once at load from a seed. Pure: no three.js
// and no DOM, so a test can bake it twice and compare. Every effect sprite
// is one fetch from this atlas and one from the palette ramp (§2.7): no
// per-pixel noise at draw time.
//
// Sixteen 256-pixel cells in a 4×4 grid. Channels:
// - R: a distance field, 1 at the core falling to 0 at the outline. The
//   shader cuts it at a moving threshold, so a puff dissolves inwards and
//   keeps a hard toon edge.
// - G: shading, lit from the upper left (puffs), or a second mask.
// - B: heat for fire cells, grain for the others.
// - A: 255 wherever R is above zero.
import { ItemPalette } from './item-core'
import { drain, type Steps } from './steps'

export const atlasSize = 1024
export const cellSize = 256
export const atlasColumns = 4
export const enum AtlasCell {
  Smoke0, Smoke1, Smoke2, Smoke3,
  Fire0, Fire1, Fire2, Fire3,
  Streak, Star, Ring, Glow, Scorch, Chip,
}
export const atlasCells = 14
export const smokeCells = [AtlasCell.Smoke0, AtlasCell.Smoke1, AtlasCell.Smoke2, AtlasCell.Smoke3] as const
export const fireCells = [AtlasCell.Fire0, AtlasCell.Fire1, AtlasCell.Fire2, AtlasCell.Fire3] as const

// Integer hash, so the same seed gives the same bytes on every engine.
export function hash32(a:number, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  h = Math.imul(h, 0x297a2d39)
  h ^= h >>> 15
  return h >>> 0
}
// 0..1 from three integers.
export const unit = (a:number, b = 0, c = 0) => hash32(a, b, c) / 4294967296

function valueNoise(seed:number, x:number, y:number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = unit(seed, ix, iy), b = unit(seed, ix + 1, iy), c = unit(seed, ix, iy + 1), d = unit(seed, ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
const fbm = (seed:number, x:number, y:number) => .62 * valueNoise(seed, x, y) + .38 * valueNoise(seed + 1, x * 2.1, y * 2.1)
const clamp01 = (v:number) => v < 0 ? 0 : v > 1 ? 1 : v
const smooth = (a:number, b:number, v:number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t) }

// A lumpy puff outline: a few harmonics with seeded phases.
function outline(seed:number, angle:number) {
  let r = .74
  for (let k = 2; k <= 5; k++) r += (.11 / k * 2.2) * Math.sin(k * angle + 6.283 * unit(seed, k))
  return r
}

type Texel = (u:number, v:number) => readonly [number, number, number]

function puff(seed:number, fire:boolean):Texel {
  const out:[number, number, number] = [0, 0, 0]
  return (u, v) => {
    const d = Math.hypot(u, v), angle = Math.atan2(v, u)
    const n = fbm(seed, u * 3.2 + 9, v * 3.2 + 9)
    const field = clamp01(1 - d / outline(seed, angle) + (n - .5) * .22)
    // Shade a sphere lit from the upper left, quantised later by the shader.
    const z = Math.sqrt(Math.max(0, 1 - Math.min(1, d * d)))
    const light = clamp01(.5 + .5 * (-u * .55 + v * .55 + z * .62))
    out[0] = field
    out[1] = light
    out[2] = fire ? clamp01(field * 1.25 + (n - .5) * .5) : n
    return out
  }
}

const shapes = (seed:number):Texel[] => {
  const out:[number, number, number] = [0, 0, 0]
  const put = (r:number, g = 0, b = 0) => { out[0] = r; out[1] = g; out[2] = b; return out }
  const cells:Texel[] = []
  for (let i = 0; i < 4; i++) cells.push(puff(hash32(seed, 1, i), false))
  for (let i = 0; i < 4; i++) cells.push(puff(hash32(seed, 2, i), true))
  // Streak: bright head at +v, a thin tail towards -v.
  cells.push((u, v) => {
    const along = clamp01((v + 1) / 2), across = Math.abs(u) / (.12 + .2 * along)
    return put(clamp01((1 - across) * smooth(0, .25, along) * (1 - smooth(.92, 1, along))), along, along)
  })
  // Star: four long points and four short ones.
  cells.push((u, v) => {
    const d = Math.hypot(u, v), a = Math.atan2(v, u)
    const spikes = .32 + .62 * Math.pow(Math.abs(Math.cos(2 * a)), 7) + .16 * Math.pow(Math.abs(Math.sin(2 * a)), 9)
    return put(clamp01(1 - d / spikes), 1 - d, 0)
  })
  cells.push((u, v) => put(clamp01(1 - Math.abs(Math.hypot(u, v) - .8) / .14)))
  cells.push((u, v) => put(Math.exp(-4 * (u * u + v * v)) * smooth(1, .92, Math.hypot(u, v))))
  // Scorch: a soot splat with a ragged edge and lighter flecks.
  const scorchSeed = hash32(seed, 3)
  cells.push((u, v) => {
    const d = Math.hypot(u, v), a = Math.atan2(v, u)
    const n = fbm(scorchSeed, u * 5 + 3, v * 5 + 3)
    return put(clamp01((outline(scorchSeed, a) * 1.1 - d) * 2.2 + (n - .5) * .6), n, 0)
  })
  // Chip: a rounded square for confetti and glints.
  cells.push((u, v) => put(clamp01(1 - Math.max(Math.abs(u), Math.abs(v) * 1.4) / .8)))
  return cells
}

export function* itemAtlasSteps(seed = 624): Steps<Uint8Array> {
  const data = new Uint8Array(atlasSize * atlasSize * 4)
  const cells = shapes(seed)
  for (let c = 0; c < cells.length; c++) {
    const texel = cells[c]
    const ox = (c % atlasColumns) * cellSize, oy = Math.floor(c / atlasColumns) * cellSize
    // One texel of gutter keeps linear filtering inside the cell.
    for (let y = 1; y < cellSize - 1; y++) {
      if (y % 8 === 0) yield
      const v = (y + .5) / cellSize * 2 - 1
      let p = ((oy + y) * atlasSize + ox + 1) * 4
      for (let x = 1; x < cellSize - 1; x++, p += 4) {
        const [r, g, b] = texel((x + .5) / cellSize * 2 - 1, v)
        data[p] = Math.round(clamp01(r) * 255)
        data[p + 1] = Math.round(clamp01(g) * 255)
        data[p + 2] = Math.round(clamp01(b) * 255)
        data[p + 3] = r > 0 ? 255 : 0
      }
    }
  }
  return data
}
export const bakeItemAtlas = (seed = 624) => drain(itemAtlasSteps(seed))

// The palette ramp: one row per palette, five fire stops then the sparks.
export const rampWidth = 8
export const rampRows = ['circuit', 'arena'] as const
export function bakeRamp() {
  const data = new Uint8Array(rampWidth * rampRows.length * 4)
  rampRows.forEach((row, r) => {
    const stops = [...ItemPalette[row].fire, ...ItemPalette[row].sparks].slice(0, rampWidth)
    stops.forEach((hex, i) => {
      const value = parseInt(hex.slice(1), 16), p = (r * rampWidth + i) * 4
      data[p] = value >> 16 & 255
      data[p + 1] = value >> 8 & 255
      data[p + 2] = value & 255
      data[p + 3] = 255
    })
  })
  return data
}

// UV rectangle of a cell, for the shader's cell index.
export function cellOrigin(cell:number) {
  return {u: (cell % atlasColumns) / atlasColumns, v: Math.floor(cell / atlasColumns) / atlasColumns}
}
