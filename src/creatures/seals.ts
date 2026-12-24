import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from '../fast-normals'
import { vergeEdge } from '../open-verges'
import type { SkyLight } from '../sky'
import type { Track } from '../types'
import { lots, type Car } from './flock'
import { featureless, type Terrain } from './pasture'
import { Splashes } from './splash'
import { stoneShape, stoneSkin, worn } from './wall'

// Where the river is on its last stretch to the sea, seals lie on a few flat rocks in
// the middle of it like bananas in a bowl. They look up when a car comes, slide in
// one after another, and a moment later round heads stand in the water and stare.

const turn = 2 * Math.PI, spine = .2
/** Grey seals: a bull is as long as a small car. Their rocks go with them. */
const large = 1.36
const angle = (a: number) => a - turn * Math.round(a / turn)
const near = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt))
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

/** Rocks in the river: the middle of it, its way, and the way to the road. */
export interface Skerry { x: number; y: number; z: number; ax: number; az: number; nx: number; nz: number }

export interface Sight { worth: number; from: number; to: number }
/** How well a place is seen from the lens behind a car on its way round: in the frame, over the lie of the land, from up to so many metres. */
export function sightOf(track: Track, terrain: Terrain, x: number, y: number, z: number, nearest: number, farthest: number, step = 10, rails = true): Sight {
  const { length } = track, all = Math.ceil(length / step)
  let best: Sight = { worth: 0, from: 0, to: 0 }, run = 0, from = 0, gap = 0
  // Once round and a little more, for a stretch that goes on over the line.
  for (let k = 0; k < all + 30; k++) {
    const s = k * step, { position: p, forward: f, right: r } = track.at(s % length), dx = x - p.x, dz = z - p.z, long = Math.hypot(dx, dz), flat = Math.hypot(f.x, f.z) || 1
    let fine = long > nearest && long < farthest && (dx * f.x + dz * f.z) / (long * flat) > .83
    if (fine) {
      const eye = p.y + 2.6, side = Math.abs(dx * r.x + dz * r.z), rail = track.width / 2 + 1
      // Over the guard rail, or the tall grass where there is none.
      fine = !rails || side < rail || eye + (y - eye) * rail / side > p.y + .8
      for (let l = track.width / 2 + 1.5; l < long - 3 && fine; l += Math.max(4, long / 26)) fine = terrain.height(p.x + dx * l / long, p.z + dz * l / long) < eye + (y - eye) * l / long
    }
    if (fine) { if (!run) from = s; run += step * nearest / long; gap = 0; if (run > best.worth) best = { worth: run, from: from % length, to: s % length } }
    else if (++gap > 2) run = 0
  }
  return best
}

