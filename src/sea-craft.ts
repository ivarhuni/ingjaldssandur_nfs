import * as T from 'three'
import { formOf, type Form, type Role } from './sea-craft-forms'
import { paddles, setJoint, Yard, type CraftRun, type Joint, type Pose } from './sea-craft-kit'
import type { Car, VehicleModel } from './types'

// A vehicle that has a boat folded away in it. open runs from 0, a car, to 1, a
// boat, and back. Its own wheels take part: they lie down in the hull, turn
// round and spin as jets, grow paddles or rise as fans, and they are back in
// their arches, turning, when the sand comes.

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (t: number) => t * t * (3 - 2 * t)
const snap = (t: number) => t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2

interface Slot { side: number, front: boolean, role: Role, base: T.Vector3, camber: number, toe: number, hub?: T.Object3D, wheel?: T.Object3D, index: number, a: number, b: number, via: Pose, to: Pose }

const move = new T.Matrix4(), back = new T.Matrix4(), own = new T.Matrix4(), turn = new T.Euler(), way = new T.Quaternion(), place = new T.Vector3(), one = new T.Vector3(1, 1, 1)

export class SeaCraft {
  readonly root = new T.Group()
  readonly form: Form
  readonly length: number
  readonly beam: number
  /** Where water shoots out behind, in the frame of the vehicle. */
  readonly jets: T.Vector3[] = []
  /** Muzzles of its water cannons, if it has any. */
  readonly muzzles: T.Object3D[] = []
  private readonly yard: Yard
  private readonly slots: Slot[] = []
  private readonly tyres?: T.InstancedMesh
  private readonly pool?: T.Object3D
  private readonly clicks: number[]
  private last = 0
  /** Something has just clicked shut or come loose, 0 to 1 by its size. */
  click = 0

  constructor(readonly model: VehicleModel, car: Car, id: string = car.id) {
    const paint = new T.Color(car.paint).getHex(), accent = new T.Color(car.accent).getHex(), form = this.form = formOf(id, paint, accent), { hull } = form
    const coat = new T.MeshPhysicalMaterial({ name: 'Boat enamel', vertexColors: true, side: T.DoubleSide, metalness: .12, roughness: .40, clearcoat: 1, clearcoatRoughness: .06 })
    const bright = new T.MeshBasicMaterial({ name: 'Boat light', vertexColors: true, toneMapped: false })
    this.root.name = 'Boat'
    const yard = this.yard = new Yard(this.root, coat, bright)
    if (hull) yard.hull(hull)
    form.fit?.(yard, paint)
    this.length = hull ? hull.stern - hull.stem : form.tune.length
    this.beam = hull ? hull.beam : form.tune.beam / 2
    const { root } = model, front = model.axles.front, rear = model.axles.rear, stern = hull?.stern ?? rear + .6
    const add = (side: number, isFront: boolean, base: T.Vector3, r: number, hub: T.Object3D | undefined, index: number) => {
      const role = isFront ? form.front : form.rear, wide = Math.abs(base.x)
      const reach: Record<Role, [Pose, Pose, number, number]> = {
        none: [[0, 0, 0], [0, 0, 0], 0, 1],
        tuck: [[side * (wide + .05), base.y + .05, base.z, 0, 0, side * .8], [side * (wide - .16), base.y + .16, base.z, 0, 0, side * 1.5], 0, .34],
        jet: [[side * (wide + .42), base.y + .12, (base.z + stern) / 2 + .2, 0, -side * .7, 0], [side * (id === 'cx3' ? 1.42 : Math.min(.60, wide - .2)), id === 'cx3' ? .16 : .34, stern + .16, 0, -side * Math.PI / 2, 0], .16, .70],
        paddle: [[side * wide, base.y, base.z], [side * wide, base.y, base.z], 0, .4],
        fan: [[side * (wide + .45), base.y + .8, base.z + .4, 0, -side * .5, 0], [side * .56, 1.86, 2.36, 0, -side * Math.PI / 2, 0], .14, .72],
        spare: [[side * (wide + .42), base.y + .30, (base.z + stern) / 2 + .1, 0, -side * .6, 0], [side * .56, .74, stern + .16, 0, -side * Math.PI / 2, 0], .16, .70],
        float: [[side * (wide + .28), base.y + .2, base.z, 0, 0, -side * .7], [side * (wide + (hull && wide < hull.beam ? -.14 : .20)), hull && wide < hull.beam ? hull.sheer + hull.rise * .5 + .16 : .22, base.z - (hull && wide < hull.beam ? .5 : 0), 0, 0, -side * 1.55], .04, .52],
      }
      const [via, to, a, b] = reach[role]
      this.slots.push({ side, front: isFront, role, base: base.clone(), camber: hub?.rotation.z ?? 0, toe: hub?.rotation.y ?? 0, hub, wheel: hub?.children[0], index, a, b, via, to })
      if (role === 'paddle' && hub) paddles(yard, hub.children[0] ?? hub, r, Math.min(.5, (model.axles.rearTyre?.width ?? .4) * .8), .30, 10, 0xf4f3ec, paint)
      if (role === 'jet' || role === 'fan' && !isFront) this.jets.push(new T.Vector3(to[0], role === 'fan' ? .1 : to[1] - .1, stern + .2))
    }
    for (const node of [...root.children]) if (node instanceof T.Group && node !== model.lamps.frame && Math.abs(node.position.x) > .3 && node.children.length && (Math.abs(node.position.z - front) < .02 || Math.abs(node.position.z - rear) < .02)) {
      add(Math.sign(node.position.x), Math.abs(node.position.z - front) < .02, node.position, node.position.y, node, -1)
    }
    const tyres = root.getObjectByName('Trail tyres')
    if (tyres instanceof T.InstancedMesh) {
      this.tyres = tyres
      for (let i = 0; i < tyres.count; i++) { tyres.getMatrixAt(i, move); place.setFromMatrixPosition(move); add(Math.sign(place.x), place.z < 0, place, model.axles.radius, undefined, i) }
    }
    if (!this.jets.length) for (const x of form.rear === 'paddle' || form.rear === 'none' || id === 'quad' ? [0] : [-.46, .46]) this.jets.push(new T.Vector3(x, .10, stern + .2))
    this.root.traverse(node => { if (node.name === 'Boat · muzzle') this.muzzles.push(node) })
    this.pool = root.children.find(node => node.name === 'Tyre shadows and sill light')
    this.clicks = [...new Set(yard.joints.map(j => Math.round(j.b * 50) / 50))].sort((a, b) => a - b)
    root.add(this.root)
    this.pose(0, { dt: 0, seconds: 0, speed: 0, throttle: 0, steer: 0, boost: false, air: 0 })
  }

