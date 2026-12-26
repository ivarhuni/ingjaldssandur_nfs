import * as T from 'three'
import type { Sight } from './calm-lens'
import { DigControl } from './roadworks-dig'
import type { Digger } from './roadworks-digger'
import { halfRoad, layer, roadTarget, trench, trenchFloor } from './roadworks-lay'
import { culvert, pipeLong, pipeRound, slings } from './roadworks-props'
import { DigShift, type Bed } from './roadworks-shift'
import { mouthSight } from './roadworks-sights'
import { roadAcross, slideMiddle } from './roadworks-slide'
import { clamp, turnBy, type Step, type Work, type Works } from './roadworks-works'

// The third step: the steel pipe hangs on the arm of the same digger, over the
// trench. It goes down and lies; three buckets of stone cover it; and the brook
// runs through and comes out below the road.

const stand = { u: 17.2, v: 14.5 } as const, heapAt = { u: 15.6, v: 7.9 } as const
/** Seconds the pipe takes on its way down. */
const lowering = 11
/** Where it stands afterwards, at the roadside beyond the stretch. */
const parked = { u: 80, v: roadAcross + 5.2 } as const
const soft = (k: number) => { const t = clamp(k); return t * t * (3 - 2 * t) }
const buckets = [roadAcross + .2, roadAcross - 3.1, roadAcross + 3.2] as const
const stone = Float32Array.of(.06, .04, 0, .9)

export class PipeStep implements Step {
  readonly dig: DigControl
  readonly shift: DigShift
  readonly pipe = culvert()
  private readonly sling = slings()
  readonly over: Sight; private below!: Sight
  /** Round its arm goes the way of the lens to the mouth of the pipe. */
  private readonly round: T.Vector3
  /** And from there high over the heaps to the lorry with the gravel. */
  readonly back: T.Vector3
  private part: 'lowers' | 'lets go' | 'covers' | 'runs' = 'lowers'
  private t = 0
  private filled = 0
  /** How far each third of the trench is filled up, 0 to 1. */
  private readonly rises = [0, 0, 0]
  private readonly hook = new T.Vector3(); private readonly lies = new T.Vector3(); private readonly a = new T.Vector3(); private readonly b = new T.Vector3()
  private readonly box: Bed = { x: 0, z: 0, rim: 0, radius: .8 }
  private readonly want = { look: 0, r: 0 }
  private readonly spot = { x: 0, z: 0, heading: 0 }

  constructor(private readonly works: Works, readonly digger: Digger) {
    const { site, along, ctx } = works, f = site.field, low = f.old(f.worldX(slideMiddle, roadAcross), f.worldZ(slideMiddle, roadAcross)), v = roadAcross - .15
    this.dig = new DigControl(site, f.worldX(stand.u, stand.v), f.worldZ(stand.u, stand.v), along, this.digger)
    this.lies.set(f.worldX(trench.u, v), low + trenchFloor(v) + pipeRound + .03, f.worldZ(trench.u, v))
    const heap = works.at(heapAt.u, heapAt.v), p = this.digger.root.position, base = p.y
    const way = turnBy(Math.atan2(heap.x - p.x, p.z - heap.z) - along)
    this.shift = new DigShift(this.dig, {
      floor: (x, z) => f.old(x, z) + .04,
      arc: [way - .16, way + .16],
      rest: along - .3,
      bed: () => {
        if (this.filled > 2) return undefined
        works.at(trench.u, buckets[this.filled], this.a)
        this.box.x = this.a.x; this.box.z = this.a.z; this.box.rim = low
        return this.box
      },
    })
    this.dig.limit = this.shift.plan.floor
    this.dig.tipped = () => { this.filled = Math.min(3, this.filled + 1) }
    ctx.root.add(this.pipe, this.sling.root)
    for (const o of [this.pipe, this.sling.root]) works.above(o)
    this.over = { eye: works.at(13.6, 25.6, undefined, 0).setY(base + 7.4), aim: works.at(20.4, 12.6, undefined, 0).setY(base + .4), fov: 48, travel: 4, round: works.at(-24, 19, undefined, 0).setY(base + 11) }
    this.round = works.at(42, 20, undefined, 0).setY(base + 5)
    this.back = works.at(9, -3, undefined, 0).setY(base + 8)
    this.away(true)
  }
  get root() { return this.digger.root }
  get cab() { return this.digger.cab }
  get sight() { return this.part === 'runs' ? this.below : this.over }
  get wanted() { return this.part !== 'runs' && !(this.part === 'covers' && this.filled > 2) }
  /** The second of two takes the bucket and covers it. */
  get helps() { return this.part === 'covers' && this.filled <= 2 }
  get done() { return this.part === 'runs' && this.t > 9.5 }
  get power() { return Math.max(this.dig.strain * .8, .3 * this.dig.whine) }
  get speed() { return 0 }
  get sound() { return { tracked: false, stone: this.dig.strain * .7, gravel: Math.max(this.works.pour * .8, clamp(this.works.flow * 2.2)) } }

