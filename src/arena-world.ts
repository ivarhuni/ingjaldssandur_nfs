// Solid geometry of the crate town for the 2D (x/z) simulation: the tyre
// wall octagon plus box and circle solids. Nothing here ever breaks. A
// contact pushes a body out and bounces it, which is the "bonk" and the
// "dong" of the signalling rule. Pure: no three.js and no presentation.
import { townPlan, wallNormal, type SolidShape, type TownPlan } from './arena-town-plan'

export type WorldSolid = SolidShape & { id: string }
export type Body = { x: number, z: number, vx: number, vz: number }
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

export class ArenaWorld {
  readonly apothem: number
  readonly solids: readonly WorldSolid[]
  private readonly normals = Array.from({ length: 8 }, (_, n) => wallNormal(n))
  constructor(plan: TownPlan = townPlan) {
    this.apothem = plan.apothem
    // The octagon is resolved exactly by its eight half-planes below, so
    // the tyre-wall boxes in the plan serve the meshes only.
    this.solids = plan.solids.filter(s => s.kind !== 'tyreWall').map(s => ({ ...s.shape, id: s.id }))
  }

  /** Push a circle out of every solid and the wall, bouncing its velocity. */
  collide(body: Body, radius: number, restitution = bounce): Contact[] {
    const contacts: Contact[] = []
    for (let n = 0; n < 8; n++) {
      const w = this.normals[n]
      const depth = body.x * w.x + body.z * w.z - (this.apothem - radius)
      if (depth > 0) contacts.push(respond(body, 'wall-' + n, -w.x, -w.z, depth, restitution))
    }
    for (const s of this.solids) {
      const hit = penetration(s, body.x, body.z, radius)
      if (hit) contacts.push(respond(body, s.id, hit.nx, hit.nz, hit.depth, restitution))
    }
    return contacts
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
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), depth = s.r + radius - d
    if (depth <= 0) return null
    return d > 1e-6 ? { nx: dx / d, nz: dz / d, depth } : { nx: 1, nz: 0, depth }
  }
  const p = toLocal(s.yaw, x - s.x, z - s.z)
  const cx = Math.max(-s.hx, Math.min(p.x, s.hx)), cz = Math.max(-s.hz, Math.min(p.z, s.hz))
  const ox = p.x - cx, oz = p.z - cz, d = Math.hypot(ox, oz)
  if (d > 1e-6) {
    if (d >= radius) return null
    const n = toWorld(s.yaw, ox / d, oz / d)
    return { nx: n.x, nz: n.z, depth: radius - d }
  }
  // The centre is inside the box: leave through the nearest face.
  const ex = s.hx - Math.abs(p.x), ez = s.hz - Math.abs(p.z)
  const n = ex < ez ? toWorld(s.yaw, Math.sign(p.x) || 1, 0) : toWorld(s.yaw, 0, Math.sign(p.z) || 1)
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