/** A place in the river near its mouth that a driver sees from close by and no car can reach. */
export function skerryFor(track: Track, terrain: Terrain, free: (x: number, z: number) => boolean): Skerry | undefined {
  const [river] = terrain.streams, half = track.width / 2, steps = Math.floor(track.length / 12)
  const plain = featureless(track)
  let best: Skerry | undefined, worth = .5
  for (let i = 8; i < river.points.length - 8; i += 2) {
    const p = river.points[i], d = terrain.distance(p.x, p.z), sea = Math.abs(p.z - terrain.shoreline(p.x))
    if (d < half + 11 || d > 78 || sea > 1650 || !free(p.x, p.z)) continue
    let close = Infinity, station = 0
    for (let k = 0; k < steps; k++) { const { position: q } = track.at(k * 12), r = Math.hypot(q.x - p.x, q.z - p.z); if (r < close) { close = r; station = k * 12 } }
    const { position: q, right } = track.at(station), side = (p.x - q.x) * right.x + (p.z - q.z) * right.z > 0 ? 1 : -1
    if (d < vergeEdge(track, station, side) + 5) continue
    const a = river.points[i - 1], b = river.points[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ax = (b.x - a.x) / l, az = (b.z - a.z) / l
    // Water on both sides of it, and the river not over its banks.
    if ([-3.8, 3.8].some(o => terrain.height(p.x + az * o, p.z - ax * o) > p.y - .3)) continue
    const sight = sightOf(track, terrain, p.x, p.y + .5, p.z, 24, 190)
    // Where a rail hides them all the way they are for whoever leaves the road.
    const value = (sight.worth * (plain(sight.to) ? 1 : .6) + .12 * sightOf(track, terrain, p.x, p.y + .5, p.z, 24, 190, 10, false).worth) * (1 - sea / 5000)
    if (value <= worth) continue
    // Their faces are turned to where the driver comes from.
    const from = track.at(sight.to).position, out = (from.x - p.x) * az - (from.z - p.z) * ax > 0 ? 1 : -1
    worth = value
    best = { x: p.x, y: p.y + .04, z: p.z, ax, az, nx: az * out, nz: -ax * out }
  }
  return best
}

// Tail to nose: how far along, how thick, how high the middle of it.
const rings: readonly [number, number, number][] = [[-.84, .03, .10], [-.76, .055, .10], [-.62, .095, .115], [-.44, .155, .155], [-.22, .215, .20], [0, .25, .225], [.2, .252, .225], [.38, .215, .215], [.52, .165, .205], [.62, .142, .21], [.70, .145, .225], [.78, .140, .235], [.85, .112, .232], [.905, .078, .218], [.94, .045, .212], [.955, .012, .21]]
export function sealShape() {
  const round = 16, at: number[] = [], tone: number[] = [], index: number[] = []
  rings.forEach(([z, r, y], k) => {
    for (let i = 0; i < round; i++) {
      const a = turn * i / round, s = Math.sin(a), low = s < 0 ? .84 : .94
      at.push(r * 1.1 * Math.cos(a), Math.max(.004, y + r * low * s), z)
      // Dark along the back, pale below, spots all over, a pale muzzle.
      const spot = Math.sin(z * 31 + i * 2.1) * Math.sin(z * 17 - i * 3.7) > .42 ? .55 : 1, up = .5 + .5 * s, pale = z > .87 ? 1.45 : 1
      const t = (1.35 - .72 * up) * (up > .2 && up < .97 ? spot : 1) * pale
      tone.push(t, t, t)
    }
    if (k) for (let i = 0; i < round; i++) { const a = (k - 1) * round + i, b = (k - 1) * round + (i + 1) % round; index.push(a, b, a + round, b, b + round, a + round) }
  })
  const body = new T.BufferGeometry()
  body.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  body.setAttribute('color', new T.Float32BufferAttribute(tone, 3))
  body.setIndex(index)
  fastNormals(body)
  const parts: T.BufferGeometry[] = [body]
  const blob = (x: number, y: number, z: number, sx: number, sy: number, sz: number, t: number, yaw = 0, roll = 0, fine = 1) => {
    const g = new T.SphereGeometry(1, 6 + 4 * fine, 4 + 3 * fine).scale(sx, sy, sz).rotateZ(roll).rotateY(yaw).translate(x, y, z)
    g.deleteAttribute('uv')
    g.setAttribute('color', new T.Float32BufferAttribute(new Array(3 * g.attributes.position.count).fill(t), 3))
    parts.push(g)
  }
  for (const s of [-1, 1]) {
    // Eyes as large and black as buttons, the pads of the whiskers, and flippers fore and aft.
    blob(s * .118, .286, .806, .036, .042, .036, .03)
    blob(s * .034, .196, .918, .042, .034, .036, 1.7)
    blob(s * .285, .055, .20, .075, .022, .16, .62, -s * .55, -s * .22)
    blob(s * .075, .105, -.93, .030, .062, .145, .6, s * .42)
  }
  blob(0, .236, .950, .024, .017, .016, .04)
  const whole = mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p))!
  // Round, not faceted: the body keeps the normals of its rings.
  return whole
}

