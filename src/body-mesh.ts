import { fastNormals } from './fast-normals'
import { drain, type Steps } from './steps'
import { plateRim } from './vehicle-detail'
import { BufferGeometry, Float32BufferAttribute, Group, Material, Mesh, Vector3 } from 'three'

export type P = [number, number, number]
export type UV = [number, number]
export type Patch = (u: number, v: number) => P
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export function smooth(t: number) {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}

// Keep the original panel seams available to the race grid. A distant
// window shares its edge positions with its frame, never its normals.
export interface PanelGrid { start:number, cols:number, rows:number }
export const panelGrids = new WeakMap<BufferGeometry, readonly PanelGrid[]>()

interface Batch {
  grids: PanelGrid[]
  xyz: number[]
  uv: number[]
  indices: number[]
}

// Tessellate directly into one indexed buffer per finish. Keep separate seams
// between panels so normals roll across the panel but meet at crisp boundaries.
export class BodyMesh {
  private readonly batches = new Map<Material, Batch>()

  grid(mat: Material, cols: number, rows: number, surface: Patch,
    tex?: (u: number, v: number, p: P) => UV) {
    let b = this.batches.get(mat)
    if (!b) this.batches.set(mat, b = { grids: [], xyz: [], uv: [], indices: [] })
    const start = b.xyz.length / 3
    b.grids.push({ start, cols, rows })
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, v = j / rows
        const p = surface(u, v)
        b.xyz.push(...p)
        if (tex) b.uv.push(...tex(u, v, p))
        else b.uv.push(0, 0)
        if (j < rows && i < cols) {
          const a = start + j * (cols + 1) + i, d = a + cols + 1
          b.indices.push(a, a + 1, d, d, a + 1, d + 1)
        }
      }
    }
  }

  quad(mat: Material, a: P, b: P, c: P, d: P) {
    this.grid(mat, 1, 1, (u, v) => v ? (u ? c : d) : (u ? b : a))
  }

  // Rectangular prism along an arbitrary axis, with optional taper.
  beam(mat: Material, start: P, end: P, width: number, height: number, taper = 1) {
    const axis = new Vector3().fromArray(end).sub(new Vector3().fromArray(start)).normalize()
    const w = new Vector3(0, 1, 0)
    if (Math.abs(axis.y) > .99) w.set(0, 0, 1)
    w.cross(axis).normalize()
    const h = new Vector3().crossVectors(axis, w)
    const corners = (p: P, k: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      new Vector3(...p).addScaledVector(w, x * k * width * .5).addScaledVector(h, y * k * height * .5).toArray() as P)
    const a = corners(start, 1), b = corners(end, taper)
    for (let i = 0; i < 4; i++) this.quad(mat, a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4])
    this.quad(mat, a[0], a[1], a[2], a[3])
    this.quad(mat, b[0], b[1], b[2], b[3])
  }

  box(mat: Material, center: P, width: number, height: number, length: number) {
    const [x, y, z] = center
    this.beam(mat, [x, y, z - length / 2], [x, y, z + length / 2], width, height)
  }

  oval(mat: Material, center: P, rx: number, ry: number, rz: number, count = 12) {
    this.grid(mat, count, 6, (u, v) => {
      const a = u * Math.PI * 2, b = (v - .5) * Math.PI
      return [center[0] + rx * Math.sin(a) * Math.cos(b), center[1] + ry * Math.sin(b),
        center[2] + rz * Math.cos(a) * Math.cos(b)]
    })
  }

  plateRim(chrome: Material, y: number, z: number, w: number, h: number) {
    plateRim(y, z, w, h, (a,b,n) =>
      this.tube(chrome, t => t ? b : a, 1, .0025, [0,0,1], n))
  }

  // Short tubes with an explicit plane normal avoid twisting around a bend.
  tube(mat: Material, path: (t: number) => P, steps: number, radius: number, normal: P, facets = 5) {
    const n = new Vector3(...normal)
    const samples = Array.from({ length: steps + 1 }, (_, i) => new Vector3(...path(i / steps)))
    const frames = samples.map((p, i) => {
      const tangent = new Vector3().subVectors(samples[Math.min(steps, i + 1)], samples[Math.max(0, i - 1)]).normalize()
      const up = new Vector3().crossVectors(n, tangent).normalize()
      const out = new Vector3().crossVectors(tangent, up)
      return { p, up, out }
    })
    this.grid(mat, steps, facets, (u, v) => {
      const { p, up, out } = frames[Math.round(u * steps)]
      return p.clone().addScaledVector(up, Math.sin(v * 2 * Math.PI) * radius)
        .addScaledVector(out, Math.cos(v * 2 * Math.PI) * radius).toArray()
    })
  }

  finish(root: Group) { drain(this.finishSteps(root)) }
  *finishSteps(root: Group): Steps<void> {
    for (const [mat, data] of this.batches) {
      yield
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(data.xyz, 3))
      geometry.setAttribute('uv', new Float32BufferAttribute(data.uv, 2))
      geometry.setIndex(data.indices)
      panelGrids.set(geometry, data.grids)
      fastNormals(geometry)
      const mesh = new Mesh(geometry, mat)
      mesh.name = mat.name
      root.add(mesh)
    }
    this.batches.clear()
  }
}
