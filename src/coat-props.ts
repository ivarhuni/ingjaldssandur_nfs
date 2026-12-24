import * as T from 'three'
import { Parts, pivot, steel, dark, red, yellow, ivory, rubber } from './story-machinery-parts'

// What stands about when a house is washed: the pump, the scaffold on wheels, the lift.
// Metres, +z ahead, standing on y = 0.
const zinc = 0xb9c4c9, plank = 0xb98b56, blue = 0x2272b8

let shared: T.MeshStandardMaterial | undefined
const paint = () => shared ??= new T.MeshStandardMaterial({ vertexColors: true, metalness: .28, roughness: .40 })
const cast = (root: T.Object3D) => root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true })

/** A drum of water on two wheels with a motor on it, a gauge, and a tap where the hose begins. */
export class Pump {
  readonly root = new T.Group()
  readonly tap = new T.Vector3(.50, .46, .34)
  private readonly needle: T.Group
  private readonly motor: T.Group
  private t = 0
  /** 0 idle, 1 working, above that it is in trouble. */
  pressure = 0
  constructor() {
    const { root } = this, p = new Parts()
    root.name = 'Pump'
    p.add(red, new T.CylinderGeometry(.36, .36, .92, 28, 1).rotateX(Math.PI / 2).translate(0, .66, 0))
    for (const z of [-.46, .46]) p.add(red, new T.SphereGeometry(.36, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .34, 1).rotateX(z > 0 ? Math.PI / 2 : -Math.PI / 2).translate(0, .66, z))
    for (const z of [-.30, .30]) p.add(steel, new T.TorusGeometry(.366, .013, 8, 36).translate(0, .66, z))
    p.box(ivory, [.02, .20, .46], [.357, .70, 0], .008)
    for (const s of [-1, 1]) { p.bar(dark, .022, [s * .24, .34, -.50], [s * .24, .34, .52]); p.bar(dark, .022, [s * .24, .34, -.50], [s * .20, .98, -.86]); p.bar(steel, .03, [0, .28, .10], [s * .52, .28, .10]) }
    p.bar(rubber, .024, [-.24, .98, -.86], [.24, .98, -.86], 12)
    p.bar(dark, .022, [-.24, .34, .46], [-.24, .02, .46]); p.bar(dark, .022, [.24, .34, .46], [.24, .02, .46])
    p.bar(steel, .030, [.30, .46, .34], [.50, .46, .34], 14)
    p.bar(0xd9a441, .045, [.40, .46, .34], [.45, .46, .34], 14)
    p.bar(red, .055, [.36, .56, .34], [.36, .58, .34], 16)
    p.bar(steel, .014, [.36, .46, .34], [.36, .57, .34], 8)
    p.finish(root, 'Drum', paint())
    for (const s of [-1, 1]) {
      const wheel = pivot(root, 'Wheel', s * .56, .28, .10)
      p.add(rubber, new T.TorusGeometry(.215, .065, 12, 28).rotateY(Math.PI / 2))
      p.add(yellow, new T.CylinderGeometry(.16, .16, .05, 20).rotateZ(Math.PI / 2))
      p.finish(wheel, 'Tyre', paint())
    }
    const motor = this.motor = pivot(root, 'Motor', 0, 1.06, -.08)
    p.box(dark, [.34, .26, .40], [0, .10, 0], .035)
    p.box(yellow, [.36, .11, .42], [0, .26, 0], .03)
    for (let i = 0; i < 6; i++) p.box(steel, [.36, .012, .26], [0, .02 + i * .026, 0])
    p.bar(steel, .026, [.14, .20, -.18], [.22, .40, -.24], 12); p.bar(dark, .032, [.22, .39, -.24], [.23, .47, -.25], 12)
    p.bar(steel, .06, [0, .10, .20], [0, .10, .26], 20)
    p.finish(motor, 'Engine', paint())
    // The gauge: a clock a child can read, green and red.
    const gauge = pivot(root, 'Gauge', 0, 1.17, .34)
    gauge.rotation.x = -.35
    p.bar(dark, .02, [0, -.18, 0], [0, 0, 0], 10)
    p.add(steel, new T.CylinderGeometry(.125, .125, .05, 32).rotateX(Math.PI / 2))
    p.add(ivory, new T.CylinderGeometry(.112, .112, .052, 32).rotateX(Math.PI / 2))
    for (let i = 0; i < 9; i++) { const a = (-.75 + 1.5 * i / 8) * Math.PI * .78; p.add(i > 6 ? 0xe0202a : 0x2c9a52, new T.BoxGeometry(.014, .030, .006).translate(0, .088, .029).rotateZ(-a)) }
    p.finish(gauge, 'Dial', paint())
    this.needle = pivot(gauge, 'Needle', 0, 0, .034)
    p.box(0xe0202a, [.014, .10, .008], [0, .038, 0]); p.bar(dark, .015, [0, 0, -.004], [0, 0, .010], 12)
    p.finish(this.needle, 'Hand', paint())
    cast(root)
  }
  update(dt: number) {
    this.t += dt
    const w = this.pressure, { t } = this
    this.motor.position.y = 1.06 + .006 * Math.sin(t * 71) * (.4 + w)
    this.motor.rotation.z = .012 * Math.sin(t * 57) * (.3 + w)
    const goal = -(-.75 + 1.5 * Math.min(1.05, .12 + .62 * w)) * Math.PI * .78 + .05 * Math.sin(t * 23) * w
    this.needle.rotation.z += (goal - this.needle.rotation.z) * (1 - Math.exp(-dt * 6))
    const mad = Math.max(0, w - 1.1)
    this.root.rotation.z = .05 * mad * Math.sin(t * 41)
    this.root.position.y += 0
  }
  spout(out: T.Vector3) { return out.copy(this.tap).applyMatrix4(this.root.matrixWorld) }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() }) }
}

