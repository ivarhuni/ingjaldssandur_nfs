// The Spitfire's own effects, three draws at most at any moment: twelve stub
// flames at the exhaust stacks (start coughs, boost, overrun), the cartridge
// starter's puff, and in the finisher the burst above the wings (tumbling
// confetti diamonds, like the flight celebration) and one flash of the
// landing lamps. Vapour at the wingtips is the flight scene's ribbon,
// fed from the wingtip hooks.
import * as T from 'three'
import type { SpitfireParts } from './spitfire-airframe'
import type { SpitfireRig } from './spitfire-rig'
import { spitfireSpec as S, levelLift } from './spitfire-spec'
import { colours } from './spitfire-livery'
import { wingSurface } from './spitfire-loft'

const E = S.exhaust, B = S.finisher.burst
/** The lamps sit in each wing's leading edge at this fraction of the half-span. */
const lampEta = .41

/** Two lamp glows, each three crossed fans: a white-hot core fading to nothing at .6 m. */
function lampGeometry() {
  const position: number[] = [], colour: number[] = [], index: number[] = []
  const rings = [[0, 1], [.1, .95], [.24, .42], [.6, 0]] as const, around = 16
  for (const side of [-1, 1]) {
    const le = wingSurface(side, lampEta, 0, true)
    const c = new T.Vector3(le[0], le[1] - .03, le[2] - .05)
    for (const plane of [0, 1, 2]) {
      const base = position.length / 3
      for (const [r, alpha] of rings) for (let k = 0; k < around; k++) {
        const a = k / around * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r
        const d = plane === 0 ? [u, v, 0] : plane === 1 ? [0, u, v] : [u, 0, v]
        position.push(c.x + d[0], c.y + d[1], c.z + d[2])
        colour.push(1, .96, .86, alpha)
      }
      for (let ring = 0; ring < rings.length - 1; ring++) for (let k = 0; k < around; k++) {
        const a = base + ring * around + k, b = base + ring * around + (k + 1) % around
        index.push(a, b, a + around, b, b + around, a + around)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 4))
  g.setIndex(index)
  return g
}
const rgb = (c: readonly number[]) => new T.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, T.SRGBColorSpace)

export class SpitfireEffects {
  readonly flames: T.InstancedMesh
  readonly puff: T.InstancedMesh
  readonly burst: T.InstancedMesh
  readonly lamps: T.Mesh
  private readonly velocity: Float32Array
  /** Per piece: size, a unit tumble axis and a spin rate. */
  private readonly tumble: Float32Array
  private readonly axis = new T.Vector3()
  private readonly origin: T.Vector3[]
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly v = new T.Vector3()
  private readonly s = new T.Vector3()
  private flame = 0
  private overrun = 0
  private rpm = 0
  private puffAge = 9
  private burstAge = 9
  private lampAge = 9
  private time = 0

