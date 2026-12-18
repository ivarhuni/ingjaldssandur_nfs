// Solid geometry of the crate town for the 2D (x/z) simulation: the tyre
// wall octagon plus box and circle solids. Nothing here ever breaks. A
// contact pushes a body out and bounces it, which is the "bonk" and the
// "dong" of the signalling rule. Pure: no three.js and no presentation.
import { townPlan, wallNormal, type LoopPlan, type PadPlan, type SolidShape, type SurfaceKind, type SurfacePlan, type TownPlan } from './arena-town-plan'

const tau = Math.PI * 2
const normals = Array.from({ length: 8 }, (_, n) => wallNormal(n))

export type WorldSolid = SolidShape & { id: string }
/** A body in the world; y is its height above the deck (0 when absent). */
export type Body = { x: number, z: number, vx: number, vz: number, y?: number }
export type Contact = {
  /** Plan id of the solid, or wall-<n> for a flat of the octagon. */
  solid: string
  /** Unit normal pointing from the solid towards the body. */
  nx: number, nz: number
  /** Approach speed along the normal before the bounce, in m/s. */
  speed: number
}
export type RayHit = { solid: string, distance: number }

/** Restitution of a car against the tyre wall and painted solids. */
export const bounce = .8
/** A grounded car climbs any edge up to this high; a taller one is a wall. */
export const climb = .45
/**
 * Most an airborne car is moved out of a surface's side in one tick beyond
 * its own approach: a car tipping off an edge, or landing beside one,
 * slides clear over a few ticks instead of being thrown out by the whole
 * overlap.
 */
export const airSlide = .06
/**
 * The same for a grounded car. Its overlap with a side is new only where
 * the side starts to count, as where a ramp running over the mound rises
 * past what a car on the slope beside it can climb.
 */
export const groundSlide = .2

/** Height and slope of the ground under a point: the highest surface there, or the deck. ArenaWorld.ground reuses one object. */
export type Ground = { height: number, gx: number, gz: number, surface: string | undefined, kind: SurfaceKind | undefined, launch: number }

export class ArenaWorld {
  readonly apothem: number
  readonly solids: readonly WorldSolid[]
  readonly surfaces: readonly SurfacePlan[]
  readonly pads: readonly PadPlan[]
  readonly loop: LoopPlan
  private readonly normals = Array.from({ length: 8 }, (_, n) => wallNormal(n))
  private readonly under: Ground = { height: 0, gx: 0, gz: 0, surface: undefined, kind: undefined, launch: Infinity }
  private readonly sides: Contact[] = []
  constructor(plan: TownPlan = townPlan) {
    this.apothem = plan.apothem
    // The octagon is resolved exactly by its eight half-planes below, so
    // the tyre-wall boxes in the plan serve the meshes only.
    this.solids = plan.solids.filter(s => s.kind !== 'tyreWall').map(s => ({ ...s.shape, id: s.id }))
    this.surfaces = plan.surfaces
    this.pads = plan.pads
    this.loop = plan.loop
  }

  /**
   * Push a circle out of every solid and the wall, bouncing its velocity.
   * The tyre wall holds at any height; a body above a solid passes over it.
   */
  collide(body: Body, radius: number, restitution = bounce): Contact[] {
    const contacts: Contact[] = []
    for (let n = 0; n < 8; n++) {
      const w = this.normals[n]
      const depth = body.x * w.x + body.z * w.z - (this.apothem - radius)
      if (depth > 0) contacts.push(respond(body, 'wall-' + n, -w.x, -w.z, depth, restitution))
    }
    const y = body.y ?? 0
    for (const s of this.solids) {
      if (s.height <= y) continue
      const hit = penetration(s, body.x, body.z, radius)
      if (hit) contacts.push(respond(body, s.id, hit.nx, hit.nz, hit.depth, restitution))
    }
    return contacts
  }

  /**
   * The ground under a point: the highest surface covering it, else the
   * deck. The same object comes back from every call, so read it before
   * the next one.
   */
  ground(x: number, z: number): Ground {
    const best = this.under
    best.height = best.gx = best.gz = 0
    best.surface = best.kind = undefined
    best.launch = Infinity
    let top: SurfacePlan | undefined
    for (let i = 0; i < this.surfaces.length; i++) {
      const s = this.surfaces[i]
      if (!covers(s, x, z)) continue
      const height = surfaceHeight(s, x, z)
      if (height <= best.height) continue
      best.height = height
      top = s
    }
    if (top) {
      surfaceSlope(top, x, z, best)
      best.surface = top.id
      best.kind = top.kind
      best.launch = top.launch ?? Infinity
    }
    return best
  }

