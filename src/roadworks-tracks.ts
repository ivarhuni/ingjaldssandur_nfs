import * as T from 'three'
import { Machined as Parts } from './machine-parts'
import { tau } from './story-machinery-parts'
import { charcoal, ink, sides, worn } from './roadworks-machines-parts'

// Crawler tracks that are what they are: steel shoes with two bars each on a
// chain, over a drive wheel, an idler, five rollers below and two on top. The top
// run hangs between its rollers, and it clanks, because every shoe goes over the
// wheel one at a time.

const pitch = .152
export interface Crawler { /** Metres each side has gone. */ (left: number, right: number, shake?: number): void }

export function crawler(parent: T.Group, g: Parts, x: number, half: number, width: number, colour: number): Crawler {
  const r = .40, y = r + .058, run = half * 2, loop = run * 2 + tau * r, n = Math.round(loop / pitch), step = loop / n
  const shoe = new Parts(), plate = 0x6b655c, bar = 0x8b857a
  shoe.box(plate, [width, .034, step * .93], [0, 0, 0], .006)
  for (const s of sides) {
    shoe.box(bar, [width * .985, .05, .02], [0, -.036, s * step * .27])
    // The lips bend up where two shoes meet, and the bolts.
    shoe.box(plate, [width * .97, .02, .02], [0, .012, s * step * .44])
    shoe.box(ink, [.055, .085, step * .86], [s * .115, .055, 0], .01)
    for (const d of sides) shoe.bar(0x45423d, .014, [s * .20, -.02, d * .02], [s * .20, -.028, d * .02], 6)
  }
  const made = shoe.finish(parent, 'shoe')
  parent.remove(made)
  // The links lie in the dark between the wheels, and all of it has been in the mud.
  const { bake, above, position } = made.geometry.attributes as Record<string, T.BufferAttribute>
  for (let i = 0; i < bake.count; i++) { bake.setX(i, position.getY(i) > .03 ? .34 : .86); above.setX(i, .6) }
  const belt = new T.InstancedMesh(made.geometry, made.material, 2 * n)
  belt.name = 'Crawler shoes'
  belt.instanceMatrix.setUsage(T.DynamicDrawUsage)
  belt.boundingSphere = new T.Sphere(new T.Vector3(0, y, 0), half + 1.3)
  parent.add(belt)
  for (const s of sides) {
    const xc = x * s, edge = xc + s * width * .30
    // The frame between the wheels, open enough to see the chain.
    g.box(ink, [width * .46, .30, run - .55], [xc, y + .02, 0], .05)
    g.box(colour, [width * .50, .13, run - .75], [xc, y + .10, 0], .03)
    g.box(charcoal, [width * .52, .05, run - .9], [xc, y - .09, 0], .01)
    for (const z of [-.42, .42]) g.bar(worn, .075, [xc - .14, y + r - .155, z * half], [xc + .14, y + r - .155, z * half], 14)
    for (let i = 0; i < 6; i++) { const z = (i - 2.5) * run * .148; g.bar(ink, .115, [xc - .17, .185, z], [xc + .17, .185, z], 16); g.bar(worn, .05, [xc - .185, .185, z], [xc + .185, .185, z], 10) }
    for (const end of sides) {
      const z = end * half
      g.bar(charcoal, r - .10, [xc - .05, y, z], [xc + .05, y, z], 26)
      g.bar(worn, r * .56, [xc - .19, y, z], [xc + .19, y, z], 22)
      g.bar(end > 0 ? colour : ink, r * .44, [xc - .235, y, z], [xc + .235, y, z], 18)
      for (let i = 0; i < 8; i++) { const a = i / 8 * tau; g.bar(ink, .02, [edge + s * .04, y + Math.sin(a) * r * .32, z + Math.cos(a) * r * .32], [edge + s * .072, y + Math.sin(a) * r * .32, z + Math.cos(a) * r * .32], 6) }
      if (end > 0) for (let i = 0; i < 13; i++) { const a = i / 13 * tau; g.box(worn, [.09, .10, .07], [xc, y + Math.sin(a) * (r - .09), z + Math.cos(a) * (r - .09)], .015, -a) }
    }
  }
  const m = new T.Matrix4()
  let was = [NaN, NaN, NaN]
  return (left, right, shake = 0) => {
    if (was[0] === left && was[1] === right && was[2] === shake) return
    was = [left, right, shake]
    for (let i = 0; i < 2 * n; i++) {
      const s = i < n ? -1 : 1, gone = s < 0 ? left : right, u = T.MathUtils.euclideanModulo(gone + i * step, loop), top = u >= loop / 2, t = top ? u - loop / 2 : u
      if (t <= run) {
        const k = t / run, hang = top ? -.075 * Math.sin(k * Math.PI * 2.4 + .3) ** 2 - shake * .02 * Math.sin(k * 19 + gone * 41) : 0
        m.makeRotationX(top ? Math.PI : 0).setPosition(x * s, y + (top ? r + hang : -r), top ? half - t : -half + t)
      } else {
        const a = (t - run) / r
        m.makeRotationX((top ? Math.PI : 0) - a).setPosition(x * s, y + (top ? 1 : -1) * Math.cos(a) * r, (top ? -1 : 1) * (half + Math.sin(a) * r))
      }
      belt.setMatrixAt(i, m)
    }
    belt.instanceMatrix.needsUpdate = true
  }
}
