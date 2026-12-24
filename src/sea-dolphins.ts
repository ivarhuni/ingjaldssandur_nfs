import * as T from 'three'
import { fastNormals } from './fast-normals'
import type { SeaDrive } from './sea-drive'
import type { Sea } from './sea-water'

// White-beaked dolphins, as they live in this bay. They leap about by
// themselves far out, forty metres and more from every boat. Whoever steers at
// them finds them gone, far down, and up again when there is room.

const long = 2.5, count = 5
/** Along the body, from the beak to the root of the flukes: place, half its height, half its width, how high its middle lies. */
const body: readonly [number, number, number, number][] = [[-1.24, .012, .014, -.05], [-1.20, .045, .050, -.05], [-1.08, .062, .066, -.045], [-1.02, .115, .110, -.015], [-.90, .185, .165, .0], [-.70, .245, .215, .005], [-.42, .285, .250, .005], [-.10, .295, .255, .0], [.22, .265, .225, .0], [.52, .205, .165, .01], [.78, .145, .100, .015], [.98, .095, .055, .02], [1.12, .060, .034, .02]]

function dolphinShape() {
  const at: number[] = [], rgb: number[] = [], index: number[] = [], round = 16, tone = new T.Color()
  const back = [.030, .036, .046], pale = [.62, .66, .68], grey = [.20, .23, .27]
  const paint = (z: number, up: number) => {
    // Black above, white below, a pale blaze that runs along the flank and up behind the fin.
    const blaze = Math.max(0, 1 - Math.abs(up - (.10 + .62 * Math.max(0, z))) / .30) * (z > -.75 && z < .95 ? 1 : 0), belly = T.MathUtils.smoothstep(-up, .18, .50), beak = z < -1.0 ? 1 : 0
    const w = Math.max(belly, beak * .9), g = blaze * .85
    return tone.setRGB(...back.map((c, i) => T.MathUtils.lerp(T.MathUtils.lerp(c, i === 9 ? grey[i] : pale[i], g), pale[i] * 1.15, w)) as [number, number, number])
  }
  body.forEach(([z, h, w, y], k) => {
    for (let i = 0; i < round; i++) {
      const a = i / round * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
      at.push(c * w, y + s * h, z)
      const p = paint(z, s); rgb.push(p.r, p.g, p.b)
      if (k) { const p0 = (k - 1) * round + i, n = (k - 1) * round + (i + 1) % round; index.push(p0, n, p0 + round, n, n + round, p0 + round) }
    }
  })
  const flat = (outline: [number, number, number][], tip: [number, number, number], thick: number, up: T.Vector3) => {
    // A thin fin: two sides that meet in sharp edges.
    const first = at.length / 3
    for (const s of [1, -1]) {
      const c = outline.reduce((a, p) => a.add(new T.Vector3(...p)), new T.Vector3()).divideScalar(outline.length).addScaledVector(up, thick * s)
      at.push(c.x, c.y, c.z); rgb.push(...back)
      for (const p of outline) { at.push(...p); rgb.push(...back) }
      const base = first + (s > 0 ? 0 : outline.length + 1)
      for (let i = 0; i < outline.length; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % outline.length; if (s > 0) index.push(base, a, b); else index.push(base, b, a) }
    }
    void tip
  }
  flat([[0, .27, -.22], [0, .42, -.06], [0, .56, .14], [0, .60, .26], [0, .44, .20], [0, .27, .26]], [0, .6, .26], .028, new T.Vector3(1, 0, 0))
  for (const s of [-1, 1]) {
    flat([[0, .02, 1.02], [s * .16, .02, 1.12], [s * .36, .02, 1.30], [s * .38, .02, 1.36], [s * .18, .02, 1.28], [0, .02, 1.24]], [s * .4, 0, 1.36], .018, new T.Vector3(0, 1, 0))
    flat([[s * .20, -.12, -.66], [s * .32, -.22, -.54], [s * .46, -.34, -.32], [s * .40, -.33, -.32], [s * .21, -.18, -.46]], [s * .46, -.3, -.3], .018, new T.Vector3(s * .5, .8, 0))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)).setAttribute('color', new T.Float32BufferAttribute(rgb, 3)).setIndex(index)
  fastNormals(g)
  return g
}

