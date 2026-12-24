import * as T from 'three'
import { Company, type CastId } from '../../cutscene-cast'
import { look, Solid, type V } from '../motokross/solid-kit'
import { many } from './hill'
import { lots_, spotAt, type Trail } from './trail'

// Where the cake was made: a red shelter at the edge of the mountain with a lamp
// in the window, a table still white with flour, and mamma with the whisk in her
// hand. She waves once, as they drive off.

const at = { s: 30, lat: -7.4 }
const paints = [0xff5a3c, 0xffc61a, 0x35c2b0, 0xff7fb0, 0x5aa8ff]
const people: readonly { id: CastId, x: number, z: number, turn: number }[] = [{ id: 'eyrun', x: 2.9, z: 1.7, turn: -.2 }, { id: 'betty', x: 4.1, z: 1.0, turn: -.5 }]

export class Departure {
  readonly root = new T.Group()
  private readonly cast: Company
  private readonly paths = new Map<CastId, ReturnType<Company['path']>>()
  private t = 0
  /** When they drove off. */
  private off = -1
  constructor(trail: Trail) {
    this.root.name = 'Where the cake was made'
    const p = spotAt(at.s, at.lat), q = spotAt(at.s - 9, 0), yaw = Math.atan2(q.x - p.x, q.z - p.z) + .25, ground = (x: number, z: number) => trail.ground(x, z)
    let y = Infinity
    for (const [x, z] of [[-1.7, -1.3], [1.7, -1.3], [-1.7, 1.3], [1.7, 1.3]]) y = Math.min(y, ground(p.x + x * Math.cos(yaw) + z * Math.sin(yaw), p.z - x * Math.sin(yaw) + z * Math.cos(yaw)))
    const place = new T.Matrix4().makeRotationY(yaw).setPosition(p.x, y + .12, p.z)
    this.root.add(many('A shelter on the mountain', hut(), [place]))
    const pane = new T.Mesh(new T.PlaneGeometry(.62, .56), new T.MeshBasicMaterial({ name: 'Lamp in the window', color: new T.Color(3.2, 1.9, .75) }))
    pane.name = 'Lamp in the window'; pane.matrixAutoUpdate = false; pane.matrix.copy(place).multiply(new T.Matrix4().makeTranslation(-.78, 1.42, 1.318))
    this.root.add(pane)
    this.cast = new Company(people.map(c => c.id), ground)
    this.root.add(this.cast.root)
    for (const c of people) this.paths.set(c.id, this.cast.path(c.id, { x: p.x + c.x * Math.cos(yaw) + c.z * Math.sin(yaw), z: p.z - c.x * Math.sin(yaw) + c.z * Math.cos(yaw), yaw: yaw + c.turn }))
    this.update(0, 0)
  }
  update(dt: number, s: number) {
    this.root.visible = s < 260
    if (!this.root.visible) return
    this.t += dt
    if (this.off < 0 && s > at.s - 11) this.off = this.t
    people.forEach((c, i) => this.cast.play(c.id, this.t, [{ do: 'smile', t: -1 }, ...(this.off >= 0 ? [{ do: 'wave', t: this.off + i * .5, dur: 3.2, arm: i ? 'L' : 'R' } as const] : [])], { blocking: this.paths.get(c.id) }))
  }
}

