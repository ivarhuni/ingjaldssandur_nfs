import * as T from 'three'
import type { Graphics } from '../graphics'
import type { Motion } from './motion'

// The rows about the picture show the thing that they change: the lens goes there, in the race as it stands.
// Places are metres from the middle of the car on the ground: to its right, up, and ahead.

export type Detail = keyof Graphics
export type Subject = {root:T.Object3D, long:number, wide:number}
export type Aim = {eye:T.Vector3, target:T.Vector3, fov:number}
type Spot = readonly [right:number, up:number, ahead:number]

/** long and wide: from the middle of the car to its bumper and its side. */
const spots:Readonly<Record<Detail, (long:number, wide:number) => {eye:Spot, at:Spot, fov:number}>> = {
  // The edges of the car and of what stands beside the road.
  msaa:(long, wide) => ({eye:[wide + 2.9, 1.3, long + 2.8], at:[0, .75, 0], fov:36}),
  // The number plate and the nearest rim.
  model:(long, wide) => ({eye:[wide + .9, .8, long + 2.1], at:[.35, .55, long - .35], fov:35}),
  // Gravel, water and lacquer by the back wheel.
  shader:(long, wide) => ({eye:[wide + 2, .5, -long - 1.6], at:[wide - .1, .2, .9 - long], fov:40}),
  // What the back wheels throw up.
  particles:(long, wide) => ({eye:[wide + 1.7, .75, -long - 3.8], at:[0, .4, -long], fov:38}),
  // The road, all the way out.
  filter:(long, wide) => ({eye:[wide + .9, 1.05, long + .6], at:[0, 0, long + 70], fov:34}),
}

export function aimAt(detail:Detail, {root, long, wide}:Subject):Aim {
  const {eye, at, fov} = spots[detail](long, wide), place = ([right, up, ahead]:Spot) => new T.Vector3(right, up, -ahead).applyQuaternion(root.quaternion).add(root.position)
  return {eye:place(eye), target:place(at), fov}
}
/** What this lens looks at, as far out as the car is. */
export function aimOf(view:T.PerspectiveCamera, {root}:Subject):Aim {
  return {eye:view.position.clone(), fov:view.fov, target:view.getWorldDirection(new T.Vector3()).multiplyScalar(Math.max(4, view.position.distanceTo(root.position))).add(view.position)}
}

const flight = 640
/** Round the car and never through it: the way out, the height and the direction seen from the middle of the car each go their own way. */
export function round(from:T.Vector3, to:T.Vector3, about:T.Vector3, k:number) {
  const a = from.clone().sub(about), b = to.clone().sub(about), start = Math.atan2(a.x, a.z), far = Math.hypot(a.x, a.z)
  let by = Math.atan2(b.x, b.z) - start
  if (by > Math.PI) by -= 2 * Math.PI
  else if (by < -Math.PI) by += 2 * Math.PI
  const angle = start + by * k, out = far + (Math.hypot(b.x, b.z) - far) * k
  return new T.Vector3(Math.sin(angle) * out, a.y + (b.y - a.y) * k, Math.cos(angle) * out).add(about)
}
/** From one thing to the next in one movement, from wherever it is at that moment. */
export class SeaLens {
  private from?:Aim
  private to?:Aim
  private home?:Aim
  private start = 0
  private about = new T.Vector3()
  detail?:Detail
  constructor(private readonly motion:Motion) {}

  /** It is away from the place where the race left it. */
  get out() { return !!this.to }
  forget() { this.from = this.to = this.home = this.detail = undefined }

  /** home: how the race itself is seen now. Without one, or from inside the car, there is no way to fly: it is there at once. */
  go(detail:Detail|undefined, subject:Subject, home:() => Aim|undefined, now:number) {
    if (detail === this.detail) return
    const flown = !!this.to, here = this.to ? this.at(now).aim : this.home = home()
    this.detail = detail
    this.about = subject.root.position
    this.to = detail ? aimAt(detail, subject) : this.home
    const inside = !here || !flown && here.eye.distanceTo(subject.root.position) < subject.long + .4
    this.from = inside || this.motion.still ? this.to : here
    this.start = this.from === this.to ? -Infinity : now
    if (!this.to) this.forget()
  }
  at(now:number):{aim:Aim, there:boolean} {
    const {from, to} = this, t = Math.min(1, (now - this.start) / flight), k = 1 - (1 + 8.4 * t) * Math.exp(-8.4 * t)
    if (t >= 1) return {aim:to!, there:true}
    return {aim:{eye:round(from!.eye, to!.eye, this.about, k), target:from!.target.clone().lerp(to!.target, k), fov:from!.fov + (to!.fov - from!.fov) * k}, there:false}
  }
}