  /**
   * Push a body out of the side of any surface that stands higher than it
   * can climb where it touches: a ramp's flanks, the loft's face. A
   * grounded body climbs up to climb. One in the air meets a side above it
   * only where the side stands more than climb over whatever lies beneath
   * it, so it never meets the rim of the turntable or the end of a ramp
   * over the mound. A body is moved out by
   * its own approach this tick plus airSlide or groundSlide at most, and
   * one leaving the side or dropping beside it is never bounced. The same
   * array comes back from every call.
   */
  edges(body: Body, radius: number, air: boolean, restitution = bounce): Contact[] {
    const contacts = this.sides
    contacts.length = 0
    const y = Math.max(0, body.y ?? 0) + (air ? .02 : climb)
    for (let i = 0; i < this.surfaces.length; i++) {
      const s = this.surfaces[i]
      // A body over the footprint is on the surface or landing on it; only
      // one beside it can meet a side.
      if (covers(s, body.x, body.z)) continue
      if (!side(s, body.x, body.z, radius, y)) continue
      // A ramp's wall starts where it stands exactly y high, so its first
      // point counts.
      const top = surfaceHeight(s, hit[nearX], hit[nearZ]) + 1e-6
      if (top <= y || air && top - this.beneath(s, hit[nearX], hit[nearZ]) <= climb) continue
      // Out by this tick's approach and a little more, so an overlap the
      // body already had parts over a few ticks.
      const nx = hit[hitNx], nz = hit[hitNz], along = body.vx * nx + body.vz * nz
      contacts.push(respond(body, s.id, nx, nz, Math.min(hit[hitDepth], Math.max(0, -along) * tick + (air ? airSlide : groundSlide)), restitution))
    }
    return contacts
  }

  /** Height of the highest other surface under a point, else the deck. */
  private beneath(skip: SurfacePlan, x: number, z: number) {
    let height = 0
    for (let i = 0; i < this.surfaces.length; i++) {
      const s = this.surfaces[i]
      if (s !== skip && covers(s, x, z)) height = Math.max(height, surfaceHeight(s, x, z))
    }
    return height
  }

  /** The trackside loop view for a car, blended into eye and target in place (aimLoop). */
  aimLoop(car: Rider, time: number, eye: Point, target: Point) {
    return aimLoop(this.loop, car, time, eye, target)
  }

  /** The boost pad under a point, if any. */
  pad(x: number, z: number) {
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i], c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z
      if (Math.abs(dx * c - dz * n) <= p.hx && Math.abs(dx * n + dz * c) <= p.hz) return p
    }
    return undefined
  }

  /** True when a circle fits at x/z on the open deck: clear of solids, the wall and every raised surface bots steer round. */
  open(x: number, z: number, radius: number) {
    return this.free(x, z, radius) && this.surfaces.every(s => s.open || !penetration(s.shape, x, z, radius))
  }

  /** True when a circle of this radius fits at x/z without touching a solid. */
  free(x: number, z: number, radius: number) {
    for (const w of this.normals) if (x * w.x + z * w.z > this.apothem - radius) return false
    return this.solids.every(s => !penetration(s, x, z, radius))
  }

  /** First solid or wall along a ray from x/z in unit direction dx/dz. */
  ray(x: number, z: number, dx: number, dz: number, range: number): RayHit | null {
    let best: RayHit | null = null
    const take = (solid: string, distance: number) => {
      if (distance >= 0 && distance <= range && (!best || distance < best.distance)) best = { solid, distance }
    }
    this.normals.forEach((w, n) => {
      const along = dx * w.x + dz * w.z
      if (along > 1e-9) take('wall-' + n, (this.apothem - (x * w.x + z * w.z)) / along)
    })
    for (const s of this.solids) {
      const d = s.kind === 'circle' ? rayCircle(s.x - x, s.z - z, dx, dz, s.r) : rayBox(s, x, z, dx, dz)
      if (d !== null) take(s.id, d)
    }
    return best
  }
}

/** Seconds per simulation tick, for the airborne side push. */
const tick = 1 / 120
// Scratch for the per-tick helpers below, so the hot path allocates
// nothing: a typed array holds doubles without boxing them.
const hit = new Float64Array(5)
const hitNx = 0, hitNz = 1, hitDepth = 2, nearX = 3, nearZ = 4
function covers(s: SurfacePlan, x: number, z: number) {
  const shape = s.shape, dx = x - shape.x, dz = z - shape.z
  if (shape.kind === 'circle') return dx * dx + dz * dz <= shape.r * shape.r
  const c = Math.cos(shape.yaw), n = Math.sin(shape.yaw)
  return Math.abs(dx * c - dz * n) <= shape.hx && Math.abs(dx * n + dz * c) <= shape.hz
}
/**
 * Does a circle meet the part of a surface's side taller than y? Writes
 * the outward normal, the depth and the side's nearest point into the
 * scratch. A ramp's flank is a wall only along the
 * stretch where the ramp stands above y, so a car beside it meets the wall
 * where it starts, not its whole length at once.
 */
