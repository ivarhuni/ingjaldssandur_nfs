import * as T from 'three'
import type { FieldContext } from './field'
import { Parts, pivot, type Point } from './story-machinery-parts'
import { Floater } from './sea-float'
import type { SeaDrive } from './sea-drive'
import type { SeaSpray } from './sea-spray'
import type { Sea } from './sea-water'

// Things to play with out on the bay. Nobody asks for them and nobody counts
// them: bell buoys that heel over and ring, barrels that burst into staves, and
// an old pontoon that lies there like a ramp.

type Sound = Partial<Pick<FieldContext, 'sceneCue' | 'impact'>>
const red = 0xd8261c, yellow = 0xffc21f, white = 0xf6f3e8, ink = 0x1a222b, blue = 0x1f6fc4, teak = 0xa9713d
const between = (a: number, b: number, t: number) => a + (b - a) * t

const place = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3(1, 1, 1), matrix = new T.Matrix4(), hidden = new T.Matrix4().makeScale(0, 0, 0), euler = new T.Euler()
const coat = () => new T.MeshStandardMaterial({ name: 'Sea toys', vertexColors: true, roughness: .46, metalness: .12 })
const shapeOf = (build: (p: Parts) => void) => { const parts = new Parts(); build(parts); return parts.finish(new T.Group(), 'shape').geometry }

interface Buoy { float: Floater, root: T.Group, clapper: T.Group, swing: number, rate: number, rang: number }
interface Barrel { float: Floater, gone: number }
interface Stave { x: number, y: number, z: number, vx: number, vy: number, vz: number, a: T.Euler, w: T.Vector3, left: number, afloat: boolean }

export interface Ramp { x: number, z: number, yaw: number, long: number, wide: number, high: number }

export class SeaToys {
  readonly root = new T.Group()
  private readonly buoys: Buoy[] = []
  private readonly barrels: Barrel[] = []
  private readonly casks: T.InstancedMesh
  private readonly wood: T.InstancedMesh
  private readonly staves: Stave[] = []
  private next = 0
  readonly ramps: Ramp[] = []