  begin() {
    const { digger, works } = this
    works.at(stand.u, stand.v, digger.root.position)
    digger.heading = digger.look = works.along
    digger.equip('bucket', true)
    digger.box.empty()
    this.part = 'lowers'; this.t = 0; this.filled = 0; this.rises.fill(0)
    this.sling.root.visible = true
    this.heap()
    // In the bed of the brook, which is dry until the pipe lies.
    this.below = { ...mouthSight((x, z) => works.site.height(x, z), works.mouth, works.along - Math.PI / 2), round: this.round }
    this.shift.again()
    this.away(false)
    this.hang(0)
  }
  /** The stones that will cover it lie ready beside the trench. */
  private heap() {
    const { field } = this.works.site
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * 6.283, r = 1.7 * Math.sqrt(Math.random())
      field.drop(field.worldX(heapAt.u + Math.cos(a) * r, heapAt.v + Math.sin(a) * r), field.worldZ(heapAt.u + Math.cos(a) * r, heapAt.v + Math.sin(a) * r), 8.5 / 160 * 1.25 * (1.6 - r / 1.7), stone, .3, .5)
    }
    for (let i = 0; i < 80; i++) field.settle(5)
  }
  /** The pipe on its slings, so far down. 0 over the road, 1 on the floor of the trench. */
  private hang(dt: number) {
    const { digger, pipe, lies, hook, works } = this, k = clamp(this.t / lowering), down = k * k * (3 - 2 * k), up = 2.9 * (1 - down), p = digger.root.position
    // The hook sits on the back of the bucket: the arm goes where it hangs over the trench.
    const far = Math.hypot(lies.x - p.x, lies.z - p.z), y = lies.y + up + pipeRound + 1.5 - p.y
    this.want.look = Math.atan2(lies.x - p.x, p.z - lies.z)
    for (let i = 0; i < (dt ? 1 : 40); i++) {
      digger.scoop.localToWorld(hook.set(0, 1.02, -.08))
      const out = Math.hypot(hook.x - p.x, hook.z - p.z) - digger.r, over = hook.y - p.y - digger.y
      digger.look = this.want.look
      this.want.r = far - out
      digger.r += (far - out - digger.r) * (dt ? 1 - Math.exp(-dt * 6) : .5); digger.y += (y - over - digger.y) * (dt ? 1 - Math.exp(-dt * 6) : .5); digger.lie = -.5
      digger.place(dt)
    }
    digger.scoop.localToWorld(hook.set(0, 1.02, -.08))
    pipe.position.set(hook.x + (lies.x - hook.x) * down, hook.y - 1.5 - pipeRound, hook.z + (lies.z - hook.z) * down)
    if (pipe.position.y < lies.y) pipe.position.y = lies.y
    // It hangs quietly, a breath to either side.
    pipe.rotation.set(.02 * down, -(works.along + Math.PI / 2) + .05 * Math.sin(works.time * .7) * (1 - down), 0, 'YXZ')
    this.sling.set(hook, pipe)
  }
  /** Lying there for good, as the machines after this one find it. */
  lie() { this.pipe.visible = true; this.pipe.soak.value = this.works.soaked; this.sling.root.visible = false; this.pipe.position.copy(this.lies); this.pipe.rotation.set(.02, -(this.works.along + Math.PI / 2), 0, 'YXZ'); this.pipe.updateMatrixWorld(true); this.works.site.ground.hollow(this.pipe.localToWorld(this.a.set(0, 0, -pipeLong / 2)), this.pipe.localToWorld(this.b.set(0, 0, pipeLong / 2)), pipeRound - .017) }
  /** Its work is done: off it goes along the road to its place beside it, so many metres so far. */
  leave(dt: number, gone: number) {
    const { works } = this, whole = parked.u - stand.u, now = Math.min(whole, gone + 3.2 * dt * clamp(gone / 3 + .15) * clamp((whole - gone) / 3 + .05))
    if (gone >= whole) return gone
    this.stands(now)
    // The arm folds in over its own front.
    this.dig.lead(dt, this.digger.heading, 4.6, 2.6, -.5, 2.4)
    this.digger.roll_(now - gone, now - gone)
    const { digger: { root, heading, size } } = this, s = Math.sin(heading), c = Math.cos(heading)
    for (const side of [-1, 1]) {
      const x = root.position.x + c * side * 1.18 * size - s * 1.5 * size, z = root.position.z + s * side * 1.18 * size + c * 1.5 * size
      if (works.site.field.inside(x, z, .4)) works.site.ground.tracks({ x, z, dx: s, dz: -c, long: now - gone + .06, width: .58 * size }, now)
    }
    return now
  }
  private stands(gone: number) {
    const { digger, works, spot } = this, k = (gone - 43) / 17, over = parked.v - stand.v
    works.on(stand.u + gone, stand.v + over * soft(k), spot)
    digger.root.position.x = spot.x; digger.root.position.z = spot.z
    digger.heading = spot.heading + Math.atan(over * 6 * clamp(k) * (1 - clamp(k)) / 17)
  }
  /** It has been there for a while. */
  park() {
    const { digger, works } = this, p = digger.root.position
    this.stands(parked.u - stand.u)
    p.y = works.site.height(p.x, p.z)
    digger.equip('bucket', true); digger.box.empty()
    digger.look = digger.heading; digger.r = 4.6; digger.y = 2.6; digger.lie = -.5
    this.dig.settle()
    for (let i = 0; i < 30; i++) this.dig.lead(.05, digger.heading, 4.6, 2.6, -.5)
    return parked.u - stand.u
  }
  away(on: boolean) { this.pipe.visible = this.sling.root.visible = !on; this.works.site.ground.hollow(this.lies, this.hook, 0) }

  update(dt: number, { pace, steer, there }: Work) {
    const own = dt * pace, { works, dig } = this
    if (this.part === 'lowers') {
      this.t += own
      this.hang(dt)
      if (this.t >= lowering) {
        this.part = 'lets go'; this.t = 0
        works.hit('thunk', .9)
        this.lie()
        for (let i = 0; i < 8; i++) works.site.dust(this.lies.x + (Math.random() - .5) * 1.4, this.lies.z + (Math.random() - .5) * 1.4, .6, .05, .7)
      }
    } else if (this.part === 'lets go') {
      // The hook is off: up with the arm.
      this.t += own
      if (own) dig.lead(own, this.want.look, this.want.r, 3.4, -.5)
      if (this.t > 1.1) { this.part = 'covers'; this.t = 0; dig.settle() }
    } else if (this.part === 'covers') {
      this.shift.update(own * .85, steer)
      this.rises.forEach((k, i) => { if (i < this.filled && k < 1) this.rises[i] = this.raise(i, Math.min(1, k + dt / 1.7)) })
      if (this.rises[2] >= 1) { this.t += dt; if (this.t > .5) { this.part = 'runs'; this.t = 0 } }
    } else {
      // Not a drop before the lens stands there.
      if (there || this.t) { this.t += dt; works.open(this.t) }
      this.sink(dt)
    }
    this.pipe.soak.value = works.soaked
  }
  /** The stones that stand up over the trench sink into each other, until there is room for the gravel on them. */
  private sink(dt: number) {
    const { field } = this.works.site, { cell, nx, h, loose } = field, by = .07 * dt
    if (!by) return
    for (let j = Math.ceil((roadAcross - halfRoad) / cell); j * cell < roadAcross + halfRoad; j++) for (let i = Math.ceil((trench.u - 3) / cell); i * cell < trench.u + 3; i++) {
      const k = j * nx + i, off = Math.min(by, loose[k], h[k] - (roadTarget(field, i * cell, j * cell) - .8 * layer))
      if (off > 0) { h[k] -= off; loose[k] -= off; field.touch(i, j, false) }
    }
  }
  /** The stone comes up round the pipe and closes over it, as far as this bucket goes. */
  private raise(i: number, k: number) {
    const { field } = this.works.site, v0 = buckets[i], side = .28
    for (let v = v0 - 1.7; v <= v0 + 1.7; v += side) for (let u = trench.u - 1.75; u <= trench.u + 1.75; u += side) {
      if (Math.abs(v - roadAcross) > halfRoad + .3) continue
      const x = field.worldX(u, v), z = field.worldZ(u, v), top = field.old(x, z) + .13 * (1 - Math.min(1, Math.abs(u - trench.u) / 1.8) ** 2), low = top - 1.15, want = low + (top - low) * k, h = field.height(x, z)
      this.works.water.dry(x, z)
      if (h < want) field.drop(x, z, Math.min(.2, want - h) * side * side * 1.1, stone, .3, .24)
    }
    return k
  }
}