function side(s: SurfacePlan, x: number, z: number, radius: number, y: number) {
  const shape = s.shape
  if (shape.kind === 'circle') {
    const dx = x - shape.x, dz = z - shape.z, d = Math.sqrt(dx * dx + dz * dz)
    if (d >= shape.r + radius) return false
    hit[hitNx] = d > 1e-6 ? dx / d : 1
    hit[hitNz] = d > 1e-6 ? dz / d : 0
    hit[hitDepth] = shape.r + radius - d
    closest(s, x, z)
    return true
  }
  // The stretch of local z where the surface stands above y.
  let from = -shape.hz, to = shape.hz
  const r0 = s.rise[0], r1 = s.rise[1]
  if (r0 === r1) { if (r0 <= y) return false }
  else {
    const cut = (y - r0) / (r1 - r0) * 2 * shape.hz - shape.hz
    if (r1 > r0) from = Math.max(from, cut)
    else to = Math.min(to, cut)
  }
  if (from >= to) return false
  const c = Math.cos(shape.yaw), n = Math.sin(shape.yaw), dx = x - shape.x, dz = z - shape.z
  const mid = (from + to) / 2, half = (to - from) / 2
  const px = dx * c - dz * n, pz = dx * n + dz * c - mid
  const cx = Math.max(-shape.hx, Math.min(px, shape.hx)), cz = Math.max(-half, Math.min(pz, half))
  const ox = px - cx, oz = pz - cz, d = Math.sqrt(ox * ox + oz * oz)
  let lnx: number, lnz: number
  if (d > 1e-6) {
    if (d >= radius) return false
    lnx = ox / d; lnz = oz / d; hit[hitDepth] = radius - d
  } else {
    // The centre is inside: leave through the nearest face.
    const ex = shape.hx - Math.abs(px), ez = half - Math.abs(pz)
    if (ex < ez) { lnx = Math.sign(px) || 1; lnz = 0; hit[hitDepth] = ex + radius } else { lnx = 0; lnz = Math.sign(pz) || 1; hit[hitDepth] = ez + radius }
  }
  hit[hitNx] = lnx * c + lnz * n
  hit[hitNz] = -lnx * n + lnz * c
  hit[nearX] = shape.x + cx * c + (cz + mid) * n
  hit[nearZ] = shape.z - cx * n + (cz + mid) * c
  return true
}
/** The footprint point nearest to x/z, into the scratch: the point itself when inside. */
function closest(s: SurfacePlan, x: number, z: number) {
  const shape = s.shape
  if (shape.kind === 'circle') {
    const dx = x - shape.x, dz = z - shape.z, d = Math.sqrt(dx * dx + dz * dz)
    if (d <= shape.r || d < 1e-9) { hit[nearX] = x; hit[nearZ] = z } else { hit[nearX] = shape.x + dx / d * shape.r; hit[nearZ] = shape.z + dz / d * shape.r }
    return
  }
  const c = Math.cos(shape.yaw), n = Math.sin(shape.yaw), dx = x - shape.x, dz = z - shape.z
  const lx = Math.max(-shape.hx, Math.min(dx * c - dz * n, shape.hx)), lz = Math.max(-shape.hz, Math.min(dx * n + dz * c, shape.hz))
  hit[nearX] = shape.x + lx * c + lz * n
  hit[nearZ] = shape.z - lx * n + lz * c
}
/** Height of a surface at a point of its footprint. */
export function surfaceHeight(s: SurfacePlan, x: number, z: number) {
  const shape = s.shape
  if (s.pipe && shape.kind === 'circle') {
    // Rises with the square of nearness to the closest tyre flat, and
    // fades smoothly to the deck at the rim round the corner.
    let wall = Infinity
    for (let n = 0; n < 8; n++) wall = Math.min(wall, s.pipe.wall - (x * normals[n].x + z * normals[n].z))
    const k = Math.max(0, Math.min(1, 1 - wall / s.pipe.width))
    const dx = x - shape.x, dz = z - shape.z
    const t = Math.max(0, Math.min(1, (shape.r - Math.sqrt(dx * dx + dz * dz)) / s.pipe.fade))
    return s.rise[1] * k * k * t * t * (3 - 2 * t)
  }
  if (shape.kind === 'circle') {
    // A mound: level within its top radius, then an even slope to the deck at its rim.
    const dx = x - shape.x, dz = z - shape.z, d = Math.sqrt(dx * dx + dz * dz), top = s.top ?? shape.r
    return d <= top || top >= shape.r ? s.rise[1] : s.rise[1] * Math.max(0, shape.r - d) / (shape.r - top)
  }
  const lz = (x - shape.x) * Math.sin(shape.yaw) + (z - shape.z) * Math.cos(shape.yaw)
  const k = Math.max(0, Math.min(1, (lz + shape.hz) / (2 * shape.hz)))
  return s.rise[0] + (s.rise[1] - s.rise[0]) * k
}
/** World gradient of a surface at a point, written into out: metres of rise per metre along x and z. */
function surfaceSlope(s: SurfacePlan, x: number, z: number, out: { gx: number, gz: number }) {
  const shape = s.shape
  if (s.pipe) {
    const e = .02
    out.gx = (surfaceHeight(s, x + e, z) - surfaceHeight(s, x - e, z)) / (2 * e)
    out.gz = (surfaceHeight(s, x, z + e) - surfaceHeight(s, x, z - e)) / (2 * e)
    return
  }
  if (shape.kind === 'circle') {
    const dx = x - shape.x, dz = z - shape.z, d = Math.sqrt(dx * dx + dz * dz), top = s.top ?? shape.r
    if (d <= top || d < 1e-9 || top >= shape.r) { out.gx = out.gz = 0; return }
    const k = -s.rise[1] / (shape.r - top)
    out.gx = dx / d * k
    out.gz = dz / d * k
    return
  }
  // Local +z maps to (sin yaw, cos yaw).
  const k = (s.rise[1] - s.rise[0]) / (2 * shape.hz)
  out.gx = Math.sin(shape.yaw) * k
  out.gz = Math.cos(shape.yaw) * k
}

