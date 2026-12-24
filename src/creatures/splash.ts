import * as T from 'three'
import type { SkyLight } from '../sky'
import { lots } from './flock'

// Water that is thrown up where a body goes in or comes out: a crown of drops
// and rings that run away over the surface. One draw for the drops, one for the rings.

const drops = 30, rings = 2, fall = 8.5
/** How bright white water is under each sky. */
const white: Record<SkyLight, readonly [number, number, number]> = { day: [.60, .66, .70], sunset: [.72, .50, .38], aurora: [.05, .10, .11], rain: [.24, .27, .29] }

export class Splashes {
  readonly root = new T.Group()
  private readonly beads: T.InstancedMesh
  private readonly waves: T.InstancedMesh
  private readonly live: { x: number; y: number; z: number; t: number; size: number }[]
  private readonly way: Float32Array
  private readonly tint: T.Color
  private next = 0

  constructor(private readonly room: number, light: SkyLight, seed: number) {
    const random = lots(seed), [r, g, b] = white[light]
    this.tint = new T.Color(r, g, b)
    this.live = Array.from({ length: room }, () => ({ x: 0, y: 0, z: 0, t: 9, size: 0 }))
    this.way = Float32Array.from({ length: drops * 4 }, (_, i) => [random() * 6.283, .25 + 1.0 * random() ** 1.5, 1.2 + 2.9 * random(), .010 + .030 * random() ** 2][i % 4])
    // Black adds nothing: what fades out needs no sorting.
    const foam = (side: T.Side) => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, side })
    this.beads = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), foam(T.FrontSide), room * drops)
    this.waves = new T.InstancedMesh(new T.RingGeometry(.93, 1, 56, 1).rotateX(-Math.PI / 2), foam(T.DoubleSide), room * rings)
    for (const mesh of [this.beads, this.waves]) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, this.tint)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled = false
      this.root.add(mesh)
    }
    this.beads.name = 'Creatures · drops'
    this.waves.name = 'Creatures · rings'
    this.root.visible = false
  }

  at(x: number, y: number, z: number, size: number) {
    Object.assign(this.live[this.next], { x, y, z, t: 0, size })
    this.next = (this.next + 1) % this.room
  }
  reset() { for (const s of this.live) s.t = 9; this.root.visible = false }

  update(dt: number) {
    if (!this.root.visible && this.live.every(s => s.t > 2.6)) return
    const drop = this.beads.instanceMatrix.array, wave = this.waves.instanceMatrix.array, glow = this.waves.instanceColor!.array, { way, tint } = this
    let any = false
    this.live.forEach((s, k) => {
      s.t += dt
      const on = s.t < 2.6
      any ||= on
      for (let i = 0; i < drops; i++) {
        const o = 16 * (k * drops + i), out = way[4 * i + 1] * s.size, up = way[4 * i + 2] * Math.sqrt(s.size) * 1.3, y = up * s.t - fall * s.t * s.t / 2, r = on && y > -.05 ? way[4 * i + 3] * s.size * (1 - .35 * s.t) : 0, far = .25 * s.size + out * s.t
        drop.fill(0, o, o + 16)
        // Longer than wide while they are quick.
        drop[o] = drop[o + 10] = Math.max(0, r)
        drop[o + 5] = Math.max(0, r) * (1 + .5 * Math.min(1.6, Math.abs(up - fall * s.t)))
        drop[o + 12] = s.x + Math.sin(way[4 * i]) * far
        drop[o + 13] = s.y + Math.max(0, y)
        drop[o + 14] = s.z + Math.cos(way[4 * i]) * far
        drop[o + 15] = 1
      }
      for (let i = 0; i < rings; i++) {
        const o = 16 * (k * rings + i), t = s.t - i * .34, r = on && t > 0 ? s.size * (.35 + 1.25 * t) : 0, a = on && t > 0 ? Math.max(0, 1 - t / 2.1) ** 1.6 * (i ? .22 : .34) : 0, c = 3 * (k * rings + i)
        wave.fill(0, o, o + 16)
        wave[o] = wave[o + 10] = r
        wave[o + 5] = 1
        wave[o + 12] = s.x; wave[o + 13] = s.y + .05; wave[o + 14] = s.z; wave[o + 15] = 1
        glow[c] = tint.r * a; glow[c + 1] = tint.g * a; glow[c + 2] = tint.b * a
      }
    })
    this.root.visible = any
    this.beads.instanceMatrix.needsUpdate = this.waves.instanceMatrix.needsUpdate = this.waves.instanceColor!.needsUpdate = true
  }
  dispose() { for (const m of [this.beads, this.waves]) { m.geometry.dispose(); (m.material as T.Material).dispose(); m.dispose() } }
}
