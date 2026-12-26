import * as T from 'three'

// A lens that stands still and goes to the next place in one slow move, and round
// what stands in its way.

export interface Sight {
  readonly eye: T.Vector3, readonly aim: T.Vector3, readonly fov: number
  /** Seconds the lens takes to come here, and a place its way bends towards when something stands on the straight line. */
  readonly travel?: number, readonly round?: T.Vector3
}
const soft = (u: number) => u * u * u * (u * (6 * u - 15) + 10), turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** So high over the ground it passes at least on its way, metres. */
const passes = 1.5

export class CalmLens {
  readonly eye = new T.Vector3(); readonly aim = new T.Vector3()
  fov = 45
  private readonly from = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 45 }
  /** Which way it looked, how far down, how far away, how high it was over the ground; and how far it turns. */
  private readonly was = { way: 0, down: 0, far: 1, high: 0 }
  private turned = 0; private bend = 0; private ahead = 1.25
  private readonly look = new T.Vector3()
  private t = 1; private seconds = 1
  constructor(private to: Sight, private readonly ground: (x: number, z: number) => number) { this.at(to) }
  get sight() { return this.to }
  /** 0 to 1: how far the move has come. */
  get there() { return this.t }
  /** At once. */
  at(to: Sight) { this.to = to; this.t = 1; this.eye.copy(to.eye); this.aim.copy(to.aim); this.fov = to.fov }
  go(to: Sight, seconds = Math.max(to.travel ?? 2.2, Math.min(4, this.eye.distanceTo(to.eye) / 16))) {
    if (to === this.to) return
    const { from, was, look } = this
    from.eye.copy(this.eye); from.aim.copy(this.aim); from.fov = this.fov
    look.subVectors(from.aim, from.eye)
    was.far = look.length() || 1; was.way = Math.atan2(look.x, look.z); was.down = Math.asin(T.MathUtils.clamp(look.y / was.far, -1, 1)); was.high = from.eye.y - this.ground(from.eye.x, from.eye.z)
    // The longer the way, the sooner it looks where it goes.
    this.ahead = 1.25 + .5 * T.MathUtils.smoothstep(from.eye.distanceTo(to.eye), 20, 60)
    this.to = to; this.t = 0; this.seconds = seconds; this.turned = this.bend = 0
  }
  update(dt: number) {
    const { eye, aim, from, to, was, look } = this
    this.t = Math.min(1, this.t + dt / this.seconds)
    if (this.t >= 1) { eye.copy(to.eye); aim.copy(to.aim); this.fov = to.fov; return }
    const k = soft(this.t), { round } = to
    eye.lerpVectors(from.eye, to.eye, k)
    if (round) eye.addScaledVector(from.eye, -k * (1 - k)).addScaledVector(to.eye, -k * (1 - k)).addScaledVector(round, 2 * k * (1 - k))
    // Low where it comes from and low where it goes, but never through a heap between them.
    const high = Math.min(passes, was.high + (to.eye.y - this.ground(to.eye.x, to.eye.z) - was.high) * k)
    eye.y = Math.max(eye.y, this.ground(eye.x, eye.z) + high)
    // It turns like a head, also when it has to look the other way; and never changes its mind on which side.
    // On a long way it looks ahead to where it goes; near by it turns to what it will see from there.
    look.subVectors(to.aim, to.eye)
    const near = 1 - T.MathUtils.smoothstep(Math.hypot(to.aim.x - eye.x, to.aim.z - eye.z), 5, 14), long2 = look.length() || 1, way2 = Math.atan2(look.x, look.z), down2 = Math.asin(T.MathUtils.clamp(look.y / long2, -1, 1))
    look.subVectors(to.aim, eye)
    const long1 = look.length() || 1, way1 = Math.atan2(look.x, look.z), down1 = Math.asin(T.MathUtils.clamp(look.y / long1, -1, 1)), q = soft(Math.min(1, this.t * this.ahead))
    this.bend += turnBy(way2 - way1 - this.bend)
    const far = long1 + (long2 - long1) * near, down = down1 + (down2 - down1) * near
    this.turned += turnBy(way1 + this.bend * near - was.way - this.turned)
    const way = was.way + this.turned * q, dip = was.down + (down - was.down) * q, long = was.far + (far - was.far) * q
    aim.set(eye.x + Math.sin(way) * Math.cos(dip) * long, eye.y + Math.sin(dip) * long, eye.z + Math.cos(way) * Math.cos(dip) * long)
    this.fov = from.fov + (to.fov - from.fov) * k
  }
}
