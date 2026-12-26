import * as T from 'three'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { clamp, mix, soft, window_ } from './layout'

// Two of the sheep look in at the window: first the ears, then the eyes, then two noses on the glass and
// a round breath on it for each. They stand on a bank of earth nobody sees, and never while a machine goes.

// Both at the far end of it: there every lens of beat 3 has them in its picture.
export const places = [window_.z - .08, window_.z + .56] as const
const deep = 2
export class Faces {
  /** In the frame of the house: only the breath on the glass. The two themselves stand in the valley. */
  readonly root = new T.Group()
  /** 0 nobody, 1 noses on the glass. */
  up = 0
  /** They turn to each other, 0 to 1; and bleat. */
  turned = 0
  bleat = 0
  private now = 0
  private clock = 0
  private readonly herd?: Herd
  private readonly breath: T.Mesh<T.CircleGeometry, T.ShaderMaterial>[] = []
  private readonly eye = new T.Vector3()
  private readonly v = new T.Vector3()
  constructor() {
    const pack = packOf('sheep')
    if (pack) {
      const herd = this.herd = new Herd(pack, new Rig(pack, sheepWay), 2, 'at the window', pack.measure.tall)
      for (const [i, coat] of (['white', 'black'] as const).entries()) { const b = new Beast(0, 0, 0, 1.06, .2 + i * .43); b.coat = [...coatRow(sheepCoats[coat]), i ? 1 : 0]; b.big = 1.12; herd.beasts.push(b) }
      herd.root.visible = false; this.head = pack.bone('head')
    }
    for (const z of places) {
      const m = new T.Mesh(new T.CircleGeometry(.11, 24).rotateY(Math.PI / 2), new T.ShaderMaterial({ name: 'Moka · breath', transparent: true, depthWrite: false, uniforms: { much: { value: 0 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 vAt; uniform float much; void main() { gl_FragColor = vec4(.90,.95,1.,(1. - smoothstep(.35,1.,length(vAt)))*much*.36); }' }))
      m.name = 'Moka · breath'; m.position.set(-4.795, window_.sill + .30, z); m.renderOrder = 9501; m.visible = false
      this.breath.push(m); this.root.add(m)
    }
  }
  update(dt: number) {
    const { herd } = this
    this.clock += dt
    this.now += clamp(this.up - this.now, -dt * 1.6, dt * 1.6)
    const on = this.now > .004
    this.breath.forEach((m, i) => { m.visible = on; m.material.uniforms.much.value = soft(this.now * 3 - 2) * (.45 + .55 * Math.sin(this.clock * 1.9 + i * 2.1) ** 2); m.scale.setScalar(.7 + .5 * soft(this.now * 2 - 1)) })
    if (!herd) return
    const house = this.root.parent?.parent
    if (house && !herd.root.parent) house.parent!.add(herd.root)
    herd.root.visible = on
    if (!on || !house) return
    const e = house.matrixWorld.elements, yaw = Math.atan2(e[8], e[10])
    herd.beasts.forEach((b, i) => {
      const x = -5.62, z = places[i] + (i ? .05 : -.05), other = places[1 - i], late = clamp(this.now * 1.35 - i * .3)
      this.v.set(x, 0, z).applyMatrix4(house.matrixWorld)
      b.x = this.v.x; b.z = this.v.z; b.yaw = yaw + Math.PI / 2
      b.look = 1
      const t = soft(this.turned)
      this.v.set(mix(-1.4, -5.0, t), mix(.9, 1.15, t), mix(9.4, other, t)).applyMatrix4(house.matrixWorld)
      b.lookX = this.v.x; b.lookY = this.v.y; b.lookZ = this.v.z
      b.chew = this.turned > .1 ? 0 : 1; b.perk = this.turned
      const w = (this.clock + i * 1.7) % 2.9; b.blink = w < .15 ? Math.sin(Math.PI * w / .15) : 0
      // The rig measures the ground only for one that has gone somewhere: they are lifted off a floor far below.
      b.air = deep + mix(-.75, .40, late * late * (3 - 2 * late)) + .015 * Math.sin(this.clock * 2.3 + i) + .03 * this.bleat * Math.sin(this.clock * 14)
    })
    this.eye.set(-1, 1.5, 5).applyMatrix4(house.matrixWorld)
    herd.update(dt, [this.eye], () => e[13] - deep, true)
    // Each breathes on the glass where its nose is.
    this.v.set(...packOf('sheep')!.measure.muzzle as [number, number, number])
    this.breath.forEach((m, i) => { herd.bone(i, this.head, this.bone); this.at.copy(this.v).applyMatrix4(this.bone).applyMatrix4(this.back.copy(house.matrixWorld).invert()); m.position.y = this.at.y - .02; m.position.z = this.at.z; m.material.uniforms.much.value *= 1 - soft(this.turned * 2) })
  }
  /** Where the nose of one is, in metres of the house. */
  readonly at = new T.Vector3()
  private readonly bone = new T.Matrix4()
  private readonly back = new T.Matrix4()
  private head = 0
  dispose() { this.herd?.root.removeFromParent(); this.herd?.dispose(); for (const m of this.breath) { m.geometry.dispose(); m.material.dispose() } }
}