  constructor(private readonly sea: Sea, private readonly sound: Sound) {
    this.root.name = 'Sea | toys'
    const paint = coat()
    // A row of bells leads out from the strand and along the bay.
    const spots: [number, number][] = [[-700, 70], [-585, 135], [-470, 190], [-640, 265], [-820, 300], [-980, 210], [-520, 420]]
    for (const [i, [x, off]] of spots.entries()) {
      const root = pivot(this.root, 'Bell buoy'), body = new Parts(), hue = i % 2 ? red : yellow
      body.bar(hue, .92, [0, -.42, 0], [0, .42, 0], 24, .80); body.bar(ink, .95, [0, -.05, 0], [0, .08, 0], 24, .94); body.bar(hue, .80, [0, .42, 0], [0, .56, 0], 24, .52)
      body.add(ink, new T.TorusGeometry(.88, .055, 8, 28).rotateX(Math.PI / 2).translate(0, .40, 0))
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .78, c = Math.cos(a), s = Math.sin(a); body.bar(white, .035, [c * .58, .45, s * .58], [c * .20, 2.35, s * .20], 8); body.bar(white, .022, [c * .44, 1.15, s * .44], [-s * .44, 1.15, c * .44], 6) }
      body.bar(hue, .30, [0, 2.32, 0], [0, 2.42, 0], 18); body.oval(hue === red ? white : red, [.16, .16, .16], [0, 2.60, 0])
      body.add(0xd9a441, new T.LatheGeometry([[.02, .40], [.10, .39], [.15, .30], [.17, .14], [.25, 0], [.22, 0]].map(([r, y]) => new T.Vector2(r, y)), 22).translate(0, 1.55, 0))
      const mesh = body.finish(root, 'Bell buoy', paint)
      mesh.castShadow = mesh.receiveShadow = true
      const clapper = pivot(root, 'clapper', 0, 1.92, 0), rod = new Parts()
      rod.bar(ink, .018, [0, 0, 0], [0, -.36, 0], 6); rod.oval(ink, [.055, .055, .055], [0, -.38, 0]); rod.finish(clapper, 'clapper', paint)
      const z = sea.land.shoreline(x) - off
      this.buoys.push({ float: new Floater(x, z, { ride: .12, stiff: 26, calm: 3.2, flat: .30, drift: .5, moor: .35 }), root, clapper, swing: 0, rate: 0, rang: 0 })
    }
    // Barrels drift in little flocks.
    const flocks: [number, number, number][] = [[-640, 110, 7], [-510, 250, 6], [-860, 180, 7], [-740, 380, 8]]
    for (const [x, off, n] of flocks) for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 1.6 * Math.sqrt(i) * 1.25, z = sea.land.shoreline(x) - off
      const b = new Floater(x + Math.cos(a) * r, z + Math.sin(a) * r, { ride: .06, stiff: 34, calm: 3.6, flat: .55, drift: .7, moor: .16 })
      b.yaw = i * 1.7
      this.barrels.push({ float: b, gone: 0 })
    }
    const cask = shapeOf(p => {
      p.add(red, new T.LatheGeometry([[0, -.52], [.34, -.52], [.40, -.26], [.42, 0], [.40, .26], [.34, .52], [0, .52]].map(([r, y]) => new T.Vector2(r, y)), 20))
      for (const y of [-.36, .36]) p.add(ink, new T.CylinderGeometry(.405, .405, .07, 20, 1, true).translate(0, y, 0))
      p.add(white, new T.CylinderGeometry(.425, .425, .24, 20, 1, true))
    })
    this.casks = new T.InstancedMesh(cask, paint, this.barrels.length)
    this.casks.name = 'Floating barrels'
    this.casks.castShadow = true
    this.casks.frustumCulled = false
    this.wood = new T.InstancedMesh(shapeOf(p => { p.box(red, [.15, .94, .035], [0, 0, 0], .008); p.box(white, [.152, .22, .037], [0, 0, 0], .006) }), paint, 96)
    this.wood.name = 'Barrel staves'
    this.wood.frustumCulled = false
    for (let i = 0; i < 96; i++) { this.wood.setMatrixAt(i, hidden); this.staves.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: new T.Euler(), w: new T.Vector3(), left: 0, afloat: false }) }
    this.wood.visible = false
    this.root.add(this.casks, this.wood)
    this.pontoon(-600, 215, 0, paint)
    this.pontoon(-900, 330, .9, paint)
  }

  /** An old landing stage, sunk at one end: planks on steel drums. */
  private pontoon(x: number, off: number, yaw: number, paint: T.Material) {
    const long = 10, wide = 5.2, high = 2.15, z = this.sea.land.shoreline(x) - off, root = pivot(this.root, 'Stranded pontoon', x, 0, z), p = new Parts(), tilt = Math.atan2(high + .7, long)
    root.rotation.set(0, -yaw, 0)
    const deck = (t: number): number => between(-.7, high, t), at = (t: number) => long / 2 - t * long
    for (let i = 0; i < 26; i++) { const t = (i + .5) / 26; p.box([0xb98249, 0xa7713a, 0xc18e55, 0x986632][i * 7 % 4], [wide, .09, long / 26 * .93], [((i * 13) % 5 - 2) * .012, deck(t) - .045, at(t)], .012, tilt) }
    for (const s of [-1, 1]) {
      p.bar(ink, .12, [s * wide * .44, deck(0) - .18, at(0)], [s * wide * .44, deck(1) - .18, at(1)], 8)
      p.box(yellow, [.16, .20, long * 1.03], [s * (wide / 2 + .06), (deck(0) + deck(1)) / 2 + .08, 0], .03, tilt)
      for (let i = 0; i < 6; i++) p.box(ink, [.17, .205, .5], [s * (wide / 2 + .06), deck((i + .5) / 6) + .08, at((i + .5) / 6)], .03, tilt)
      for (const t of [.42, .72, .95]) p.bar(blue, .42, [s * wide * .16, deck(t) - .62, at(t)], [s * wide * .48, deck(t) - .62, at(t)], 18)
      for (const t of [.80, .97]) { p.bar(teak, .13, [s * wide * .40, -8.5, at(t)], [s * wide * .40, deck(t) - .1, at(t)], 10) }
      p.bar(white, .05, [s * (wide / 2 + .06), deck(1), at(1)], [s * (wide / 2 + .06), deck(1) + 1.5, at(1)], 8)
      p.oval(red, [.15, .15, .15], [s * (wide / 2 + .06), deck(1) + 1.6, at(1)])
    }
    const mesh = p.finish(root, 'Stranded pontoon', paint)
    mesh.castShadow = mesh.receiveShadow = true
    this.ramps.push({ x, z, yaw, long, wide, high })
  }

  /** The planks of a ramp under a place, or nothing. */
  readonly deck = (x: number, z: number): number | undefined => {
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z
      if (dx * dx + dz * dz > 60) continue
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw), along = dx * s - dz * c, across = dx * c + dz * s
      if (Math.abs(along) > r.long / 2 || Math.abs(across) > r.wide / 2 + .25) continue
      return between(-.7, r.high, along / r.long + .5)
    }
  }

  update(dt: number, drive: SeaDrive | undefined, half: number, spray: SeaSpray | undefined, lens: T.Vector3) {
    const { sea } = this, t = sea.now + dt
    for (const b of this.buoys) {
      const { float } = b, near = (float.x - lens.x) ** 2 + (float.z - lens.z) ** 2 < 520 ** 2
      b.root.visible = near
      if (!near || dt <= 0) { if (near) { float.step(sea, 0, t); float.pose(b.root.position, b.root.quaternion) } continue }
      if (drive) {
        const dx = float.x - drive.x, dz = float.z - drive.z, d = Math.hypot(dx, dz), touch = half * .62 + .9
        if (d < touch && Math.abs(drive.y - float.y) < 1.8) {
          const nx = dx / (d || 1), nz = dz / (d || 1), into = (drive.vx - float.vx) * nx + (drive.vz - float.vz) * nz
          if (into > 0) {
            // The buoy gives way and heels right over. The boat hardly minds.
            float.knock(nx * into * .55, nz * into * .55, .6)
            drive.push(-nx * into * .16, 0, -nz * into * .16)
            b.rate += into * .8
            spray?.crown(float.x, float.z, .9, Math.min(.5, into * .03), 0, 0, t)
            this.sound.impact?.('landing', Math.min(.5, .1 + into * .02), { pan: 0, distance: 4, material: 'water' } as never)
          }
          float.x += nx * (touch - d) * .6; float.z += nz * (touch - d) * .6
        }
      }
      float.step(sea, dt, t)
      float.pose(b.root.position, b.root.quaternion)
      // The clapper hangs from the top and lags behind. When it meets the bell, the bell rings.
      const heel = Math.hypot(float.tx, float.tz)
      b.rate += (-(b.swing + heel * 1.2) * 22 - b.rate * .8) * dt
      b.swing += b.rate * dt
      if (Math.abs(b.swing) > .34) {
        const hit = Math.abs(b.rate)
        b.swing = Math.sign(b.swing) * .34; b.rate *= -.55
        if (hit > 1.1 && t - b.rang > .16) {
          b.rang = t
          const away = Math.hypot(float.x - lens.x, float.z - lens.z)
          if (away < 160) this.sound.sceneCue?.('bell', { gain: Math.min(1, .12 + hit * .11), distance: Math.max(2, away * .5) } as never)
        }
      }
      b.clapper.rotation.x = b.swing
    }
    let any = false
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i], { float } = b
      if (b.gone > 0) { b.gone -= dt; if (b.gone > 0 || (float.homeX - lens.x) ** 2 + (float.homeZ - lens.z) ** 2 < 60 ** 2) { this.casks.setMatrixAt(i, hidden); any = true; if (b.gone <= 0) b.gone = .5; continue } b.gone = 0; float.x = float.homeX; float.z = float.homeZ; float.vx = float.vz = 0 }
      if ((float.x - lens.x) ** 2 + (float.z - lens.z) ** 2 < 420 ** 2) {
        if (drive && dt > 0) {
          const dx = float.x - drive.x, dz = float.z - drive.z, s = Math.sin(drive.yaw), c = Math.cos(drive.yaw), along = dx * s - dz * c, across = dx * c + dz * s
          if (Math.abs(along) < half + .35 && Math.abs(across) < 1.55 && Math.abs(drive.y - float.y) < 1.7) {
            const speed = Math.hypot(drive.vx, drive.vz)
            if (speed > 7) { this.burst(b, drive, spray, t); this.casks.setMatrixAt(i, hidden); any = true; continue }
            float.knock(drive.vx * .5 + c * Math.sign(across) * 1.5, drive.vz * .5 + s * Math.sign(across) * 1.5, .5)
          }
        }
        float.step(sea, dt, t)
        float.pose(place, turn)
        this.casks.setMatrixAt(i, matrix.compose(place, turn, size))
        any = true
      }
    }
    if (any) this.casks.instanceMatrix.needsUpdate = true
    this.fly(dt, t)
  }

  private burst(b: Barrel, drive: SeaDrive, spray: SeaSpray | undefined, t: number) {
    const { float } = b
    b.gone = 25
    spray?.crown(float.x, float.z, .9, .5, drive.vx * .5, drive.vz * .5, t)
    for (let i = 0; i < 12; i++) {
      const s = this.staves[this.next++ % this.staves.length], a = i / 12 * Math.PI * 2, out = 3 + Math.random() * 5
      s.x = float.x + Math.cos(a) * .3; s.y = float.y + .3; s.z = float.z + Math.sin(a) * .3
      s.vx = drive.vx * (.45 + Math.random() * .4) + Math.cos(a) * out; s.vy = 5 + Math.random() * 7; s.vz = drive.vz * (.45 + Math.random() * .4) + Math.sin(a) * out
      s.a.set(Math.random() * 6, a, Math.random() * 6); s.w.set(Math.random() * 18 - 9, Math.random() * 12 - 6, Math.random() * 18 - 9)
      s.left = 7; s.afloat = false
    }
    this.sound.impact?.('crash', .55, { pan: 0, distance: 3, material: 'fence' } as never)
    drive.push(0, 1.1, 0)
  }

  private fly(dt: number, t: number) {
    let any = false
    for (let i = 0; i < this.staves.length; i++) {
      const s = this.staves[i]
      if (s.left <= 0) continue
      any = true
      s.left -= dt
      if (s.left <= 0) { this.wood.setMatrixAt(i, hidden); continue }
      const level = this.sea.height(s.x, s.z, t)
      if (s.y < level && s.vy < 0) { if (!s.afloat) { s.afloat = true; this.sea.splash(s.x, s.z, .5, -1.6) } }
      if (s.afloat) {
        const k = Math.exp(-dt * 2.6)
        s.y += (level + .03 - s.y) * (1 - Math.exp(-dt * 9)); s.vx *= k; s.vz *= k; s.w.multiplyScalar(k); s.vy = 0
        s.a.x += (Math.PI / 2 - s.a.x % Math.PI) * dt * 5
      } else { s.vy -= 9.81 * dt; s.y += s.vy * dt; s.a.x += s.w.x * dt }
      s.x += s.vx * dt; s.z += s.vz * dt; s.a.y += s.w.y * dt; s.a.z += s.w.z * dt * (s.afloat ? 0 : 1)
      const small = Math.min(1, s.left * 1.4)
      this.wood.setMatrixAt(i, matrix.compose(place.set(s.x, s.y, s.z), turn.setFromEuler(euler.copy(s.a)), size.setScalar(small)))
    }
    size.setScalar(1)
    this.wood.visible = any
    if (any) this.wood.instanceMatrix.needsUpdate = true
  }
}
export type { Point }
