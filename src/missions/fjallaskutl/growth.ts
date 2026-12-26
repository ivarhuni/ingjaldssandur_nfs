import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { solidMaterial } from '../motokross/bikes'
import { look, Solid, type V } from '../motokross/solid-kit'
import { clamp, lots_, mix, part, spotAt, type PartId, type Trail } from './trail'

// What grows beside the way: straw-coloured tufts, heather that is still in
// flower, and tall sand grass where the beach begins. Nobody rides through it by
// mistake: it stands beside the wheel tracks and thickens towards the hem.

type Kind = 'tuft' | 'heather' | 'dune'
const grows: readonly { part: PartId, kind: Kind, many: number, near: number, far: number }[] = [
  { part: 'start', kind: 'tuft', many: 70, near: 1.8, far: 14 }, { part: 'start', kind: 'heather', many: 26, near: 2.4, far: 14 },
  { part: 'wall', kind: 'tuft', many: 230, near: 1.3, far: 13 }, { part: 'wall', kind: 'heather', many: 70, near: 2, far: 13 },
  { part: 'bog', kind: 'tuft', many: 130, near: 6.4, far: 14 },
  { part: 'rim', kind: 'tuft', many: 150, near: 4.5, far: 13 },
  { part: 'sand', kind: 'dune', many: 330, near: 8.5, far: 16 },
]
let white: T.DataTexture | undefined
/** The picture of whatever has no number painted on it: one white point, for all of them and for every visit. */
export function plainMap() {
  if (!white) { white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true }
  return white
}
const m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), k = new T.Vector3()

export function growth(trail: Trail, from: number, to: number) {
  const root = new T.Group(), fine = activeGraphics().shader === 'high', lot = lots_(271), lists = new Map<string, T.Matrix4[]>(), shapes: Record<Kind, T.BufferGeometry> = { tuft: blades(16, .20, .36, 5), heather: heather(), dune: blades(20, .34, .74, 9) }
  root.name = 'What grows beside the way'
  for (const g of grows) {
    const a = part(g.part)
    if (a.from < from - 1 || a.to > to + 1) continue
    for (let i = 0, n = Math.round(g.many * (fine ? 1 : .45)); i < n; i++) {
      // They stand in families.
      const home = mix(a.from + 2, a.to - 2, lot()), side = lot() < .5 ? -1 : 1, off = mix(g.near, g.far, lot() ** 1.3)
      for (let j = 0, all = g.kind === 'heather' ? 2 : 1; j < all; j++) {
        const s = clamp(home + (lot() - .5) * 1.2, a.from + 1, a.to - 1), lat = side * (off + j * .4), at = spotAt(s, g.kind === 'dune' ? Math.abs(lat) : lat), high = trail.skin(s, g.kind === 'dune' ? Math.abs(lat) : lat)
        if (high < trail.land.height(at.x, at.z) - .05) continue
        const size = .75 + .65 * lot(), key = g.kind + ' ' + Math.floor(s / 110)
        const one = m.compose(p.set(at.x, high - .03, at.z), q.setFromEuler(e.set(.16 * (lot() - .5), lot() * 6.283, .16 * (lot() - .5))), k.set(size, size * (.8 + .4 * lot()), size)).clone()
        const list = lists.get(key)
        if (list) list.push(one); else lists.set(key, [one])
      }
    }
  }
  const material = solidMaterial(plainMap(), 'What grows beside the way', false, { team: { first: 0xffffff, second: 0xffffff, number: '', name: '' }, state: new T.Vector4() })
  for (const [key, list] of lists) {
    const mesh = new T.InstancedMesh(shapes[key.split(' ')[0] as Kind], material, list.length)
    list.forEach((one, i) => mesh.setMatrixAt(i, one))
    mesh.name = 'Growing: ' + key; mesh.receiveShadow = true; mesh.castShadow = false
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
  return root
}
const straw = [0xb7a35c, 0x8f9a4c, 0xc7b26a, 0x748a40]
function blades(many: number, low: number, high: number, seed: number) {
  const s = new Solid(), lot = lots_(seed * 131 + 7)
  for (let i = 0; i < many; i++) {
    const a = i / many * 6.283 + lot(), h = mix(low, high, lot()), lean = h * (.25 + .55 * lot()), root = .02 + .07 * lot(), wide = .011 + .008 * lot(), c = Math.cos(a), n = Math.sin(a), side = (i % 2 ? 1 : -1)
    // Half of them show their back to whoever looks: it closes the tuft from every side.
    s.grid(look(straw[i % 4], .85), 1, 3, (u, v): V => { const w = (u - .5) * side * wide * 2 * (1 - v * .9), r = root + lean * v * v; return [c * r - n * w, h * v * (1 - .22 * v * v), n * r + c * w] })
  }
  return s.geometry()
}
function heather() {
  const s = new Solid(), lot = lots_(77), twig = look(0x4c4a2c, .95), leaf = look(0x5d6b36, .95)
  s.ball(leaf, [0, .02, 0], [.20, .10, .18], 9, 5)
  for (let i = 0; i < 20; i++) {
    const a = lot() * 6.283, r = .17 * Math.sqrt(lot()), h = .11 + .11 * lot(), x = Math.cos(a) * r, z = Math.sin(a) * r, bloom = look([0xb0578c, 0x96487a, 0xc77aa6][i % 3], .9)
    s.tube(i % 3 ? leaf : twig, [[x, .05, z], [x * 1.35, h, z * 1.35]], .006, { sides: 3, steps: 1, caps: false })
    s.ball(bloom, [x * 1.38, h + .012, z * 1.38], [.016, .034, .016], 5, 3)
  }
  return s.geometry()
}