  /** After every update of the vehicle, which puts its wheels where a car has them. */
  pose(open: number, run: CraftRun) {
    const { yard, slots, tyres } = this
    this.click = 0
    for (const c of this.clicks) if ((this.last < c) !== (open < c)) this.click = Math.max(this.click, c > .95 ? .5 : .85)
    if (this.pool) this.pool.visible = open <= .02
    if (open <= 0 && this.last <= 0 && run.dt > 0) return
    this.last = open
    this.root.visible = open > 0
    for (const joint of yard.joints as Joint[]) setJoint(joint, open)
    for (const s of slots) {
      if (s.role === 'none') continue
      const t = clamp((open - s.a) / (s.b - s.a)), first = t < .5, k = first ? ease(t * 2) : snap(t * 2 - 1), p = first ? undefined : s.via, q = first ? s.via : s.to
      const { hub } = s
      if (hub) {
        if (t <= 0) { hub.position.x = s.base.x; hub.position.z = s.base.z; hub.rotation.x = 0; hub.rotation.z = s.camber; if (!s.front) hub.rotation.y = s.toe; continue }
        const x = p ? p[0] : s.base.x, y = p ? p[1] : hub.position.y, z = p ? p[2] : s.base.z, ry = p ? p[4] ?? 0 : hub.rotation.y, rz = p ? p[5] ?? 0 : hub.rotation.z
        hub.position.set(x + (q[0] - x) * k, y + (q[1] - y) * k, z + (q[2] - z) * k)
        hub.rotation.y = ry + ((q[4] ?? 0) - ry) * k
        hub.rotation.z = rz + ((q[5] ?? 0) - rz) * k
      } else if (tyres && t > 0) {
        const x = p ? p[0] : s.base.x, y = p ? p[1] : s.base.y, z = p ? p[2] : s.base.z, ry = p ? p[4] ?? 0 : 0, rz = p ? p[5] ?? 0 : 0
        tyres.getMatrixAt(s.index, own)
        turn.set(0, ry + ((q[4] ?? 0) - ry) * k, rz + ((q[5] ?? 0) - rz) * k)
        move.compose(place.set(x + (q[0] - x) * k, y + (q[1] - y) * k, z + (q[2] - z) * k), way.setFromEuler(turn), one).multiply(back.makeTranslation(-s.base.x, -s.base.y, -s.base.z)).multiply(own)
        tyres.setMatrixAt(s.index, move)
        tyres.instanceMatrix.needsUpdate = true
      }
    }
    if (open > 0) for (const live of yard.alive) live(run, open)
  }

  /** How fast its wheels turn for the vehicle's own update: a jet screams, a paddle churns. */
  spin(speed: number, throttle: number, open: number) {
    const { rear } = this.form
    if (open <= 0) return speed
    if (rear === 'paddle') return speed * .55 + throttle * 9
    if (rear === 'jet' || rear === 'fan') return Math.max(speed, 14 + throttle * 46) * open + speed * (1 - open)
    return speed * (1 - open)
  }
}