/**
 * The loop ride at angle a, 0 at the mouth and tau at the exit: where the
 * car is, how high, the track's pitch (0 to tau, nose up first) and the
 * metres of track per radian there.
 */
export function loopPoint(loop: LoopPlan, a: number) {
  const c = loop.length / tau
  const along = loop.r * Math.sin(a) + c * a, side = loop.shift * (1 - Math.cos(a / 2)) / 2
  const forward = loop.r * Math.cos(a) + c, up = loop.r * Math.sin(a)
  const w = toWorld(loop.yaw, side, along)
  let pitch = Math.atan2(up, forward)
  if (pitch < 0) pitch += tau
  return { x: loop.x + w.x, z: loop.z + w.z, y: loop.r * (1 - Math.cos(a)), pitch,
    rate: Math.hypot(forward, up, loop.shift * Math.sin(a / 2) / 4) }
}

/**
 * The trackside loop camera. The eye stands out on the town side of the
 * loop's mid-length, a little above its crown, looking at a point on its
 * centre line; it blends in over the first part of the climb. After the
 * exit it holds, turning to follow the car, then hands back over several
 * metres as the chase eye behind the car comes out past the descending
 * track, turning no faster than it blended in.
 */
export const loopView = {
  /** Metres out from the loop's axis, and above its crown radius. */
  out: 16, rise: 1.2,
  /** Height of the point looked at, in loop radii. */
  aim: .9,
  /** Ride angle over which the view blends in, radians. */
  blend: 1.1,
  /**
   * How far along the loop from its mouth the chase eye must be before the
   * view hands back, and over how many metres it does: spread so the hand
   * back turns no faster than the blend in.
   */
  clear: 5, hand: 12,
  /** Seconds after the exit the view lasts at most, and the last part of it spent handing back. */
  hold: 1.6, fade: .4,
  /** Seconds the look point takes to move from the loop onto the car after the exit. */
  follow: .35,
}
type Point = { x: number, y: number, z: number }
type Rider = { x: number, y: number, z: number, looping: boolean, loopAngle: number, loopSide: number, loopOut: number }

/**
 * Blend the caller's chase eye and target towards the trackside loop view,
 * in place, and return the weight used: 0 away from the loop. The chase
 * eye is read before it is moved, to tell when it is past the track.
 */
