import type { Sheet } from './farm-models'

// Takes a model apart into the parts it was made of. A model is a heap of
// closed shapes, a plank here and a wheel there, that only touch each other;
// whatever hangs together by its corners is one part. Crumbs go with the part
// they sit on. Something cast in one piece is broken across instead.
// Pure: no three.js and no DOM.

export interface Part {
  sheet: Sheet
  /** Where its middle was in the whole, and half its size. */
  home: readonly [number, number, number]
  half: readonly [number, number, number]
}

/** Which piece every triangle belongs to, by the corners that lie in the same place. */
export function islands(position: ArrayLike<number>, index: ArrayLike<number>) {
  const n = position.length / 3, seen = new Map<number, number>(), corner = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    // Millimetres; a hash of three that never meets another within a farm.
    const x = Math.round(position[3 * i] * 1000) + 65536, y = Math.round(position[3 * i + 1] * 1000) + 65536, z = Math.round(position[3 * i + 2] * 1000) + 65536
    const k = (x * 131072 + y) * 131072 + z, first = seen.get(k)
    if (first === undefined) { seen.set(k, i); corner[i] = i } else corner[i] = first
  }
  const root = new Int32Array(n)
  for (let i = 0; i < n; i++) root[i] = i
  const find = (i: number) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i] } return i }
  for (let i = 0; i < index.length; i += 3) {
    const a = find(corner[index[i]]), b = find(corner[index[i + 1]])
    root[b] = a
    root[find(corner[index[i + 2]])] = a
  }
  const names = new Map<number, number>(), of = new Int32Array(index.length / 3)
  for (let i = 0; i < of.length; i++) {
    const r = find(corner[index[3 * i]])
    let k = names.get(r)
    if (k === undefined) names.set(r, k = names.size)
    of[i] = k
  }
  return { of, count: names.size }
}

interface Box { low: [number, number, number], high: [number, number, number], area: number }
function boxes(sheet: Pick<Sheet, 'position' | 'index'>, of: Int32Array, count: number) {
  const all: Box[] = Array.from({ length: count }, () => ({ low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity], area: 0 }))
  const { position: p, index } = sheet
  for (let i = 0; i < of.length; i++) {
    const b = all[of[i]], a = 3 * index[3 * i], c = 3 * index[3 * i + 1], d = 3 * index[3 * i + 2]
    for (const k of [a, c, d]) for (let e = 0; e < 3; e++) { b.low[e] = Math.min(b.low[e], p[k + e]); b.high[e] = Math.max(b.high[e], p[k + e]) }
    const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]
    b.area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }
  return all
}

/** The triangles of one name as a sheet of their own, about their own middle. */
export function cut(sheet: Sheet, of: ArrayLike<number>, name: number): Part {
  const { index } = sheet, to = new Map<number, number>(), corners: number[] = [], list: number[] = []
  for (let i = 0; i < index.length / 3; i++) if (of[i] === name) for (let k = 0; k < 3; k++) {
    const c = index[3 * i + k]
    let at = to.get(c)
    if (at === undefined) { to.set(c, at = corners.length); corners.push(c) }
    list.push(at)
  }
  const n = corners.length, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (const c of corners) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], sheet.position[3 * c + k]); high[k] = Math.max(high[k], sheet.position[3 * c + k]) }
  const home = [0, 1, 2].map(k => (low[k] + high[k]) / 2) as [number, number, number], half = [0, 1, 2].map(k => Math.max(.02, (high[k] - low[k]) / 2)) as [number, number, number]
  const out: Sheet = { position: new Float32Array(3 * n), normal: new Int8Array(4 * n), uv: new Int16Array(2 * n), tint: new Uint8Array(4 * n), make: new Uint8Array(4 * n),
    index: n > 65535 ? new Uint32Array(list) : new Uint16Array(list) }
  corners.forEach((c, i) => {
    for (let k = 0; k < 3; k++) out.position[3 * i + k] = sheet.position[3 * c + k] - home[k]
    for (let k = 0; k < 4; k++) { out.normal[4 * i + k] = sheet.normal[4 * c + k]; out.tint[4 * i + k] = sheet.tint[4 * c + k]; out.make[4 * i + k] = sheet.make[4 * c + k] }
    out.uv[2 * i] = sheet.uv[2 * c]; out.uv[2 * i + 1] = sheet.uv[2 * c + 1]
  })
  return { sheet: out, home, half }
}

/** At most this many parts, the big ones of the model, each with the crumbs that sat on it. */
export function apart(sheet: Sheet, most = 12): Part[] {
  const { of, count } = islands(sheet.position, sheet.index), box = boxes(sheet, of, count)
  const size = (b: Box) => b.area + 2 * Math.hypot(b.high[0] - b.low[0], b.high[1] - b.low[1], b.high[2] - b.low[2])
  const order = box.map((_, i) => i).sort((a, b) => size(box[b]) - size(box[a])), whole = size(box[order[0]])
  let big = order.slice(0, most).filter(i => size(box[i]) > whole * .035)
  const name = new Int32Array(count)
  if (big.length < 3) {
    // In one piece: break it into rough lumps round its middle and up its height.
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (const b of box) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], b.low[k]); high[k] = Math.max(high[k], b.high[k]) }
    const mid = low.map((v, k) => (v + high[k]) / 2), tall = high[1] - low[1], wide = Math.max(high[0] - low[0], high[2] - low[2], .05)
    const floors = Math.max(1, Math.min(4, Math.round(tall / wide))), slices = floors > 2 ? 1 : floors === 2 ? 3 : 6
    const lumps = new Int32Array(sheet.index.length / 3), p = sheet.position
    for (let i = 0; i < lumps.length; i++) {
      const [a, b, c] = [0, 1, 2].map(k => 3 * sheet.index[3 * i + k])
      const x = (p[a] + p[b] + p[c]) / 3 - mid[0], y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3 - mid[2]
      const ragged = .16 * Math.sin(17 * x + 23 * z + 3)
      const floor = Math.min(floors - 1, Math.max(0, Math.floor((y - low[1]) / tall * floors + ragged)))
      const slice = Math.floor((Math.atan2(z, x) / Math.PI + 1) / 2 * slices * .9999)
      lumps[i] = floor * slices + slice
    }
    return [...new Set(lumps)].sort((a, b) => a - b).map(k => cut(sheet, lumps, k))
  }
  big = big.sort((a, b) => a - b)
  for (let i = 0; i < count; i++) {
    let best = 0, near = Infinity
    big.forEach((j, k) => {
      if (i === j) { best = k; near = -1; return }
      if (near < 0) return
      let d = 0
      for (let e = 0; e < 3; e++) { const c = (box[i].low[e] + box[i].high[e]) / 2; d += Math.max(0, box[j].low[e] - c, c - box[j].high[e]) ** 2 }
      if (d < near) { near = d; best = k }
    })
    name[i] = best
  }
  const mine = of.map(i => name[i])
  return big.map((_, k) => cut(sheet, mine, k))
}