/** A scaffold that rolls: long side along z, boards at `deck`. */
export class Scaffold {
  readonly root = new T.Group()
  readonly deck = 1.86
  private readonly wheels: T.Group[] = []
  private readonly tower: T.Group
  private roll = 0
  lean = 0
  constructor() {
    const { root } = this, p = new Parts(), x = .56, z = 1.10, h = 2.86
    root.name = 'Rolling scaffold'
    const tower = this.tower = pivot(root, 'Tower', 0, .26, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      p.bar(zinc, .026, [sx * x, 0, sz * z], [sx * x, h - .26, sz * z], 12)
      p.bar(yellow, .034, [sx * x, .92, sz * z], [sx * x, 1.00, sz * z], 12)
    }
    for (const sz of [-1, 1]) for (const y of [.12, .52, .92, 1.32, 1.56]) p.bar(zinc, .019, [-x, y, sz * z], [x, y, sz * z], 10)
    for (const sx of [-1, 1]) for (const y of [.12, 1.54]) p.bar(zinc, .022, [sx * x, y, -z], [sx * x, y, z], 10)
    p.bar(zinc, .016, [x, .16, -z], [x, 1.50, z], 8); p.bar(zinc, .016, [x, 1.50, -z], [x, .16, z], 8)
    // Rails on three sides: the side to the wall is open.
    for (const y of [2.08, 2.52]) { p.bar(zinc, .020, [x, y, -z], [x, y, z], 10); for (const sz of [-1, 1]) p.bar(zinc, .020, [-x, y, sz * z], [x, y, sz * z], 10) }
    for (let i = 0; i < 4; i++) p.box(plank, [.262, .045, 2.30], [-.41 + i * .274, 1.575, 0], .008)
    p.box(blue, [.02, .15, 2.24], [x + .01, 1.68, 0], .004)
    // A bucket hangs there, because one always does.
    p.add(ivory, new T.CylinderGeometry(.13, .10, .24, 20, 1).translate(x + .16, 1.94, .55))
    p.finish(tower, 'Tubes', paint())
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const wheel = pivot(root, 'Castor', sx * x, .13, sz * z)
      p.add(rubber, new T.TorusGeometry(.095, .035, 10, 22).rotateY(Math.PI / 2)); p.add(blue, new T.CylinderGeometry(.075, .075, .04, 16).rotateZ(Math.PI / 2))
      p.finish(wheel, 'Castor', paint())
      this.wheels.push(wheel)
    }
    cast(root)
  }
  update(dt: number, went: number) {
    this.roll += went / .13
    for (const w of this.wheels) w.rotation.x = this.roll
    this.lean += ((dt > 0 ? Math.max(-1, Math.min(1, went / dt * .35)) : 0) - this.lean) * (1 - Math.exp(-dt * 5))
    this.tower.rotation.x = -.03 * this.lean + .004 * Math.sin(this.roll * 2.1)
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() }) }
}
