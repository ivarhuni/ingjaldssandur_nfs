import * as T from 'three'

// Unwraps any model of the game for a coat (coat.ts). The faces that look the same
// way and hang together become one chart, seen flat from that side, so a wall keeps
// its metres and "up" on a wall is always up in the picture. Everything packs into one
// square. Several meshes of one thing (a tractor and its wheels) share a square.

export interface ChartPart {
  geometry: T.BufferGeometry
  /** From the mesh to the space of the whole thing, at rest. */
  at?: T.Matrix4
}
export interface Cluster { start: number, count: number, x: number, y: number, z: number, r: number, part: number }
export interface Charts {
  /** One geometry for each part, with every attribute it had and coatAt: place in the square, and the side it looks to. */
  shown: T.BufferGeometry[]
  /** Everything as one sheet for writing into the square: position and normal at rest, and coatAt. */
  sheet: T.BufferGeometry
  clusters: Cluster[]
  /** Metres that the whole square is wide. */
  metres: number
  /** The share of the square that is used. */
  filled: number
}

type Rect = { w: number, h: number, x: number, y: number }
/** Shelves: the tallest first, each row as high as its first. Returns the height used, or nothing when it is over. */
function shelves(rects: Rect[], order: number[], side: number, pad: number) {
  let x = pad, y = pad, row = 0
  for (const i of order) {
    const r = rects[i]
    if (r.w + 2 * pad > side) return
    if (x + r.w + pad > side) { x = pad; y += row + pad; row = 0 }
    r.x = x; r.y = y
    x += r.w + pad
    row = Math.max(row, r.h)
    if (y + row + pad > side) return
  }
  return y + row + pad
}

/** Which part of the thing a face belongs to: its middle and the way it looks. Under 0 it gets no coat at all. */
export type PartOf = (x: number, y: number, z: number, nx: number, ny: number, nz: number, mesh: number) => number