const bend = /* glsl */`
  attribute vec4 pose;
  void sealTurn(inout vec3 p, inout vec3 n, float from, float reach, float turn, float way) {
    float u = max(0., p.z * way - from), v = min(u, reach), k = turn / reach;
    if (u <= 0.) return;
    float th = k * v, c = cos(th), s = sin(th), off = p.y - ${spine.toFixed(2)};
    float run = abs(turn) < .001 ? v : s / k, high = abs(turn) < .001 ? 0. : (1. - c) / k;
    p.y = ${spine.toFixed(2)} + high + (u - v) * s + off * c;
    p.z = way * (from + run + (u - v) * c - off * s);
    float nz = n.z * way;
    n = vec3(n.x, n.y * c + nz * s, way * (nz * c - n.y * s));
  }
  void sealPose(inout vec3 p, inout vec3 n) {
    float head = smoothstep(.56, .72, position.z) * pose.z, c = cos(head), s = sin(head);
    p = vec3(p.x * c + (p.z - .6) * s, p.y, .6 + (p.z - .6) * c - p.x * s);
    n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
    sealTurn(p, n, .60, .14, pose.w, 1.);
    sealTurn(p, n, .04, .52, pose.x, 1.);
    sealTurn(p, n, .30, .40, pose.y, -1.);
  }
`
export function sealSkin() {
  const material = new T.MeshStandardMaterial({ name: 'Seal', vertexColors: true, roughness: .42, metalness: 0 }), depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  material.customProgramCacheKey = () => 'seal-1'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + bend)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, sealAt = position;\nsealPose(sealAt, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = sealAt;')
  }
  depth.customProgramCacheKey = () => 'seal-depth-1'
  depth.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + bend)
      .replace('#include <begin_vertex>', 'vec3 transformed = position, sealSide = vec3(0., 1., 0.);\nsealPose(transformed, sealSide);')
  }
  return { material, depth }
}

type Doing = 'bask' | 'slide' | 'under' | 'bob'
interface Seal {
  readonly l: number; readonly w: number; readonly turned: number; readonly size: number; readonly seed: number; readonly swims: boolean
  doing: Doing; x: number; y: number; z: number; yaw: number; pitch: number; vy: number; v: number
  head: number; tail: number; look: number; nod: number
  until: number; idle: number; toX: number; toZ: number
}
const coats = [[.30, .27, .23], [.20, .19, .18], [.40, .33, .24], [.26, .26, .27], [.62, .58, .50], [.17, .155, .14], [.34, .29, .22]]
// Along the river, towards the road, which way it lies, how large. The pup lies beside its mother.
const seats: readonly [number, number, number, number][] = [[-1.75, .1, .35, 1], [-.45, -.12, -.25, 1.08], [.78, .15, .2, .94], [4.25, .55, -.5, 1], [1.62, .3, .5, .58]]

export class Seals {
  readonly root = new T.Group()
  readonly x: number
  readonly z: number
  readonly seals: Seal[]
  private readonly rocks: { x: number; z: number; y: number; s: number; c: number; long: number; high: number; wide: number }[]
  private readonly mesh: T.InstancedMesh
  private readonly pose: T.InstancedBufferAttribute
  private readonly splashes: Splashes
  private random: () => number
  private clock = 0

  constructor(private readonly at: Skerry, light: SkyLight, private readonly seed: number) {
    const { x, y, z, ax, az, nx, nz } = at, yaw = Math.atan2(ax, az)
    this.x = x
    this.z = z
    this.random = lots(seed)
    const rock = (l: number, w: number, off: number, long: number, high: number, wide: number, top: number) => {
      const a = yaw + off
      l *= large; w *= large; long *= large; wide *= large
      return { x: x + ax * l + nx * w, z: z + az * l + nz * w, y: y + top - high * .5, s: Math.sin(a), c: Math.cos(a), long, high, wide }
    }
    this.rocks = [rock(-.5, 0, .06, 5.6, 1.5, 2.7, .44), rock(4.3, .5, -.25, 2.7, 1.3, 1.9, .33), rock(-4.3, -.4, .5, 1.9, 1.1, 1.3, .20), rock(2.9, -1.1, .9, 1.1, .8, .8, .12)]
    const stones = new T.InstancedMesh(stoneShape(), stoneSkin(), this.rocks.length), m = new T.Matrix4()
    this.rocks.forEach((r, i) => {
      stones.setMatrixAt(i, m.compose(new T.Vector3(r.x, r.y, r.z), new T.Quaternion().setFromEuler(new T.Euler(0, Math.atan2(r.s, r.c), 0)), new T.Vector3(r.wide, r.high, r.long)))
      stones.setColorAt(i, new T.Color(.105 + .02 * i, .10 + .02 * i, .095 + .02 * i))
    })
    stones.name = 'Creatures · skerry'
    stones.castShadow = stones.receiveShadow = true
    stones.computeBoundingSphere()
    this.seals = [...seats.map(([l, w, turned, size], i) => ({ l, w, turned, size, seed: (i * .618 + .3) % 1, swims: false })), ...[[-2.6, 3], [2.4, 3.6]].map(([l, w], i) => ({ l, w, turned: 0, size: 1, seed: (i * .37 + .15) % 1, swims: true }))]
      .map(s => ({ ...s, doing: 'bask', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vy: 0, v: 0, head: 0, tail: 0, look: 0, nod: 0, until: 0, idle: 0, toX: 0, toZ: 0 }))
    const shape = sealShape(), { material, depth } = sealSkin(), mesh = this.mesh = new T.InstancedMesh(shape, material, this.seals.length)
    this.pose = new T.InstancedBufferAttribute(new Float32Array(4 * this.seals.length), 4).setUsage(T.DynamicDrawUsage)
    shape.setAttribute('pose', this.pose)
    this.seals.forEach((_, i) => mesh.setColorAt(i, new T.Color(...coats[i] as [number, number, number])))
    mesh.name = 'Creatures · seals'
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.customDepthMaterial = depth
    mesh.castShadow = mesh.receiveShadow = true
    mesh.boundingSphere = new T.Sphere(new T.Vector3(x, y, z), 20)
    this.splashes = new Splashes(this.seals.length + 2, light, seed + 5)
    this.root.add(stones, mesh, this.splashes.root)
    this.root.name = 'Creatures · seals'
    this.reset()
  }

