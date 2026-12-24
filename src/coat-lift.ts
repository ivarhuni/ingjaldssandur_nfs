import * as T from 'three'
import { parkedMassey } from './parked-massey'
import { Parts, pivot, steel, dark, yellow, red } from './story-machinery-parts'
import { Spring } from './hands-worker'

// Grandfather's own invention: an arm on the back of the Massey with a basket at its end.
// The arm folds in two places, the basket hangs level and swings when somebody in it pushes.
let shared: T.MeshStandardMaterial | undefined
const paint = () => shared ??= new T.MeshStandardMaterial({ vertexColors: true, metalness: .30, roughness: .40 })
const lower = 4.7, upper = 4.9

export class Lift {
  readonly root = new T.Group()
  /** The basket, its boards at y = 0, in the world. */
  readonly basket = new T.Group()
  /** Where the basket should be. */
  readonly want = new T.Vector3()
  private readonly arm: T.Group
  private readonly elbow: T.Group
  private readonly rams: { rod: T.Object3D, from: T.Vector3, to: T.Vector3, a: T.Object3D, b: T.Object3D }[] = []
  private readonly wheels: { hub: T.Object3D, r: number }[] = []
  private readonly now = [new Spring(0, 26, 7.5), new Spring(0, 26, 7.5), new Spring(0, 26, 7.5)]
  private readonly swing = [new Spring(0, 34, 2.6), new Spring(0, 34, 2.6)]
  private readonly shoulder = new T.Vector3(0, 1.52, 2.35)
  private readonly v = new T.Vector3()
  private readonly w = new T.Vector3()
  private fresh = true
  private t = 0
  constructor() {
    const { root, basket } = this, p = new Parts()
    root.name = 'Massey with a basket'
    const massey = parkedMassey(true)
    if (massey) { root.add(massey); for (const hub of massey.children) if (hub instanceof T.Group) this.wheels.push({ hub, r: hub.position.y }) }
    // The stand on the three point linkage, with two legs and a turning ring.
    p.box(dark, [1.5, .14, .34], [0, .62, 2.30], .03)
    for (const s of [-1, 1]) { p.bar(dark, .06, [s * .72, .62, 2.30], [s * 1.18, .10, 2.55], 12); p.add(dark, new T.CylinderGeometry(.18, .20, .05, 20).translate(s * 1.18, .05, 2.55)) ; p.bar(steel, .035, [s * .40, .62, 2.25], [s * .34, .72, 1.55], 10) }
    p.add(yellow, new T.CylinderGeometry(.20, .26, .74, 24).translate(0, 1.04, 2.35)); p.add(steel, new T.CylinderGeometry(.27, .27, .06, 28).translate(0, 1.40, 2.35))
    p.finish(root, 'Stand', paint())
    const arm = this.arm = pivot(root, 'Arm', ...this.shoulder.toArray())
    p.box(yellow, [.20, .26, lower], [0, 0, lower / 2], .03); p.box(dark, [.24, .34, .36], [0, 0, 0], .05); p.box(red, [.206, .08, .60], [0, .05, 1.2], .01); p.box(red, [.206, .08, .60], [0, .05, 3.4], .01)
    p.bar(steel, .055, [-.16, 0, 0], [.16, 0, 0], 16); p.bar(steel, .055, [-.16, 0, lower], [.16, 0, lower], 16)
    p.finish(arm, 'Lower arm', paint())
    const elbow = this.elbow = pivot(arm, 'Elbow', 0, 0, lower)
    p.box(yellow, [.16, .20, upper], [0, 0, upper / 2], .025); p.box(dark, [.22, .28, .34], [0, 0, 0], .05); p.box(red, [.166, .07, .60], [0, .03, 2.4], .01)
    p.pipe(dark, .022, [[.10, .12, 0], [.12, .15, 1.6], [.10, .13, 3.3], [.08, .10, upper]])
    p.finish(elbow, 'Upper arm', paint())
    const ram = (a: T.Object3D, from: T.Vector3, b: T.Object3D, to: T.Vector3) => {
      const rod = new T.Group()
      p.bar(dark, .062, [0, 0, 0], [0, 0, .54], 16); p.bar(steel, .036, [0, 0, .5], [0, 0, 1], 14)
      p.finish(rod, 'Ram', paint()); root.add(rod)
      this.rams.push({ rod, from, to, a, b })
    }
    ram(root, new T.Vector3(0, .80, 2.35), arm, new T.Vector3(0, -.12, 1.5)); ram(arm, new T.Vector3(0, .16, 3.0), elbow, new T.Vector3(0, .14, 1.1))
    // The basket: zinc bars, boards, a bar to hold on to, a rubber duck.
    const x = .72, z = .62
    for (const y of [.06, .52, 1.02]) for (const s of [-1, 1]) { p.bar(steel, .024, [-x, y, s * z], [x, y, s * z], 10); p.bar(steel, .024, [s * x, y, -z], [s * x, y, z], 10) }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) p.bar(steel, .022, [sx * x, .02, sz * z], [sx * x, 1.02, sz * z], 10)
    p.box(0xa87b48, [2 * x, .05, 2 * z], [0, 0, 0], .01)
    p.box(yellow, [2 * x + .06, .16, .03], [0, .18, z + .02], .008); p.box(yellow, [2 * x + .06, .16, .03], [0, .18, -z - .02], .008); p.box(yellow, [.03, .16, 2 * z], [x + .02, .18, 0], .008); p.box(yellow, [.03, .16, 2 * z], [-x - .02, .18, 0], .008)
    p.oval(0xffd21f, [.075, .06, .10], [x, 1.10, z]); p.oval(0xffd21f, [.05, .05, .05], [x, 1.19, z + .06]); p.oval(0xf08a1c, [.022, .012, .03], [x, 1.185, z + .115])
    p.box(dark, [.30, .14, .30], [0, -.09, 0], .03)
    p.finish(basket, 'Basket', paint())
    basket.name = 'Basket'
    for (const o of [root, basket]) o.traverse(m => { if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true })
  }
  /** went: metres the tractor rolled ahead. push: how hard somebody up there is pushed back, and the way (the world). */
  update(dt: number, went: number, push = 0, px = 0, pz = 0) {
    this.t += dt
    const { root, basket, now, want, v, w, arm, elbow, swing } = this
    for (const { hub, r } of this.wheels) hub.rotation.x -= went / r
    if (this.fresh) { now[0].x = want.x; now[1].x = want.y; now[2].x = want.z; this.fresh = false }
    basket.position.set(now[0].to(want.x, dt), now[1].to(want.y, dt), now[2].to(want.z, dt))
    swing[0].v += px * push * dt * 3; swing[1].v += pz * push * dt * 3
    basket.position.x += swing[0].to(0, dt) * .6; basket.position.z += swing[1].to(0, dt) * .6
    basket.position.y += .02 * Math.sin(this.t * 1.7)
    basket.rotation.set(swing[1].x * .5, root.rotation.y, -swing[0].x * .5)
    // ---- the arm reaches for the bottom of the basket
    root.updateWorldMatrix(true, false)
    v.set(0, -.14, 0).add(basket.position)
    root.worldToLocal(v).sub(this.shoulder)
    const flat = Math.hypot(v.x, v.z), d = Math.min(lower + upper - .02, Math.max(.6, v.length())), up = Math.atan2(v.y, flat)
    const a = Math.acos(T.MathUtils.clamp((lower * lower + d * d - upper * upper) / (2 * lower * d), -1, 1)), b = Math.acos(T.MathUtils.clamp((lower * lower + upper * upper - d * d) / (2 * lower * upper), -1, 1))
    arm.rotation.set(-(up + a), Math.atan2(v.x, v.z), 0, 'YXZ')
    elbow.rotation.x = Math.PI - b
    root.updateMatrixWorld(true)
    for (const { rod, from, to, a: one, b: two } of this.rams) {
      root.worldToLocal(one.localToWorld(v.copy(from))); root.worldToLocal(two.localToWorld(w.copy(to)))
      rod.position.copy(v); rod.lookAt(root.localToWorld(v.copy(w))); rod.scale.z = Math.max(.1, rod.position.distanceTo(w))
    }
  }
  jump() { this.fresh = true; for (const s of [...this.now, ...this.swing]) { s.v = 0 } for (const s of this.swing) s.x = 0 }
  dispose() { for (const o of [this.root, this.basket]) o.traverse(m => { if (m instanceof T.Mesh) m.geometry.dispose() }) }
}
