import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { Parts } from '../../story-machinery-parts'

// What they work with: a shovel much too broad for each, and hay. Metres; +z is ahead.

const steel = 0x7d8890, worn = 0xdfe5e6, dark = 0x22262a

/** A broad scoop. Its origin is the back edge of the blade, flat on the floor; the shaft rises behind it. */
export class Shovel {
  readonly root = new T.Group()
  /** Where the right hand holds it, at the end, and the left. */
  readonly high: T.Vector3
  readonly low: T.Vector3
  readonly blade = .54
  /** gap: from one hand to the other. */
  constructor(readonly long: number, readonly rise: number, shaft: number, gear: T.Material, gap = .2) {
    const p = new Parts(), at = (s: number) => [0, .035 + s * Math.sin(rise), -.01 - s * Math.cos(rise)] as const
    this.root.name = 'Moka · shovel'
    // One thick plate that runs up at the back in a round bend; its lip is worn bright by a thousand floors.
    const plate = new T.Shape(), n = 9, bend = .15
    plate.moveTo(.50, 0); plate.lineTo(bend, 0)
    for (let i = 1; i <= n; i++) { const a = i / n * 1.35; plate.lineTo(bend - bend * Math.sin(a), bend * (1 - Math.cos(a))) }
    for (let i = n; i >= 0; i--) { const a = i / n * 1.35; plate.lineTo(bend - (bend - .038) * Math.sin(a), bend - (bend - .038) * Math.cos(a)) }
    plate.lineTo(.50, .030); plate.closePath()
    p.add(steel, new T.ExtrudeGeometry(plate, { depth: .66, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 }).rotateY(-Math.PI / 2).translate(.33, 0, 0))
    p.box(worn, [.67, .024, .07], [0, .014, .508], .008)
    for (const s of [-1, 1]) p.box(steel, [.030, .085, .40], [s * .325, .045, .27], .010)
    p.bar(dark, .027, [0, .040, .03], [...at(.17)], 10, .025)
    p.bar(shaft, .022, [...at(.10)], [...at(long - .06)], 10)
    const [, y, z] = at(long)
    for (const s of [-1, 1]) p.bar(shaft, .014, [...at(long - .10)], [s * .058, y, z], 8)
    p.bar(dark, .014, [-.062, y, z], [.062, y, z], 10)
    const mesh = p.finish(this.root, 'Moka · shovel', gear)
    mesh.castShadow = mesh.receiveShadow = true
    this.high = new T.Vector3(...at(long)); this.low = new T.Vector3(...at(long - gap))
  }
  /** A place on the shaft, so many metres from the blade. */
  shaft(s: number, out: T.Vector3) { return out.set(0, .035 + s * Math.sin(this.rise), -.01 - s * Math.cos(this.rise)) }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() }) }
}

/** Loose hay: a cushion of bent stalks, thick enough that nothing shows through it. Made once, drawn wherever some lies. */
export function haySheaf(stalks: number, seed: number) {
  const at: number[] = [], out: number[] = [], colour: number[] = [], index: number[] = [], c = new T.Color(), v = new T.Vector3(), n = new T.Vector3()
  let s = seed | 0
  const dice = () => ((s = Math.imul(s, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
  const core = new T.IcosahedronGeometry(.80, 3), cp = core.attributes.position
  for (let i = 0; i < cp.count; i++) { v.fromBufferAttribute(cp, i); const k = .92 + .10 * Math.sin(v.x * 9 + v.z * 7) + .06 * Math.sin(v.y * 17 - v.x * 13); cp.setXYZ(i, v.x * k, v.y * k, v.z * k) }
  fastNormals(core)
  for (let i = 0; i < cp.count; i++) { at.push(cp.getX(i), cp.getY(i), cp.getZ(i)); n.fromBufferAttribute(core.attributes.normal, i); out.push(n.x, n.y, n.z); c.setHex(0x8a7a3e).multiplyScalar(.62 + .25 * dice()); colour.push(c.r, c.g, c.b) }
  for (let i = 0; i < cp.count; i++) index.push(i)
  core.dispose()
  const a = new T.Vector3(), b = new T.Vector3(), side = new T.Vector3()
  for (let k = 0; k < stalks; k++) {
    // From a place on the cushion, nearly along it, a little outwards.
    n.set(dice() * 2 - 1, dice() * 2 - 1, dice() * 2 - 1).normalize()
    a.copy(n).multiplyScalar(.76 + .20 * dice())
    b.set(dice() - .5, (dice() - .5) * .5, dice() - .5).addScaledVector(n, .10 - n.dot(v.set(0, 0, 0))).normalize()
    const long = .34 + .5 * dice(), wide = .010 + .010 * dice(), bend = .10 + .22 * dice()
    side.crossVectors(b, n).normalize().multiplyScalar(wide)
    const from = at.length / 3
    c.setHex([0xc9b45c, 0xb7a850, 0x9fa04c, 0xd8c67c][Math.floor(dice() * 4)]).multiplyScalar(.80 + .35 * dice())
    for (let i = 0; i <= 3; i++) {
      const u = i / 3 - .5
      v.copy(a).addScaledVector(b, u * long).addScaledVector(n, -bend * 4 * u * u * .5)
      for (const e of [-1, 1]) { at.push(v.x + side.x * e, v.y + side.y * e, v.z + side.z * e); out.push(n.x, n.y, n.z); colour.push(c.r, c.g, c.b) }
      if (i) { const o = from + 2 * i; index.push(o - 2, o - 1, o, o - 1, o + 1, o) }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(out, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  return g
}
