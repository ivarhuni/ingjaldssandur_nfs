import * as T from 'three'
import { Company, type Act, type CastId } from '../../cutscene-cast'
import type { GlowLights } from '../../glow-lights'
import { lampField } from '../../lamp-field'
import { look, Solid, type V } from '../motokross/solid-kit'
import { many } from './hill'
import { length, lots_, spotAt, type Trail } from './trail'

// The birthday at Sæból: a long table with a white cloth, coloured lanterns on a
// string, and everybody who was told not to start without the cake.

const tau = 2 * Math.PI
/** Where the table stands: metres along, beside the way. */
export const tableAt = { s: length - 5.4, lat: 3.4, high: .76 }
const paints = [0xff5a3c, 0xffc61a, 0x35c2b0, 0xff7fb0, 0x5aa8ff]
// Each of them is glad once, for three seconds, and then they stand there and smile.
const guests: readonly { id: CastId, x: number, z: number, yaw: number, act: Act, late: number }[] = [
  { id: 'arelia', x: 0, z: 1.02, yaw: 0, act: { do: 'clap', t: 0, dur: 3 }, late: .1 },
  { id: 'gummi', x: -1.35, z: .95, yaw: -.35, act: { do: 'cheer', t: 0, dur: 3 }, late: .35 },
  { id: 'gauja', x: 1.35, z: .95, yaw: .35, act: { do: 'clap', t: 0, dur: 3 }, late: 0 },
  { id: 'una', x: -2.25, z: .25, yaw: -1.2, act: { do: 'wave', t: 0, dur: 3, arm: 'R' }, late: .5 },
  { id: 'halli', x: 2.3, z: .2, yaw: 1.2, act: { do: 'clap', t: 0, dur: 3 }, late: .2 },
]

export class Party {
  readonly root = new T.Group()
  readonly at: { x: number, y: number, z: number, yaw: number }
  private readonly people: Company
  private readonly paths = new Map<CastId, ReturnType<Company['path']>>()
  private readonly bulbs: T.Vector3[] = []
  private t = 0
  /** When they began to wave: at once, and again when he comes near. */
  private hailed = 0
  /** Since the cake came down on the table. */
  joy = -1

