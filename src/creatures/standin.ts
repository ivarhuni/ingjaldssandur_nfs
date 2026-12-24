import * as T from 'three'
import { fastNormals } from '../fast-normals'
import { coatRow, sheepCoats } from './coats'
import { Herd } from './herd'
import { packOf } from './pack'
import { Beast, near, Rig, sheepWay } from './rig'

// The missions move their sheep by rules of their own and put each one down with a
// matrix. The modelled sheep of the valley take those places: same spot, same
// heading, same leap. No rule knows of it, and without the models the old ones stay.

export interface Cast {
  /** The coat of each, by the names in creatures/coats.ts. Black ones have horns too. */
  coats: readonly string[]
  night?: boolean
  /** Collars of woven wool: a colour for each sheep, or none. The bell goes with the last word. */
  collars?: readonly (number | undefined)[]
  bell?: number
  /** Metres its body is larger than what the matrix says. The old sheep stood taller for the same number. */
  scale?: number
  /** Whatever a mission knows of its sheep's mood. */
  mind?: (i: number, body: Beast) => void
}

const at = new T.Vector3(), seat = new T.Matrix4()

export class StandIns {
  readonly herd: Herd
  private readonly old: { x: number; z: number; seen: boolean }[]
  private clock = 0
  private readonly rings?: T.InstancedMesh
  private readonly bell?: T.Mesh
  private readonly neck: number

  constructor(private readonly mesh: T.InstancedMesh, private readonly ground: (x: number, z: number) => number, private readonly cast: Cast) {
    const pack = packOf('sheep')!, { coats, collars, bell, night } = cast
    this.herd = new Herd(pack, new Rig(pack, sheepWay), coats.length, 'cast', pack.measure.tall, undefined, night)
    this.neck = pack.bone('nape')
    this.old = coats.map(() => ({ x: 0, z: 0, seen: false }))
    coats.forEach((name, i) => {
      const body = new Beast(0, 0, 0, 1, (i * .618 + .21) % 1)
      body.coat = [...coatRow(sheepCoats[name] ?? sheepCoats.white), name === 'lamb' ? 0 : 1]
      this.herd.beasts.push(body)
    })
    // The old body is no longer drawn. It still carries the matrices, and what hangs on it goes when it goes.
    for (const m of [mesh.material].flat()) m.visible = false
    mesh.castShadow = false
    mesh.frustumCulled = false
    mesh.add(this.herd.root)
    if (collars) {
      this.rings = new T.InstancedMesh(band(), new T.MeshStandardMaterial({ name: 'Woven collar', vertexColors: true, roughness: .95 }), coats.length)
      this.rings.name = 'Creatures · collars'
      this.rings.frustumCulled = false
      this.rings.castShadow = true
      this.rings.instanceMatrix.setUsage(T.DynamicDrawUsage)
      const tone = new T.Color()
      collars.forEach((c, i) => this.rings!.setColorAt(i, tone.set(c ?? 0xffffff)))
      mesh.add(this.rings)
    }
    if (bell !== undefined) {
      this.bell = new T.Mesh(brass(), new T.MeshStandardMaterial({ name: 'Brass bell', color: 0xc89a3c, metalness: .9, roughness: .34, side: T.DoubleSide }))
      this.bell.name = 'Creatures · bell'
      this.bell.castShadow = true
      this.bell.frustumCulled = false
      this.bell.matrixAutoUpdate = false
      mesh.add(this.bell)
    }
  }