export function chart(parts: readonly ChartPart[], { size = 2048, pad = 4, cell = .8, part = (() => 0) as PartOf } = {}): Charts {
  // ---- all corners in the space of the thing
  let corners = 0, faces = 0
  for (const { geometry: g } of parts) { corners += g.attributes.position.count; faces += (g.index ? g.index.count : g.attributes.position.count) / 3 }
  const P = new Float32Array(3 * corners), N = new Float32Array(3 * corners), F = new Uint32Array(3 * faces), from = new Uint32Array(parts.length + 1), firstFace = new Uint32Array(parts.length + 1)
  const v = new T.Vector3(), flat = new T.Matrix3()
  let c0 = 0, f0 = 0
  parts.forEach(({ geometry: g, at }, k) => {
    const p = g.attributes.position, n = g.attributes.normal, m = at ?? new T.Matrix4(), mirrored = m.determinant() < 0
    flat.getNormalMatrix(m)
    from[k] = c0; firstFace[k] = f0
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, 3 * (c0 + i))
      if (n) v.fromBufferAttribute(n, i).applyMatrix3(flat).normalize().toArray(N, 3 * (c0 + i))
    }
    const count = g.index ? g.index.count : p.count
    for (let i = 0; i < count; i += 3) {
      const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, c = g.index ? g.index.getX(i + 2) : i + 2
      F[3 * f0] = c0 + a; F[3 * f0 + 1] = c0 + (mirrored ? c : b); F[3 * f0 + 2] = c0 + (mirrored ? b : c)
      f0++
    }
    c0 += p.count
  })
  from[parts.length] = c0; firstFace[parts.length] = f0

  // ---- which way each face looks: +x -x +y -y +z -z
  const side = new Uint8Array(faces), area = new Float32Array(faces), owner = new Int16Array(faces)
  let mesh = 0
  for (let f = 0; f < faces; f++) {
    const a = 3 * F[3 * f], b = 3 * F[3 * f + 1], c = 3 * F[3 * f + 2]
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2]
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z)
    const long = area[f] = Math.hypot(x, y, z)
    area[f] /= 2
    while (f >= firstFace[mesh + 1]) mesh++
    owner[f] = long ? part((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3, x / long, y / long, z / long, mesh) : -1
    side[f] = ay >= ax * .94 && ay >= az * .94 ? (y > 0 ? 2 : 3) : ax >= az ? (x > 0 ? 0 : 1) : (z > 0 ? 4 : 5)
  }
  // ---- corners in the same place are one corner
  const weld = new Uint32Array(corners), seen = new Map<string, number>()
  for (let i = 0; i < corners; i++) {
    const key = Math.round(P[3 * i] * 500) + ',' + Math.round(P[3 * i + 1] * 500) + ',' + Math.round(P[3 * i + 2] * 500), old = seen.get(key)
    if (old === undefined) { seen.set(key, i); weld[i] = i } else weld[i] = old
  }
  // ---- charts: faces of one side joined by an edge
  const chief = new Uint32Array(faces).map((_, i) => i)
  const find = (f: number) => { while (chief[f] !== f) f = chief[f] = chief[chief[f]]; return f }
  const edges = new Map<number, number>()
  for (let f = 0; f < faces; f++) if (owner[f] >= 0) for (let k = 0; k < 3; k++) {
    const a = weld[F[3 * f + k]], b = weld[F[3 * f + (k + 1) % 3]]
    if (a === b) continue
    const key = (Math.min(a, b) * corners + Math.max(a, b)) * 6 + side[f], other = edges.get(key)
    if (other === undefined) edges.set(key, f)
    else { const p = find(f), q = find(other); if (p !== q) chief[p] = q }
  }
  edges.clear(); seen.clear()
  // ---- each chart flat, in metres
  const chartOf = new Int32Array(faces).fill(-1), sides: number[] = [], box: number[][] = []
  const flatU = (s: number, i: number) => s < 2 ? (s ? P[3 * i + 2] : -P[3 * i + 2]) : s < 4 ? P[3 * i] : s === 4 ? P[3 * i] : -P[3 * i]
  const flatV = (s: number, i: number) => s === 2 || s === 3 ? -P[3 * i + 2] : P[3 * i + 1]
  for (let f = 0; f < faces; f++) {
    if (owner[f] < 0) continue
    const top = find(f)
    if (chartOf[top] < 0) { chartOf[top] = sides.length; sides.push(side[f]); box.push([Infinity, Infinity, -Infinity, -Infinity]) }
    const c = chartOf[f] = chartOf[top], b = box[c]
    for (let k = 0; k < 3; k++) {
      const i = F[3 * f + k], u = flatU(sides[c], i), w = flatV(sides[c], i)
      if (u < b[0]) b[0] = u
      if (w < b[1]) b[1] = w
      if (u > b[2]) b[2] = u
      if (w > b[3]) b[3] = w
    }
  }
  // ---- as large as they fit
  const rects: Rect[] = box.map(() => ({ w: 0, h: 0, x: 0, y: 0 })), order = box.map((_, i) => i).sort((a, b) => (box[b][3] - box[b][1]) - (box[a][3] - box[a][1]))
  const lay = (k: number) => {
    for (const [i, b] of box.entries()) { rects[i].w = Math.max(1, Math.ceil((b[2] - b[0]) * k)); rects[i].h = Math.max(1, Math.ceil((b[3] - b[1]) * k)) }
    return shelves(rects, order, size, pad)
  }
  let low = .01, high = size
  for (let i = 0; i < 18; i++) { const mid = Math.sqrt(low * high); if (lay(mid) === undefined) high = mid; else low = mid }
  lay(low)
  const scale = low, nowhere = { w: 0, h: 0, x: 0, y: 0 }, noBox = [0, 0, 0, 0]
  // ---- corners again, one for each chart they belong to
  const shown: T.BufferGeometry[] = [], sheetPos: number[] = [], sheetNormal: number[] = [], sheetAt: number[] = []
  const sheetFace = new Uint32Array(3 * faces)
  parts.forEach(({ geometry: g }, k) => {
    const made = new Map<number, number>(), pick: number[] = [], at: number[] = [], index = new Uint32Array(3 * (firstFace[k + 1] - firstFace[k])), base = sheetPos.length / 3
    for (let f = firstFace[k]; f < firstFace[k + 1]; f++) for (let j = 0; j < 3; j++) {
      const i = F[3 * f + j], c = chartOf[f], key = i * (box.length + 1) + c + 1
      let n = made.get(key)
      if (n === undefined) {
        n = pick.length
        made.set(key, n)
        pick.push(i - from[k])
        const s = c < 0 ? 9 : sides[c], r = c < 0 ? nowhere : rects[c], b = c < 0 ? noBox : box[c]
        const u = c < 0 ? 0 : (r.x + .5 + (flatU(s, i) - b[0]) * scale) / size, w = c < 0 ? 0 : (r.y + .5 + (flatV(s, i) - b[1]) * scale) / size
        at.push(u, w, s)
        sheetPos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2])
        sheetNormal.push(N[3 * i], N[3 * i + 1], N[3 * i + 2])
        sheetAt.push(u, w, s)
      }
      index[3 * (f - firstFace[k]) + j] = n
      sheetFace[3 * f + j] = base + n
    }
    const out = new T.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes) as [string, T.BufferAttribute][]) {
      const src = a.array, size = a.itemSize, take = new (src.constructor as Float32ArrayConstructor)(pick.length * size), inner = (a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute
      for (let i = 0; i < pick.length; i++) for (let q = 0; q < size; q++) take[size * i + q] = inner ? a.getComponent(pick[i], q) : src[size * pick[i] + q]
      out.setAttribute(name, new T.BufferAttribute(take, size, a.normalized))
    }
    out.setAttribute('coatAt', new T.Float32BufferAttribute(at, 3))
    // A mirrored part keeps the winding it came with.
    if (g.index || pick.length) {
      const m = parts[k].at
      if (m && m.determinant() < 0) for (let f = 0; f < index.length; f += 3) { const q = index[f + 1]; index[f + 1] = index[f + 2]; index[f + 2] = q }
      out.setIndex(new T.BufferAttribute(pick.length > 65535 ? index : new Uint16Array(index), 1))
    }
    for (const group of g.groups) out.addGroup(group.start, group.count, group.materialIndex)
    out.boundingSphere = g.boundingSphere?.clone() ?? null
    if (!out.boundingSphere) out.computeBoundingSphere()
    shown.push(out)
  })
  // ---- beyond its edge a chart goes on for a few steps, or old dirt would shine through along every seam
  const joined = new Map<number, number>(), key2 = (f: number, k: number) => { const a = weld[F[3 * f + k]], b = weld[F[3 * f + (k + 1) % 3]]; return (Math.min(a, b) * corners + Math.max(a, b)) * box.length + chartOf[f] }
  const lies = (f: number) => owner[f] >= 0 && area[f] >= 1e-9
  for (let f = 0; f < faces; f++) if (lies(f)) for (let k = 0; k < 3; k++) { const key = key2(f, k); joined.set(key, (joined.get(key) ?? 0) + 1) }
  const hems = new Map<number, number[]>()
  for (let f = 0; f < faces; f++) if (lies(f)) for (let k = 0; k < 3; k++) if (joined.get(key2(f, k)) === 1) {
    const a = sheetFace[3 * f + k], b = sheetFace[3 * f + (k + 1) % 3], c = sheetFace[3 * f + (k + 2) % 3]
    const ax = sheetAt[3 * a], ay = sheetAt[3 * a + 1], bx = sheetAt[3 * b], by = sheetAt[3 * b + 1], long = Math.hypot(bx - ax, by - ay)
    if (!(long > 1e-7)) continue
    const tx = (bx - ax) / long, ty = (by - ay) / long, away = (sheetAt[3 * c] - ax) * ty - (sheetAt[3 * c + 1] - ay) * tx > 0 ? -1 : 1, wide = (pad - .6) / size, n = sheetPos.length / 3
    for (const [v, along] of [[a, -.6], [b, .6]] as const) {
      sheetPos.push(sheetPos[3 * v], sheetPos[3 * v + 1], sheetPos[3 * v + 2])
      sheetNormal.push(sheetNormal[3 * v], sheetNormal[3 * v + 1], sheetNormal[3 * v + 2])
      sheetAt.push(sheetAt[3 * v] + (ty * away + tx * along) * wide, sheetAt[3 * v + 1] + (-tx * away + ty * along) * wide, sheetAt[3 * v + 2])
    }
    const hem = hems.get(f), six = [a, n, b, b, n, n + 1]
    if (hem) hem.push(...six); else hems.set(f, six)
  }
  let hemmed = 0
  for (const h of hems.values()) hemmed += h.length
  // ---- the sheet, cut into pieces of about a metre
  const cells = new Map<string, number[]>()
  for (let f = 0; f < faces; f++) {
    if (area[f] < 1e-9 || owner[f] < 0) continue
    const a = 3 * F[3 * f], b = 3 * F[3 * f + 1], c = 3 * F[3 * f + 2]
    const key = owner[f] + ':' + Math.floor((P[a] + P[b] + P[c]) / 3 / cell) + ',' + Math.floor((P[a + 1] + P[b + 1] + P[c + 1]) / 3 / cell) + ',' + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / cell)
    const list = cells.get(key)
    if (list) list.push(f)
    else cells.set(key, [f])
  }
  const sorted = new Uint32Array(3 * faces + hemmed), clusters: Cluster[] = []
  let at = 0
  for (const [key, list] of cells) {
    const start = at, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (const f of list) for (let k = 0; k < 3; k++) {
      sorted[at++] = sheetFace[3 * f + k]
      for (let q = 0; q < 3; q++) { const x = P[3 * F[3 * f + k] + q]; if (x < lo[q]) lo[q] = x; if (x > hi[q]) hi[q] = x }
    }
    for (const f of list) for (const v of hems.get(f) ?? []) sorted[at++] = v
    clusters.push({ start, count: at - start, x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, part: +key.slice(0, key.indexOf(':')) })
  }
  const sheet = new T.BufferGeometry()
  sheet.setAttribute('position', new T.Float32BufferAttribute(sheetPos, 3))
  sheet.setAttribute('normal', new T.Float32BufferAttribute(sheetNormal, 3))
  sheet.setAttribute('coatAt', new T.Float32BufferAttribute(sheetAt, 3))
  sheet.setIndex(new T.BufferAttribute(sorted.subarray(0, at), 1))
  sheet.computeBoundingSphere()
  let used = 0
  for (const r of rects) used += r.w * r.h
  return { shown, sheet, clusters, metres: size / scale, filled: used / size / size }
}

