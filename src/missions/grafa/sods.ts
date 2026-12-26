import * as T from 'three'
import type { EarthSite } from '../../earth-site'
import { fastNormals } from '../../fast-normals'

// Where the bank was tipped on the meadow and where the bucket went in, the turf
// is torn: slabs of it with their grass still on lie along the edge, some on
// their side with the roots showing. They lie on the ground and go down with it.

export interface Sod { x: number, z: number, /** Metres across. */ wide: number, /** Which way it leans, and how far. */ yaw: number, lean: number }

/** A slab of turf half a metre wide: a ragged edge, felt of roots below, grass on it. */
function sodGeometry() {
  let seed = 11
  const toss = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 8) / 0xffffff }
  const at: number[] = [], tint: number[] = [], up: boolean[] = [], index: number[] = [], add = (x: number, y: number, z: number, c: readonly number[], blade = false) => { const v = .8 + .4 * toss(); at.push(x, y, z); tint.push(c[0] * v, c[1] * v, c[2] * v); up.push(blade); return at.length / 3 - 1 }
  const round = 15, root = [.050, .034, .020] as const, peat = [.085, .058, .036] as const, green = [.135, .160, .037] as const
  const edge = Array.from({ length: round }, () => .19 + .09 * toss()), corner = (i: number, k: number) => { const a = i / round * 2 * Math.PI, r = edge[i % round] * k; return [Math.cos(a) * r, Math.sin(a) * r * .74] as const }
  // Two of every corner: the sides are broken, not round.
  const rings = [[1, .035, green], [1.02, .028, root], [.93, -.012, peat], [.99, -.035, root], [.78, -.075, peat]] as const, first: number[] = []
  for (const [k, y, c] of rings) { first.push(at.length / 3); for (let i = 0; i < round; i++) { const [x, z] = corner(i, k * (.95 + .1 * toss())); add(x * (1 + .10 * (toss() - .5)), y + .026 * (toss() - .5), z * (1 + .10 * (toss() - .5)), c) } }
  for (let r = 1; r < rings.length - 1; r++) for (let i = 0; i < round; i++) { const a = first[r] + i, b = first[r] + (i + 1) % round, c = first[r + 1] + i, d = first[r + 1] + (i + 1) % round; index.push(a, b, c, b, d, c) }
  const top = add(0, .055, 0, green), under = add(0, -.085, 0, peat)
  for (let i = 0; i < round; i++) { const j = (i + 1) % round; index.push(top, first[0] + j, first[0] + i, under, first[4] + i, first[4] + j) }
  // The grass on it, longest at the edge, where it hangs over.
  for (let n = 0; n < 190; n++) {
    const a = toss() * 6.283, k = Math.sqrt(toss()), i = Math.floor(a / 6.283 * round) % round, r = edge[i] * k * .97, x = Math.cos(a) * r, z = Math.sin(a) * r * .74, long = .06 + .13 * toss(), out = .25 + .75 * k * toss(), b = a + (toss() - .5) * 2.4, w = .0045 + .003 * toss(), c = [green[0] * (1 + 1.1 * toss()), green[1] * (1 + .7 * toss()), green[2] * 1.2]
    const dx = Math.cos(b), dz = Math.sin(b), y = .04
    const p = add(x - dz * w, y, z + dx * w, green, true), q = add(x + dz * w, y, z - dx * w, green, true), s = add(x + dx * long * out * .5 - dz * w * .8, y + long * .72, z + dz * long * out * .5 + dx * w * .8, c, true), t = add(x + dx * long * out * .5 + dz * w * .8, y + long * .72, z + dz * long * out * .5 - dx * w * .8, c, true), e = add(x + dx * long * out * 1.15, y + long * (.95 - .75 * out), z + dz * long * out * 1.15, c, true)
    index.push(p, q, s, q, t, s, s, t, e)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3)); g.setIndex(index)
  fastNormals(g)
  // A blade takes the light of the meadow it stands in.
  const n = g.attributes.normal as T.BufferAttribute
  up.forEach((blade, i) => { if (blade) n.setXYZ(i, 0, 1, 0) })
  return g
}

export class Sods {
  readonly mesh: T.InstancedMesh
  private sods: (Sod & { y: number })[] = []
  private turn = 0
  private readonly m = new T.Matrix4(); private readonly q = new T.Quaternion(); private readonly e = new T.Euler(0, 0, 0, 'YXZ'); private readonly p = new T.Vector3(); private readonly s = new T.Vector3()
  constructor(private readonly site: EarthSite, room = 46) {
    this.mesh = new T.InstancedMesh(sodGeometry(), new T.MeshStandardMaterial({ name: 'Turf', vertexColors: true, roughness: 1, metalness: 0, side: T.DoubleSide }), room)
    this.mesh.name = 'Earth | torn turf'
    // Its blades would stand in their own shadow and be black.
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }
  lay(sods: readonly Sod[]) {
    this.sods = sods.slice(0, this.mesh.instanceMatrix.count).map(s => ({ ...s, y: this.site.height(s.x, s.z) }))
    this.show()
  }
  private show() {
    const { mesh, m, q, e, p, s } = this
    mesh.count = this.sods.length
    this.sods.forEach((d, i) => mesh.setMatrixAt(i, m.compose(p.set(d.x, d.y + d.wide * (.035 + .15 * Math.sin(Math.min(1.5, Math.abs(d.lean)))), d.z), q.setFromEuler(e.set(d.lean, d.yaw, 0)), s.setScalar(d.wide / .5))))
    mesh.instanceMatrix.needsUpdate = true
  }
  /** What the ground under one does, it does too; what is buried or dug away is gone. A few of them are asked every frame. */
  update(dt: number) {
    if (!(dt > 0) || !this.sods.length) return
    let moved = false
    for (let k = 0; k < 6; k++) {
      const i = this.turn++ % this.sods.length, d = this.sods[i], h = this.site.height(d.x, d.z)
      if (Math.abs(h - d.y) < .01) continue
      moved = true
      if (h - d.y > .22 || d.y - h > .5) { this.sods.splice(i, 1); if (!this.sods.length) break } else d.y += Math.max(-.08, Math.min(.08, h - d.y))
    }
    if (moved) this.show()
  }
}