export function aimLoop(loop: LoopPlan, car: Rider, time: number, eye: Point, target: Point) {
  const ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw), sx = Math.cos(loop.yaw), sz = -Math.sin(loop.yaw)
  const v = loopView
  let weight = 0, follow = 0
  if (car.looping) weight = smooth(car.loopAngle / v.blend)
  else {
    const since = time - car.loopOut
    if (!(since >= 0 && since < v.hold)) return 0
    const along = (eye.x - loop.x) * ux + (eye.z - loop.z) * uz
    weight = Math.min(1 - smooth((along - v.clear) / v.hand), 1 - smooth((since - v.hold + v.fade) / v.fade))
    follow = smooth(since / v.follow)
  }
  if (weight <= 0) return 0
  // The town side of the loop's axis: the side facing the middle.
  const side = loop.x * sx + loop.z * sz > 0 ? -1 : 1, mid = loop.length / 2, lane = car.loopSide + loop.shift / 2
  const ex = loop.x + ux * mid + sx * side * v.out, ez = loop.z + uz * mid + sz * side * v.out, ey = loop.r + v.rise
  const tx = loop.x + ux * mid + sx * lane, tz = loop.z + uz * mid + sz * lane, ty = v.aim * loop.r
  const fx = tx + (car.x - tx) * follow, fy = ty + (car.y + .6 - ty) * follow, fz = tz + (car.z - tz) * follow
  eye.x += (ex - eye.x) * weight
  eye.y += (ey - eye.y) * weight
  eye.z += (ez - eye.z) * weight
  target.x += (fx - target.x) * weight
  target.y += (fy - target.y) * weight
  target.z += (fz - target.z) * weight
  return weight
}
function smooth(t: number) {
  const k = Math.max(0, Math.min(1, t))
  return k * k * (3 - 2 * k)
}

function respond(body: Body, solid: string, nx: number, nz: number, depth: number, restitution: number): Contact {
  body.x += nx * depth
  body.z += nz * depth
  const along = body.vx * nx + body.vz * nz
  if (along < 0) {
    body.vx -= (1 + restitution) * along * nx
    body.vz -= (1 + restitution) * along * nz
  }
  return { solid, nx, nz, speed: Math.max(0, -along) }
}

// three's rotation.y = yaw maps local +x to (cos, -sin) and local +z to (sin, cos).
function toLocal(yaw: number, dx: number, dz: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}
function toWorld(yaw: number, lx: number, lz: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return { x: lx * c + lz * s, z: -lx * s + lz * c }
}

/** Depth and outward normal of a circle overlapping a solid, if it does. */
export function penetration(s: SolidShape, x: number, z: number, radius: number) {
  if (s.kind === 'circle') {
    const dx = x - s.x, dz = z - s.z, d = Math.sqrt(dx * dx + dz * dz), depth = s.r + radius - d
    if (depth <= 0) return null
    return d > 1e-6 ? { nx: dx / d, nz: dz / d, depth } : { nx: 1, nz: 0, depth }
  }
  const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), dx = x - s.x, dz = z - s.z
  const px = dx * c - dz * sn, pz = dx * sn + dz * c
  const cx = Math.max(-s.hx, Math.min(px, s.hx)), cz = Math.max(-s.hz, Math.min(pz, s.hz))
  const ox = px - cx, oz = pz - cz, d = Math.sqrt(ox * ox + oz * oz)
  if (d > 1e-6) {
    if (d >= radius) return null
    const n = toWorld(s.yaw, ox / d, oz / d)
    return { nx: n.x, nz: n.z, depth: radius - d }
  }
  // The centre is inside the box: leave through the nearest face.
  const ex = s.hx - Math.abs(px), ez = s.hz - Math.abs(pz)
  const n = ex < ez ? toWorld(s.yaw, Math.sign(px) || 1, 0) : toWorld(s.yaw, 0, Math.sign(pz) || 1)
  return { nx: n.x, nz: n.z, depth: Math.min(ex, ez) + radius }
}

function rayCircle(cx: number, cz: number, dx: number, dz: number, r: number) {
  const along = cx * dx + cz * dz, miss = cx * cx + cz * cz - along * along
  if (miss > r * r) return null
  const half = Math.sqrt(r * r - miss)
  return along - half >= 0 ? along - half : along + half >= 0 ? 0 : null
}

function rayBox(s: Extract<SolidShape, { kind: 'box' }>, x: number, z: number, dx: number, dz: number) {
  const o = toLocal(s.yaw, x - s.x, z - s.z), d = toLocal(s.yaw, dx, dz)
  let near = -Infinity, far = Infinity
  for (const [p, v, h] of [[o.x, d.x, s.hx], [o.z, d.z, s.hz]]) {
    if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h) return null; continue }
    const a = (-h - p) / v, b = (h - p) / v
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
  }
  if (near > far || far < 0) return null
  return Math.max(0, near)
}