/** Places spread evenly over it, so many to the square metre: place, slope and the part each belongs to. With `square` also where each lies in the square, and how far one goes there for a metre downhill. */
export function scatter({ sheet, clusters }: Charts, perMetre: number, seed = 7, square?: number[], only?: (part: number) => boolean) {
  const p = sheet.attributes.position.array, s2 = sheet.attributes.coatAt.array, index = sheet.index!.array, at: number[] = [], up: number[] = [], part: number[] = []
  let state = seed, owed = .5
  const random = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296
  for (const c of clusters) if (!only || only(c.part)) for (let f = c.start; f < c.start + c.count; f += 3) {
    const a = 3 * index[f], b = 3 * index[f + 1], d = 3 * index[f + 2]
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[d] - p[a], wy = p[d + 1] - p[a + 1], wz = p[d + 2] - p[a + 2]
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, twice = Math.hypot(nx, ny, nz)
    owed += twice / 2 * perMetre
    for (; owed >= 1; owed--) {
      let s = random(), t = random()
      if (s + t > 1) { s = 1 - s; t = 1 - t }
      at.push(p[a] + ux * s + wx * t, p[a + 1] + uy * s + wy * t, p[a + 2] + uz * s + wz * t)
      up.push(nx / twice, ny / twice, nz / twice)
      part.push(c.part)
      if (square) {
        // Downhill, as so much of one side of the triangle and so much of the other.
        const uu = ux * ux + uy * uy + uz * uz, uw = ux * wx + uy * wy + uz * wz, ww = wx * wx + wy * wy + wz * wz, det = uu * ww - uw * uw || 1, g = -(ww * uy - uw * wy) / det, h = -(uu * wy - uw * uy) / det
        const steep = Math.hypot(ux * g + wx * h, uy * g + wy * h, uz * g + wz * h) || 1, e1 = s2[b] - s2[a], e2 = s2[b + 1] - s2[a + 1], f1 = s2[d] - s2[a], f2 = s2[d + 1] - s2[a + 1]
        square.push(s2[a] + e1 * s + f1 * t, s2[a + 1] + e2 * s + f2 * t, (e1 * g + f1 * h) / steep, (e2 * g + f2 * h) / steep)
      }
    }
  }
  return { at, up, part }
}