  constructor(trail: Trail) {
    this.root.name = 'The birthday at Sæból'
    const p = spotAt(tableAt.s, tableAt.lat), ground = (x: number, z: number) => trail.ground(x, z), y = ground(p.x, p.z)
    // The table lies along the way, everybody sits behind it and looks at whoever comes.
    const yaw = Math.atan2(p.fx, -p.fz)
    this.at = { x: p.x, y, z: p.z, yaw }
    const place = new T.Matrix4().makeRotationY(-yaw + Math.PI / 2).setPosition(p.x, y, p.z)
    this.root.add(many('The table', table().geometry(), [place]))
    // The left one stands farther out: on the last page the medal would sit on it like a sweet on a stick.
    const poles: V[] = [[-3.4, 2.75, 1.5], [3.4, 2.75, 1.5], [-6.2, 3.1, -1.5], [8.4, 3.1, -1.5]], s = new Solid(), wire = look(0x14161a, .7), wood = look(0x7a5a3c, .85)
    for (const [x, h, z] of poles) { s.tube(wood, [[x, -.4, z], [x, h, z]], .035, { sides: 8 }); s.tube(wood, [[x - .16, 0, z], [x, .5, z]], .02, { sides: 6 }); s.tube(wood, [[x + .16, 0, z], [x, .5, z]], .02, { sides: 6 }) }
    const strings: [V, V, number][] = [[poles[0], poles[1], 9], [poles[2], poles[0], 6], [poles[3], poles[1], 8], [poles[0], poles[3], 0], [poles[1], poles[2], 0]], bulbs: T.Matrix4[] = []
    for (const [a, b, n] of strings) {
      const on = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - .42 * Math.sin(t * Math.PI), a[2] + (b[2] - a[2]) * t]
      s.tube(wire, Array.from({ length: 13 }, (_, i) => on(i / 12)), .0055, { sides: 4, steps: 24, caps: false })
      for (let i = 0; i < n; i++) { const q = on((i + .5) / n), v = new T.Vector3(q[0], q[1] - .16, q[2]).applyMatrix4(place); this.bulbs.push(v); bulbs.push(new T.Matrix4().makeTranslation(v.x, v.y, v.z)) }
      // Little flags between the lanterns.
      if (n) for (let i = 0; i <= n * 3; i++) { const q = on((i + .25) / (n * 3 + .5)), c = look(paints[i % 5], .8); s.grid(c, 1, 1, (u, v) => [q[0] + (b[0] - a[0]) / 7 * .16 * (u - .5) * (1 - v), q[1] - .15 * v, q[2] + (b[2] - a[2]) / 7 * .30 * (u - .5) * (1 - v)]); s.grid(c, 1, 1, (u, v) => [q[0] - (b[0] - a[0]) / 7 * .16 * (u - .5) * (1 - v), q[1] - .15 * v, q[2] - (b[2] - a[2]) / 7 * .30 * (u - .5) * (1 - v) + .002]) }
    }
    this.root.add(many('Poles and strings', s.geometry(), [place]))
    // Paper lanterns, ribbed.
    const ball = new T.SphereGeometry(.13, 20, 24), at = ball.attributes.position
    for (let i = 0; i < at.count; i++) { const h = at.getY(i), r = 1 + .035 * Math.cos(h * 150); at.setX(i, at.getX(i) * r); at.setZ(i, at.getZ(i) * r); at.setY(i, h * .92) }
    const lanterns = new T.InstancedMesh(ball, new T.MeshStandardMaterial({ name: 'Paper lanterns', roughness: .9, emissive: 0xffffff, emissiveIntensity: .0 }), bulbs.length)
    lanterns.material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*diffuseColor.rgb*(1.1 + 1.6*pow(abs(dot(normalize(vNormal),normalize(vViewPosition))),1.5));') }
    lanterns.material.customProgramCacheKey = () => 'paper lanterns'
    bulbs.forEach((b, i) => { lanterns.setMatrixAt(i, b); lanterns.setColorAt(i, new T.Color(paints[i % 5])) })
    lanterns.name = 'Paper lanterns'; lanterns.computeBoundingSphere()
    this.root.add(lanterns)
    this.people = new Company(guests.map(g => g.id), ground)
    this.root.add(this.people.root)
    const c = Math.cos(-yaw + Math.PI / 2), sn = Math.sin(-yaw + Math.PI / 2)
    for (const g of guests) this.paths.set(g.id, this.people.path(g.id, { x: p.x + g.x * c + g.z * sn, z: p.z - g.x * sn + g.z * c, yaw: -yaw + Math.PI / 2 + Math.PI + g.yaw }))
    this.update(0)
  }
  /** Where the cake belongs. */
  top(out: T.Vector3) { return out.set(this.at.x, this.at.y + tableAt.high + .012, this.at.z) }

  /** He is near: each of them waves once more. */
  hail() { this.hailed = this.t }
  update(dt: number, glow?: GlowLights, seen = true) {
    this.root.visible = seen
    if (!seen) return
    this.t += dt
    if (this.joy >= 0) this.joy += dt
    // Everything counts from the same second, so that no arm and no face jumps when the cake comes down.
    const glad = this.t - this.joy
    for (const g of guests) this.people.play(g.id, this.t, [{ do: 'smile', t: -1 }, { do: 'wave', t: this.hailed + g.late, dur: 3.2 }, ...(this.joy >= 0 ? [{ ...g.act, t: glad + g.late }] : [])], { blocking: this.paths.get(g.id) })
    this.bulbs.forEach((b, i) => { if (i % 3 === 0) lampField.add(b.x, b.y - .3, b.z, 7, paints[i % 5], 1.5); if (i % 2 === 0) glow?.add(b.x, b.y, b.z, 1.2, paints[i % 5], .4, false) })
    lampField.add(this.at.x, this.at.y + 2.2, this.at.z, 11, 0xffc98a, 3.2)
  }
}