  constructor(private readonly parts: SpitfireParts, particles: number) {
    const a = parts.airframe
    const flameMaterial = new T.MeshBasicMaterial({name: 'Exhaust flames', color: 0xff9a3c, transparent: true, opacity: .9,
      blending: T.AdditiveBlending, depthWrite: false, toneMapped: false})
    flameMaterial.userData.castShadow = false
    // A cone pointing aft and out of each stack.
    this.flames = new T.InstancedMesh(new T.ConeGeometry(.035, .22, 6).translate(0, .11, 0).rotateX(Math.PI / 2), flameMaterial, E.stacks_per_side * 2)
    this.flames.name = 'Exhaust flames'
    this.flames.renderOrder = 4
    this.flames.frustumCulled = false
    a.add(this.flames)
    const puffMaterial = new T.MeshBasicMaterial({name: 'Starter puff', color: 0x9a9890, transparent: true, opacity: .55, depthWrite: false})
    puffMaterial.userData.castShadow = false
    this.puff = new T.InstancedMesh(new T.IcosahedronGeometry(.18, 1), puffMaterial, 8)
    this.puff.name = 'Starter puff'
    this.puff.frustumCulled = false
    this.puff.visible = false
    a.add(this.puff)
    // The burst: one instanced draw of confetti diamonds in the finisher
    // colours from both wing hooks, each piece .15 to .25 m and tumbling.
    const count = particles
    this.velocity = new Float32Array(count * 3)
    this.tumble = new Float32Array(count * 5)
    const palette = B.colours.map(n => rgb(colours[n as keyof typeof colours]))
    const burstMaterial = new T.MeshBasicMaterial({name: 'Finisher burst', transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false})
    burstMaterial.userData.castShadow = false
    // A unit diamond: 1 m from tip to tip on every axis.
    this.burst = new T.InstancedMesh(new T.OctahedronGeometry(.5), burstMaterial, count)
    this.burst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < count; i++) {
      this.burst.setColorAt(i, palette[i % palette.length])
      const a = random() * Math.PI * 2, up = .6 + random() * .4, sp = 3 + random() * 3
      this.velocity.set([Math.cos(a) * sp * (1 - up * .5), up * sp * 1.4, Math.sin(a) * sp * (1 - up * .5)], i * 3)
      // Diamonds a little taller than wide, like the flight celebration's.
      const size = .17 + random() * .07
      const u = random() * 2 - 1, phi = random() * Math.PI * 2, r = Math.sqrt(1 - u * u)
      this.tumble.set([size, r * Math.cos(phi), u, r * Math.sin(phi), (5 + random() * 7) * (random() < .5 ? -1 : 1)], i * 5)
    }
    this.burst.name = 'Finisher burst'
    this.burst.castShadow = false
    this.burst.frustumCulled = false
    this.burst.visible = false
    a.add(this.burst)
    this.origin = [parts.hooks.finisher_burst_port.position, parts.hooks.finisher_burst_starboard.position]
    // The landing lamps flash once with the burst.
    const lampMaterial = new T.MeshBasicMaterial({name: 'Landing lamps', vertexColors: true, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false})
    lampMaterial.userData.castShadow = false
    this.lamps = new T.Mesh(lampGeometry(), lampMaterial)
    this.lamps.name = 'Landing lamps'
    this.lamps.renderOrder = 4
    this.lamps.visible = false
    a.add(this.lamps)
    // Park every instance at its source, at zero size, so nothing hides below the wheels.
    this.place(0, true)
    for (let i = 0; i < 8; i++) this.puff.setMatrixAt(i, this.m.compose(parts.hooks.starter_puff.position, this.q.identity(), this.s.setScalar(0)))
    const hook = parts.hooks.finisher_burst_port.position
    for (let i = 0; i < this.burst.count; i++) this.burst.setMatrixAt(i, this.m.compose(hook, this.q.identity(), this.s.setScalar(0)))
  }

  /** Flame size from the rig: coughs during the start, boost, and crackle on overrun. */
  update(dt: number, rig: SpitfireRig, boost: number) {
    this.time += dt
    const rpm = rig.shaft * 60 / (2 * Math.PI * S.prop.reduction)
    if (dt > 0 && rpm > 1800 && (this.rpm - rpm) / dt > 600) this.overrun = .5
    this.rpm = rpm
    this.overrun = Math.max(0, this.overrun - dt)
    const start = rig.starting
    const cough = start >= 0 ? Math.max(0, 1 - Math.abs(start - .45) / .12, 1 - Math.abs(start - .95) / .12) : 0
    const crackle = this.overrun > 0 ? (Math.sin(this.time * 47) > .3 ? 1 : 0) : 0
    this.flame = Math.max(cough, crackle, rig.engine === 'running' ? .35 * Math.max(0, (boost - .15) / .85) : 0)
    this.place(this.flame)
    if (rig.fired.includes('start')) this.puffAge = 0
    this.puffAge += dt
    this.puff.visible = this.puffAge < 1.2
    if (this.puff.visible) {
      const at = this.parts.hooks.starter_puff.position
      for (let i = 0; i < 8; i++) {
        const t = this.puffAge, a = i * .785
        this.v.set(at.x + Math.cos(a) * .25 * t + .4 * t, at.y + .5 * t + Math.sin(a) * .15 * t, at.z + .8 * t)
        this.m.compose(this.v, this.q.identity(), this.s.setScalar(.4 + t * 1.6))
        this.puff.setMatrixAt(i, this.m)
      }
      this.puff.instanceMatrix.needsUpdate = true
      ;(this.puff.material as T.MeshBasicMaterial).opacity = .55 * (1 - this.puffAge / 1.2)
    }
    // The paper at the end is the celebration's own, so none flies from the wings.
    this.burstAge += dt
    this.burst.visible = this.burstAge < B.life_s
    if (this.burst.visible) {
      const t = this.burstAge, v = this.velocity, w = this.tumble
      for (let i = 0; i < this.burst.count; i++) {
        const o = this.origin[i % 2], k = i * 5, size = w[k]
        this.v.set(o.x + v[i * 3] * t * (i % 2 ? 1 : -1), o.y + .3 + v[i * 3 + 1] * t - 4.9 * t * t, o.z + v[i * 3 + 2] * t)
        this.q.setFromAxisAngle(this.axis.set(w[k + 1], w[k + 2], w[k + 3]), w[k + 4] * t + i)
        this.burst.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.set(size * .8, size, size * .8)))
      }
      this.burst.instanceMatrix.needsUpdate = true
      ;(this.burst.material as T.MeshBasicMaterial).opacity = 1 - (t / B.life_s) ** 2
    }
    if (rig.fired.includes('finish')) this.lampAge = 0
    this.lampAge += dt
    const glow = this.lampAge < .08 ? this.lampAge / .08 : Math.exp(-(this.lampAge - .08) / .22)
    this.lamps.visible = this.lampAge < .9 && glow > .02
    ;(this.lamps.material as T.MeshBasicMaterial).opacity = this.lamps.visible ? glow : 0
  }

  private place(size: number, always = false) {
    this.flames.visible = size > .02
    if (!this.flames.visible && !always) return
    for (let i = 0; i < E.stacks_per_side * 2; i++) {
      const side = i < E.stacks_per_side ? 1 : -1, n = i % E.stacks_per_side
      const z = E.z_first + (E.z_last - E.z_first) * n / (E.stacks_per_side - 1)
      this.v.set(side * (E.x + .07), E.y + levelLift - .01, z + .06)
      this.q.setFromEuler(new T.Euler(0, side * .5, 0))
      const flicker = .75 + .25 * Math.sin(this.time * 61 + i * 2.1)
      this.m.compose(this.v, this.q, this.s.set(size * flicker, size * flicker, size * flicker * 1.4))
      this.flames.setMatrixAt(i, this.m)
    }
    this.flames.instanceMatrix.needsUpdate = true
  }
}
