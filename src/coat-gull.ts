import * as T from 'three'
import { Parts, pivot } from './story-machinery-parts'
import { fastNormals } from './fast-normals'

// The gull of Brekka: large, white, and sure that the roof was cleaned for it.
const white = 0xf7f8f6, grey = 0x9aa6b0, tip = 0x23282e, beak = 0xf6b21c
export class Gull {
  readonly root = new T.Group()
  private readonly wings: { inner: T.Group, outer: T.Group, side: number }[] = []
  private readonly head: T.Group
  private readonly material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide })
  private readonly was = new T.Vector3()
  private readonly v = new T.Vector3()
  private t = 0
  /** 1 flies hard, 0 glides, -1 sits with folded wings. */
  beat = 1
  constructor() {
    const { root } = this, p = new Parts()
    root.name = 'Gull'
    p.oval(white, [.105, .10, .27], [0, 0, 0]); p.oval(grey, [.10, .055, .22], [0, .055, -.05]); p.oval(white, [.075, .075, .12], [0, .03, .20])
    const tail = new T.BufferGeometry()
    tail.setAttribute('position', new T.Float32BufferAttribute([-.04, .01, -.22, .04, .01, -.22, -.11, 0, -.47, .11, 0, -.47], 3)); tail.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(8), 2)); tail.setIndex([0, 1, 2, 1, 3, 2]); fastNormals(tail)
    p.add(white, tail)
    for (const s of [-1, 1]) p.bar(0xf2a08c, .008, [s * .04, -.09, -.02], [s * .04, -.20, -.04], 6)
    p.finish(root, 'Body', this.material)
    const head = this.head = pivot(root, 'Head', 0, .07, .28)
    p.oval(white, [.07, .072, .085], [0, 0, 0]); p.oval(beak, [.017, .020, .065], [0, -.012, .115]); p.oval(0xd8332a, [.012, .010, .014], [0, -.026, .145])
    for (const s of [-1, 1]) { p.oval(0xffd84a, [.012, .018, .018], [s * .060, .014, .038]); p.oval(0x111418, [.008, .010, .010], [s * .068, .014, .042]) }
    p.finish(head, 'Face', this.material)
    for (const side of [-1, 1]) {
      const inner = pivot(root, 'Wing', side * .07, .05, .06), outer = pivot(inner, 'Wing tip', side * .40, 0, 0)
      const sail = (rows: readonly (readonly [number, number, number, number])[], hexes: number[]) => {
        const g = new T.BufferGeometry(), at: number[] = [], index: number[] = [], c = new T.Color(), tint: number[] = []
        rows.forEach(([x, front, rear, y], i) => { at.push(side * x, y, front, side * x, y + .012, (front + rear) / 2, side * x, y - .006, rear); for (let k = 0; k < 3; k++) c.setHex(hexes[i]).toArray(tint, tint.length); if (i) { const a = 3 * i; index.push(a - 3, a - 2, a, a - 2, a + 1, a, a - 2, a - 1, a + 1, a - 1, a + 2, a + 1) } })
        g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); fastNormals(g); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
        const m = new T.Mesh(g, this.material); m.castShadow = true
        return m
      }
      inner.add(sail([[0, .11, -.13, 0], [.14, .13, -.13, .012], [.28, .13, -.12, .016], [.40, .11, -.10, .012]], [grey, grey, grey, grey]))
      outer.add(sail([[0, .11, -.10, .012], [.16, .06, -.12, .008], [.30, -.02, -.14, 0], [.40, -.12, -.19, -.006]], [grey, grey, tip, tip]))
      this.wings.push({ inner, outer, side })
    }
    root.scale.setScalar(1.35)
    root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = true })
  }
  /** After it was put somewhere: it looks where it flies and beats as it needs to. */
  update(dt: number) {
    const { root, v, was } = this
    this.t += dt * (this.beat > 0 ? 9.5 : 3)
    v.copy(root.position).sub(was)
    const flat = Math.hypot(v.x, v.z)
    if (dt > 0 && flat > .1 * dt) {
      const yaw = Math.atan2(v.x, v.z), turn = yaw - root.rotation.y - 2 * Math.PI * Math.round((yaw - root.rotation.y) / (2 * Math.PI)), k = 1 - Math.exp(-dt * 7)
      root.rotation.order = 'YXZ'
      root.rotation.y += turn * k; root.rotation.z += (T.MathUtils.clamp(-turn * 2.2, -.9, .9) - root.rotation.z) * k; root.rotation.x += (Math.atan2(-v.y, flat) * .6 - root.rotation.x) * k
    } else root.rotation.x = root.rotation.z = 0
    was.copy(root.position)
    const flap = this.beat < 0 ? 0 : Math.sin(this.t) * (.25 + .55 * this.beat)
    for (const { inner, outer, side } of this.wings) {
      if (this.beat < 0) { inner.rotation.set(0, side * 1.25, -side * .18); outer.rotation.set(0, side * .42, 0); inner.scale.setScalar(.8) }
      else { inner.scale.setScalar(1); inner.rotation.set(0, 0, side * (.16 + flap)); outer.rotation.set(0, side * .10, side * (-.20 + .7 * Math.sin(this.t - .9) * (.2 + .5 * this.beat))) }
    }
    this.head.rotation.y = this.beat < 0 ? .8 * Math.sin(this.t * .7) : 0
    this.head.rotation.x = this.beat < 0 ? .25 * Math.max(0, Math.sin(this.t * 1.9)) : 0
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() }); this.material.dispose() }
}