function hut() {
  const s = new Solid(), red = look(0xc9281e, .55), roof = look(0x3d434a, .5, .2), white = look(0xf3efe4, .7), wood = look(0x8f6a42, .85), stone = look(0x6b665d, .95), iron = look(0x1d1f22, .5, .6), wide = 1.7, deep = 1.3, tall = 2.0, top = 3.0, lot = lots_(19)
  const wave = (t: number) => .012 * Math.sin(t * 70)
  // Corrugated iron, all the way round. The gables face the way.
  for (const z of [-1, 1]) s.sheet(red, 96, 6, (u, v) => { const x = (z > 0 ? u - .5 : .5 - u) * 2 * wide, high = tall + (top - tall) * (1 - Math.abs(x) / wide); return [x, high * (1 - v), z * (deep + wave(x))] }, .006)
  for (const x of [-1, 1]) s.sheet(red, 74, 2, (u, v) => { const z = (x > 0 ? .5 - u : u - .5) * 2 * deep; return [x * (wide + wave(z)), tall * (1 - v), z] }, .006)
  for (const x of [-1, 1]) s.sheet(roof, 80, 3, (u, v) => { const z = (x > 0 ? .5 - u : u - .5) * 2 * (deep + .18), k = v * 1.10; return [x * wide * k, top + .03 - (top - tall) * k + wave(z), z] }, .008)
  s.tube(white, [[-wide * 1.10, tall - .07, deep + .19], [0, top + .05, deep + .19], [wide * 1.10, tall - .07, deep + .19]], .035, { sides: 4, steps: 2 })
  for (const x of [-1, 1]) s.block(white, [x * wide, tall / 2, deep], [.10, tall, .06], .1)
  // Door, window, a pipe for the stove, and stones on ropes against the wind.
  s.block(white, [.62, .98, deep + .02], [.98, 2.0, .05], .05); s.block(look(0x2a6b8a, .6), [.62, .97, deep + .045], [.82, 1.86, .05], .05); s.ball(look(0xd2a24a, .3, .9), [.93, .95, deep + .09], [.03, .03, .03], 9, 7)
  for (const [x, y, w, h] of [[-.78, 1.72, .74, .05], [-.78, 1.12, .74, .05], [-1.12, 1.42, .05, .64], [-.44, 1.42, .05, .64], [-.78, 1.42, .03, .58], [-.78, 1.42, .62, .03]] as const) s.block(white, [x, y, deep + .04], [w, h, .06], .1)
  s.tube(iron, [[-.9, 2.3, -.5], [-.9, 3.35, -.5]], .075, { sides: 12 }); s.loft(iron, [[3.36, .13, .13, -.9, -.5], [3.46, .02, .02, -.9, -.5]], { sides: 12, cap: true })
  for (const z of [-.7, .75]) { s.tube(iron, [[-wide - .22, .35, z], [-wide * 1.08, tall - .02, z], [0, top + .06, z], [wide * 1.08, tall - .02, z], [wide + .22, .35, z]], .012, { sides: 5, steps: 4 }); for (const x of [-1, 1]) s.ball(stone, [x * (wide + .24), .20, z], [.17, .20, .19], 9, 7) }
  // The kitchen stands outside today.
  const h = .80, z0 = 2.35, x0 = 3.6
  s.block(wood, [x0, h - .03, z0], [1.9, .05, .74], .1)
  for (const x of [-.8, .8]) for (const z of [-.28, .28]) s.tube(wood, [[x0 + x, -.3, z0 + z], [x0 + x, h - .04, z0 + z]], .032, { sides: 7 })
  s.loft(look(0x2f6fb5, .3), [[h, .09, .09, x0 - .45, z0], [h + .06, .17, .17, x0 - .45, z0], [h + .15, .205, .205, x0 - .45, z0]], { sides: 26 }); s.loft(look(0xffe9b0, .5), [[h + .11, .18, .18, x0 - .45, z0], [h + .128, .001, .001, x0 - .45, z0]], { sides: 22 })
  s.tube(wood, [[x0 - .40, h + .12, z0 + .02], [x0 - .22, h + .36, z0 + .10]], .012, { sides: 6 })
  s.loft(white, [[h, .12, .09, x0 + .15, z0 - .08], [h + .26, .13, .10, x0 + .15, z0 - .08], [h + .33, .09, .03, x0 + .15, z0 - .08]], { sides: 14, square: .7, cap: true })
  s.loft(look(0xd8231f, .4), [[h, .06, .06, x0 + .48, z0], [h + .15, .065, .065, x0 + .48, z0], [h + .21, .045, .045, x0 + .48, z0]], { sides: 16, cap: true })
  for (let i = 0; i < 7; i++) s.ball(look(0xf4e6cf, .5), [x0 + .66 + .075 * (i % 3), h + .035, z0 + .16 - .075 * Math.floor(i / 3)], [.028, .036, .028], 9, 7)
  for (let i = 0; i < 26; i++) { const a = lot() * 6.283, r = .30 * Math.sqrt(lot()); s.ball(white, [x0 - .02 + Math.cos(a) * r, h + .004, z0 + .10 + Math.sin(a) * r * .8], [.02 + .03 * lot(), .003, .02 + .02 * lot()], 7, 3) }
  // Flags from the gable to a pole.
  const pole: V = [5.6, 2.9, 2.6]
  s.tube(wood, [[pole[0], -.4, pole[2]], pole], .035, { sides: 8 })
  const on = (t: number): V => [pole[0] * t, top + (pole[1] - top) * t - .5 * Math.sin(Math.PI * t), deep + .2 + (pole[2] - deep - .2) * t]
  s.tube(iron, Array.from({ length: 15 }, (_, i) => on(i / 14)), .006, { sides: 4, steps: 28, caps: false })
  for (let i = 0; i < 17; i++) { const q = on((i + .6) / 17.6), c = look(paints[i % 5], .8); for (const back of [0, 1]) s.grid(c, 1, 1, (u, v) => [q[0] + (back ? -1 : 1) * .19 * (u - .5) * (1 - v), q[1] - .24 * v, q[2] + (back ? .002 : 0) + .05 * (u - .5) * (1 - v)]) }
  return s.geometry()
}