function table() {
  const s = new Solid(), linen = look(0xfbf7ee, .85), wood = look(0x9a7347, .8), glass = look(0xbfe0ea, .08), china = look(0xf7f7f4, .25), blue = look(0x2f6fb5, .3), h = tableAt.high, lot = lots_(12)
  s.block(wood, [0, h - .035, 0], [3.5, .05, .92], .1)
  for (const x of [-1.45, 1.45]) for (const z of [-1, 1]) s.tube(wood, [[x - .12, -.2, z * .38], [x + .10, h - .05, z * .22]], .028, { sides: 7 })
  // The cloth falls over the edge in folds.
  const fold = (t: number) => .022 * Math.sin(t * 31) + .012 * Math.sin(t * 53 + 1)
  s.grid(linen, 30, 6, (u, v) => [(u - .5) * 3.56, h + .002, (.5 - v) * .96])
  for (const z of [-1, 1]) s.sheet(linen, 90, 6, (u, v) => { const x = (z > 0 ? u - .5 : .5 - u) * 3.56; return [x, h + .003 - .34 * v, z * (.482 + (.01 + fold(x)) * v)] }, .003)
  for (const x of [-1, 1]) s.sheet(linen, 26, 6, (u, v) => { const z = (x > 0 ? .5 - u : u - .5) * .96; return [x * (1.782 + (.01 + fold(z * 2)) * v), h + .003 - .34 * v, z] }, .003)
  // An empty stand where the cake belongs.
  s.loft(look(0xd9b45a, .22, .9), [[h + .002, .29, .29], [h + .008, .30, .30], [h + .010, .001, .001]], { sides: 40 })
  // Plates, glasses, a jug of lemonade, a bowl of kleinur.
  for (const [i, x] of [-1.4, -.78, .78, 1.4].entries()) {
    s.loft(china, [[h + .004, .055, .055, x, .26], [h + .012, .105, .105, x, .26], [h + .020, .122, .122, x, .26]], { sides: 26 }); s.loft(china, [[h + .010, .001, .001, x, .26], [h + .0101, .10, .10, x, .26]], { sides: 22, rows: 1 })
    s.loft(glass, [[h + .004, .030, .030, x + .17, .10], [h + .12, .036, .036, x + .17, .10]], { sides: 14, rows: 1, cap: true }); s.loft(look([0xffd257, 0xff7d9b, 0xffd257, 0x9be36c][i], .2), [[h + .008, .028, .028, x + .17, .10], [h + .092, .0345, .0345, x + .17, .10]], { sides: 14, rows: 1, cap: true })
  }
  s.loft(blue, [[h, .07, .07, -1.1, -.18], [h + .10, .095, .095, -1.1, -.18], [h + .20, .062, .062, -1.1, -.18], [h + .25, .075, .075, -1.1, -.18]], { sides: 20 }); s.tube(blue, [[-1.02, h + .22, -.18], [-.94, h + .18, -.18], [-1.01, h + .07, -.18]], .011, { sides: 7 })
  s.loft(wood, [[h, .10, .10, 1.1, -.16], [h + .07, .17, .17, 1.1, -.16]], { sides: 22 })
  for (let i = 0; i < 16; i++) { const a = lot() * tau, r = .12 * Math.sqrt(lot()), y = h + .05 + .05 * lot(), x = 1.1 + Math.cos(a) * r, z = -.16 + Math.sin(a) * r, t = lot() * 6; s.tube(look(0xb8752f, .7), [[x - .05 * Math.cos(t), y, z - .05 * Math.sin(t)], [x + .015 * Math.sin(t), y + .02, z - .015 * Math.cos(t)], [x + .05 * Math.cos(t), y, z + .05 * Math.sin(t)]], .014, { sides: 6, steps: 6 }) }
  return s
}