const bend = /* glsl */`
  attribute vec2 swim;  // how it is bent, and the beat of its flukes
  void dolphin(inout vec3 p, inout vec3 n) {
    float z = p.z, t = max(0.,z - .15), th = swim.x*z*.62 + swim.y*t*.9, c = cos(th), s = sin(th);
    p.y = p.y*c - swim.x*z*z*.31 - swim.y*t*t*.45;
    p.z = z + (p.y + swim.x*z*z*.31 + swim.y*t*t*.45)*s*.9;
    n = vec3(n.x,n.y*c - n.z*s,n.z*c + n.y*s);
  }
`
function dolphinSkin() {
  const material = new T.MeshStandardMaterial({ name: 'Dolphin', vertexColors: true, roughness: .24, metalness: 0, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'dolphin-1'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + bend)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, swimAt = position;\ndolphin(swimAt,objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = swimAt;')
  }
  return material
}

interface Dolphin { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; arch: number; clock: number; period: number; beat: number; size: number }
const matrix = new T.Matrix4(), turn = new T.Quaternion(), euler = new T.Euler(0, 0, 0, 'YXZ'), place = new T.Vector3(), scale = new T.Vector3()

export class Dolphins {
  readonly mesh: T.InstancedMesh
  readonly pod: Dolphin[]
  private readonly swim: T.InstancedBufferAttribute
  private roam = 0
  /** Rock ahead: they go under it. */
  shy?: (x: number, z: number) => boolean

  constructor(private readonly sea: Sea, private readonly homeX: number, private readonly homeZ: number, private readonly onSplash: (x: number, z: number, force: number, near: number) => void) {
    const shape = dolphinShape()
    this.swim = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(T.DynamicDrawUsage)
    shape.setAttribute('swim', this.swim)
    this.mesh = new T.InstancedMesh(shape, dolphinSkin(), count)
    this.mesh.name = 'Sea | dolphins'
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.pod = Array.from({ length: count }, (_, i) => ({ x: homeX + i * 4, y: -2, z: homeZ + (i % 2) * 5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, arch: 0, clock: i * .53, period: 2.15 + .17 * i, beat: i, size: [1, 1.08, .94, 1.02, .72][i] }))
  }

  /** boat is undefined while nobody is out there. */
  update(dt: number, boat: SeaDrive | undefined, t: number, lens: T.Vector3) {
    const { sea, pod } = this
    if (!(dt > 0)) return
    this.roam += dt
    // They have their own things to do: nobody near them sees more than a shadow far down.
    const speed = boat ? Math.hypot(boat.vx, boat.vz) : 0, room = 40 + speed * 1.4, ring = this.roam * .12
    for (let i = 0; i < pod.length; i++) {
      const d = pod[i]
      d.clock += dt
      const a = ring + i * .22, r = 34 + 5 * Math.sin(i * 2.1)
      const gx = this.homeX + Math.cos(a) * r, gz = this.homeZ + Math.sin(a) * r * .7, vx = -Math.sin(a) * r * .12 * 1.6, vz = Math.cos(a) * r * .7 * .12 * 1.6
      const pull = 2.6
      d.vx += ((gx - d.x) * pull + (vx - d.vx) * 2.4) * dt; d.vz += ((gz - d.z) * pull + (vz - d.vz) * 2.4) * dt
      const most = 7, v = Math.hypot(d.vx, d.vz)
      if (v > most) { d.vx *= most / v; d.vz *= most / v }
      d.x += d.vx * dt; d.z += d.vz * dt
      const close = Math.hypot(d.x - lens.x, d.z - lens.z) < room || !!boat && Math.hypot(d.x - boat.x, d.z - boat.z) < room
      if (close || this.shy?.(d.x + d.vx * .5, d.z + d.vz * .5)) d.clock = 0
      // Under for a while, then out in one long arc.
      const level = sea.height(d.x, d.z, t), before = d.y - level, flying = before > .12
      if (flying) d.vy -= 9.81 * dt
      else {
        const u = (d.clock / d.period) % 1, up = u > .72
        if (up) d.vy += (5.9 * (.86 + .14 * Math.sin(i * 7 + d.clock)) - d.vy) * Math.min(1, dt * 9)
        else d.vy += ((level - (close ? 5 : 1.5 + .5 * Math.sin(i * 3)) - d.y) * 3.2 - d.vy) * Math.min(1, dt * 5)
      }
      d.y += d.vy * dt
      const after = d.y - level
      if (before <= .12 !== after <= .12) {
        const near = Math.hypot(d.x - lens.x, d.z - lens.z)
        if (near < 130) this.onSplash(d.x, d.z, after > .12 ? .16 : .30, near)
        if (after <= .12) { d.clock = 0; d.period = 1.9 + .8 * ((Math.sin(d.clock * 91 + i * 17 + this.roam) + 1) / 2) }
      }
      const go = Math.max(4, Math.hypot(d.vx, d.vz)), pitch = Math.atan2(d.vy, go * .8), rate = (pitch - d.pitch) / dt
      d.pitch += (pitch - d.pitch) * Math.min(1, dt * 12)
      d.arch += (Math.max(-.9, Math.min(.9, -rate * .16)) - d.arch) * Math.min(1, dt * 7)
      const yaw = Math.atan2(d.vx, -d.vz)
      d.yaw += Math.atan2(Math.sin(yaw - d.yaw), Math.cos(yaw - d.yaw)) * Math.min(1, dt * 6)
      d.beat += dt * (flying ? 5 : 9 + go * .25)
      this.swim.setXY(i, d.arch, Math.sin(d.beat) * (flying ? .12 : .34))
      this.mesh.setMatrixAt(i, matrix.compose(place.set(d.x, d.y, d.z), turn.setFromEuler(euler.set(d.pitch, -d.yaw, 0)), scale.setScalar(d.size * long / 2.5 * 1.12)))
    }
    this.swim.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true
  }
}