  reset() {
    const { at, seals } = this, yaw = Math.atan2(at.nx, at.nz)
    this.random = lots(this.seed)
    this.clock = 0
    this.splashes.reset()
    for (const s of seals) {
      const l = s.l * large, w = s.w * large, x = at.x + at.ax * l + at.nx * w, z = at.z + at.az * l + at.nz * w
      Object.assign(s, { doing: s.swims ? 'bob' : 'bask', x, z, y: s.swims ? at.y : this.top(x, z), yaw: yaw + s.turned, vy: 0, v: 0, head: s.swims ? 0 : .35, tail: .2, look: 0, nod: 0, until: s.swims ? 5 + 6 * s.seed : 0, idle: 0, toX: x, toZ: z })
      s.pitch = s.swims ? 1.15 : this.slope(s)
    }
    this.write()
  }
  get stirred() { return this.clock > 0 }

  /** The top of the rocks, or nothing where the water is. */
  private top(x: number, z: number) {
    let y = -9
    for (const r of this.rocks) {
      const dx = x - r.x, dz = z - r.z, l = Math.abs(2 * (dx * r.s + dz * r.c) / r.long) ** worn + Math.abs(2 * (dx * r.c - dz * r.s) / r.wide) ** worn
      if (l < 1) y = Math.max(y, r.y + r.high / 2 * (1 - l) ** (1 / worn))
    }
    return y
  }
  private slope(s: Seal) {
    const sn = Math.sin(s.yaw) * .4, c = Math.cos(s.yaw) * .4, a = this.top(s.x + sn, s.z + c), b = this.top(s.x - sn, s.z - c)
    return a < -5 || b < -5 ? s.pitch : clamp(Math.atan2(a - b, .8), -.5, .5)
  }