  /** After the mission has put its sheep down. x, z: who looks at them. */
  follow(dt: number, x: number, z: number) {
    const { mesh, herd, cast, ground, old } = this, { scale = 1.28, collars, bell } = cast
    if (!mesh.visible) { for (const o of old) o.seen = false; return }
    this.clock += dt
    const e = mesh.instanceMatrix.array
    herd.beasts.forEach((b, i) => {
      const o = 16 * i, px = e[o + 12], py = e[o + 13], pz = e[o + 14], size = Math.hypot(e[o], e[o + 2]) * scale, was = old[i]
      const dx = px - was.x, dz = pz - was.z, jumped = !was.seen || Math.hypot(dx, dz) > Math.max(3, 60 * dt)
      if (jumped) { b.fresh = true; b.vx = b.vz = 0 }
      else if (dt > 0) { b.vx = near(b.vx, dx / dt, 14, dt); b.vz = near(b.vz, dz / dt, 14, dt) }
      b.x = was.x = px
      b.z = was.z = pz
      was.seen = true
      b.size = size
      b.yaw = Math.atan2(e[o + 8], e[o + 10])
      const lift = py - ground(px, pz), still = Math.hypot(b.vx, b.vz) < .12
      b.air = lift > .08 ? lift : 0
      b.tuck = Math.min(1, b.air * 2)
      // Left to itself it eats, looks up at whoever is near, and chews.
      const mind = Math.sin(this.clock * (.31 + .1 * b.seed) + b.seed * 40), d = Math.hypot(x - px, z - pz)
      b.graze = still && mind > -.2 ? 1 : 0
      b.chew = still ? 1 : 0
      b.look = d < 40 && !b.graze ? 1 : 0
      b.lookX = x
      b.lookZ = z
      b.lookY = b.y + 1.2
      b.perk = near(b.perk, d < 14 ? .8 : 0, 4, dt)
      b.lie = 0
      const t = (this.clock + b.seed * 11) % (2.6 + 3 * b.seed)
      b.blink = t < .16 ? Math.sin(Math.PI * t / .16) : 0
      cast.mind?.(i, b)
      if (b.look && b.perk > .5) b.graze = 0
    })
    at.set(x, ground(x, z) + 2, z)
    herd.update(dt, [at], ground)
    if (this.rings && collars) {
      collars.forEach((c, i) => {
        herd.bone(i, this.neck, seat)
        if (c === undefined) seat.scale(at.setScalar(0))
        this.rings!.setMatrixAt(i, seat)
      })
      this.rings.instanceMatrix.needsUpdate = true
    }
    if (this.bell && bell !== undefined) herd.bone(bell, this.neck, this.bell.matrix)
  }
  dispose() { this.herd.dispose() }
}
/** The modelled sheep for a mission, or nothing if there are no models. */
export function standIns(mesh: T.InstancedMesh, ground: (x: number, z: number) => number, cast: Cast) {
  return packOf('sheep') ? new StandIns(mesh, ground, cast) : undefined
}

// Both are drawn round the neck of the sheep as it was modelled.
const middle = new T.Vector3(0, .752, .418), along = new T.Vector3(0, .79, .61).normalize()
/** A hand's breadth of weaving: dark hems, and a row of lozenges between them. */
function band() {
  const round = 40, rows = [[-.030, .0], [-.027, .012], [-.013, .016], [0, .017], [.013, .016], [.027, .012], [.030, 0]] as const
  const p: number[] = [], c: number[] = [], index: number[] = []
  for (let i = 0; i <= round; i++) for (const [k, [up, out]] of rows.entries()) {
    const a = 2 * Math.PI * i / round, r = .142 + out - up * .55
    p.push(Math.cos(a) * r, up, Math.sin(a) * r * 1.06)
    const lozenge = k > 0 && k < 6 && (i + Math.abs(k - 3)) % 4 === 0, tone = k < 2 || k > 4 ? .42 : lozenge ? 2.1 : 1
    c.push(tone, tone, tone)
    if (i < round && k < rows.length - 1) { const q = i * rows.length + k, n = q + rows.length; index.push(q, q + 1, n, q + 1, n + 1, n) }
  }
  return turned(p, index, c)
}
function brass() {
  const g = new T.LatheGeometry([[.004, .046], [.017, .042], [.024, .022], [.029, -.002], [.038, -.020], [.036, -.021], [.024, 0]].map(([x, y]) => new T.Vector2(x, y)), 14)
  // Under the chin, on the front of the band.
  return g.translate(0, middle.y - .118, middle.z + .150)
}
function turned(p: number[], index: number[], c: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  g.setIndex(index)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), along)).translate(middle.x, middle.y, middle.z)
  return fastNormals(g)
}