  step(dt: number, cars: readonly Car[]) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1)
    const { at, random } = this, clock = this.clock += dt
    let d = Infinity, haste = 0, car: Car | undefined
    for (const c of cars) { const r = Math.hypot(c.x - this.x, c.z - this.z); if (r < d) { d = r; car = c; haste = c.speed } }
    const fright = d < Math.max(44, haste * 1.35)
    for (const s of this.seals) {
      const gaze = car && d < 170 ? angle(Math.atan2(car.x - s.x, car.z - s.z) - s.yaw) : 0
      switch (s.doing) {
        case 'bask': {
          if (clock > s.idle) { s.idle = clock + 2.5 + 5 * random(); s.nod = random(); s.v = random() }
          const wake = d < 120
          // Flat on the belly, or bent like a banana with both ends in the air.
          s.head = near(s.head, wake ? .95 : s.nod > .55 ? .75 : .12, wake ? 5 : 1.6, dt)
          s.tail = near(s.tail, s.v > .5 ? .85 : .1, 2, dt)
          s.look = near(s.look, wake ? clamp(gaze, -1.1, 1.1) : (s.nod - .5) * 1.2, 5, dt)
          if (!fright) s.until = 0
          else if (!s.until) s.until = clock + .75 * s.seed + (s.size < .8 ? .35 : 0)
          else if (clock > s.until) {
            // Down the nearer end of its rock, some towards the road and some away from it.
            const side = s.seed > .35 ? 1 : -1, a = Math.atan2(at.nx * side + at.ax * (s.seed - .5) * .8, at.nz * side + at.az * (s.seed - .5) * .8)
            s.doing = 'slide'
            s.until = clock
            s.v = .8
            s.vy = 0
            s.toX = Math.sin(a)
            s.toZ = Math.cos(a)
          }
          break
        }
        case 'slide': {
          s.v = Math.min(5.2, s.v + 5.5 * dt)
          s.yaw += angle(Math.atan2(s.toX, s.toZ) - s.yaw) * (1 - Math.exp(-7 * dt))
          // It only has itself to move on: humping along like a caterpillar, and quickly.
          const hump = Math.sin((clock - s.until) * 13)
          s.x += Math.sin(s.yaw) * s.v * dt
          s.z += Math.cos(s.yaw) * s.v * dt
          const top = this.top(s.x, s.z)
          s.head = near(s.head, .45 + .3 * hump, 16, dt)
          s.tail = near(s.tail, .3 - .3 * hump, 16, dt)
          s.look = near(s.look, 0, 8, dt)
          if (top > at.y - .1) { s.pitch = near(s.pitch, this.slope(s), 12, dt); s.y = top + Math.max(0, hump) * .06; s.vy = .5 }
          else {
            s.vy -= 11 * dt
            s.y += s.vy * dt
            s.pitch = near(s.pitch, -.55, 7, dt)
            if (s.y < at.y - .18 * s.size) {
              this.splashes.at(s.x + Math.sin(s.yaw) * .3, at.y, s.z + Math.cos(s.yaw) * .3, 1.7 * s.size)
              this.dive(s, 1 + 1.4 * random())
            }
          }
          break
        }
        case 'under': {
          s.y = near(s.y, at.y - 2.2, 5, dt)
          if (clock < s.until) break
          s.doing = 'bob'
          s.x = s.toX
          s.z = s.toZ
          s.y = at.y - 1.5
          s.yaw = car ? Math.atan2(car.x - s.x, car.z - s.z) + (s.seed - .5) * .5 : s.seed * turn
          s.pitch = 1.15
          s.head = s.tail = 0
          s.until = clock + 5 + 7 * random()
          this.splashes.at(s.x, at.y, s.z, .6 * s.size)
          break
        }
        case 'bob': {
          s.y = near(s.y, at.y + .035 * Math.sin(clock * 1.7 + s.seed * 9), 4.5, dt)
          s.yaw += clamp(gaze, -1, 1) * 1.6 * dt
          s.look = near(s.look, clamp(gaze, -.8, .8), 5, dt)
          if (clock > s.until) this.dive(s, 1.6 + 2 * random())
        }
      }
    }
    this.splashes.update(dt)
    this.write()
  }

  private dive(s: Seal, seconds: number) {
    const { at, random } = this
    s.doing = 'under'
    s.until = this.clock + seconds
    // Up again on the road's side of the rocks, where they see everything.
    const l = -7 + 14 * random(), w = 3.1 + 1.5 * random()
    s.toX = at.x + at.ax * l + at.nx * w
    s.toZ = at.z + at.az * l + at.nz * w
  }

  private write() {
    this.seals.forEach((s, i) => {
      const swims = s.doing === 'bob' || s.doing === 'under' && s.pitch > 1
      // In the water it stands upright and only the head looks out, held level.
      e.set(-s.pitch, s.yaw, 0, 'YXZ')
      const deep = swims ? .5 * large * s.size : 0
      put.compose(v.set(s.x, s.y - deep, s.z), q.setFromEuler(e), k.setScalar(1.12 * large * s.size))
      this.mesh.setMatrixAt(i, put)
      this.pose.setXYZW(i, swims ? 0 : s.head, swims ? -.2 : s.tail, s.look, swims ? -1.05 : -.62 * s.head)
    })
    this.mesh.instanceMatrix.needsUpdate = true
    this.pose.needsUpdate = true
  }

  dispose() {
    this.splashes.dispose()
    this.mesh.customDepthMaterial?.dispose()
    this.root.traverse(o => { if (o instanceof T.InstancedMesh) { o.geometry.dispose(); (o.material as T.Material).dispose(); o.dispose() } })
  }
}
const put = new T.Matrix4(), v = new T.Vector3(), q = new T.Quaternion(), k = new T.Vector3(), e = new T.Euler()
