import * as T from 'three'
import { Contacts } from '../../cast-kit'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { lampField } from '../../lamp-field'
import { parkedMassey } from '../../parked-massey'
import { blade } from '../../plough-blade'
import type { FieldContext } from '../../field'
import { Lights } from './lights'
import { onValley, smooth, valleyWay, type Homeward, type Part } from './route'

// The small things beside the road on the long way through the valley. Between
// the farms somebody has set up lanterns of snowballs with a candle inside,
// and they light one after another as he comes. A ewe lifts her head and
// watches the car go by. The plough has done its day's work and stands with its
// lamps on. No sound, no sign, and nothing he has to do about any of it.

const lampWarm = 0xffc27a, farWarm = 0xffa850
const lot = (n: number) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s) }

/** Stations of the lanterns, and metres to the right of the middle of the road. */
export const rows: readonly (readonly [station: number, right: number])[] = [
  ...[0, 1, 2, 3, 4].map(i => [4742 + 9 * i, 5.7 + .35 * lot(i)] as const),
  ...[0, 1, 2].flatMap(i => [[5316 + 11 * i, -5.7 - .3 * lot(i + 9)], [5316 + 11 * i, 5.7 + .3 * lot(i + 14)]] as const),
]
/** Metres before the car a lantern lights. */
const ahead = 58
/** name of the coat, station, metres to the right, which way she stands against the road, her size, and whether she lies. */
export const ewes = [
  { coat: 'white', station: 4612, right: 7.4, turn: 2.5, size: 1.06, lies: false }, { coat: 'grey', station: 4617, right: 10.2, turn: 1.2, size: .98, lies: true },
  { coat: 'badger', station: 5478, right: 7.2, turn: 2.3, size: 1.05, lies: false }, { coat: 'white', station: 5482.5, right: 8.8, turn: 2.9, size: .72, lies: false },
] as const
export const plough = { station: 5182, right: 9.6, turn: -2.25 } as const
/** Her lamps, off src/tractor.ts, and her front axle. */
const lamp = [.592, 1.164, -2.115] as const, axle = -1.43, rear = 1.18

const spot = (station: number, right: number) => { const s = onValley(station), { x, z, yaw } = valleyWay.at(s); return { s, x: x + Math.cos(yaw) * right, z: z + Math.sin(yaw) * right, yaw } }

/** Snowballs in rings, one on the other, with room between them for the light. */
function snowballs() {
  const round = new T.IcosahedronGeometry(1, 2), at = round.getAttribute('position'), n = at.count
  const position: number[] = [], normal: number[] = [], colour: number[] = [], warm: number[] = [], v = new T.Vector3(), core = new T.Vector3(0, .36, 0), to = new T.Vector3()
  const put = (x: number, y: number, z: number, r: number, k: number) => {
    const tone = .93 + .07 * lot(k), bump = 6 * lot(k + 40)
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(at, i)
      // Made by small hands: no ball is quite round.
      const own = r * (1 + .045 * Math.sin(v.x * 3.1 + bump) + .04 * Math.sin(v.y * 3.7 + v.z * 2.3 + bump * 1.7))
      const px = x + v.x * own, py = y + v.y * own * .95, pz = z + v.z * own
      position.push(px, py, pz); normal.push(v.x, v.y, v.z)
      const low = .74 + .26 * smooth(py, -.02, .16)
      colour.push(.86 * tone * low, .91 * tone * low, tone * low)
      // The candle shines on what looks inward and round the shoulders of each ball, and a little through the snow.
      to.set(core.x - px, core.y - py, core.z - pz).normalize()
      warm.push(.05 * (1 - smooth(py, .5, 1.15)) + smooth(v.dot(to), -.5, .6))
    }
  }
  // What burns inside: seen between the balls, never the snow behind them.
  const heart = new T.ConeGeometry(.41, .98, 14, 1, true).toNonIndexed(), h = heart.getAttribute('position'), lean = heart.getAttribute('normal')
  for (let i = 0; i < h.count; i++) {
    position.push(h.getX(i), h.getY(i) + .47, h.getZ(i)); normal.push(lean.getX(i), lean.getY(i), lean.getZ(i))
    colour.push(.3, .3, .32); warm.push(.62 + .38 * smooth(-h.getY(i), -.4, .3))
  }
  heart.dispose()
  let k = 0;
  [[.46, 11], [.39, 9], [.31, 7], [.22, 5], [.12, 3], [0, 1]].forEach(([wide, many], ring) => {
    for (let i = 0; i < many; i++, k++) { const a = (i + .5 * (ring % 2) + .12 * lot(k + 7)) / many * Math.PI * 2; put(Math.sin(a) * wide, .1 + .19 * ring, Math.cos(a) * wide, .118 + .014 * lot(k + 21), k) }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  g.setAttribute('warm', new T.Float32BufferAttribute(warm, 1))
  round.dispose()
  return g
}
function candlelit() {
  const material = new T.MeshLambertMaterial({ name: 'Heim fyrir jól · snjólukt', vertexColors: true, emissive: 0x3c485c })
  material.customProgramCacheKey = () => 'jol-snow-lantern'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float warm, lit;\nvarying float candle;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncandle = warm * lit;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float candle;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.,.46,.16),vec3(1.,.66,.30),candle) * candle * 1.15;')
      // His lamps would burn them white. The eye would not: the candle stays the brightest thing in the snow.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse /= 1. + 3. * max(reflectedLight.directDiffuse.r,max(reflectedLight.directDiffuse.g,reflectedLight.directDiffuse.b));')
  }
  return material
}

export class Wayside {
  readonly root = new T.Group()
  private readonly lanterns: { s: number, x: number, y: number, z: number, i: number, since: number, power: number }[] = []
  private readonly snow: T.InstancedMesh<T.BufferGeometry, T.MeshLambertMaterial>
  private readonly lit: T.InstancedBufferAttribute
  private readonly glows = new Lights(2 * rows.length + 2, 'Heim fyrir jól · ljós við veginn')
  private readonly herd?: Herd<Beast>
  private readonly shades = new Contacts(ewes.length + 5)
  private readonly at = ewes.map(e => spot(e.station, e.right))
  /** Between the two lamps of the parked plough, and which way they look. */
  private readonly lamps = { at: new T.Vector3(), look: { x: 0, z: 0 }, above: 0 }
  private readonly eyes: T.Vector3[] = [new T.Vector3()]
  private readonly parked = spot(plough.station, plough.right)
  private readonly stand?: T.Group

  constructor(private readonly ctx: FieldContext) {
    const { root, glows, shades } = this, ground = ctx.ground
    root.name = 'Heim fyrir jól · við veginn'

    // ---------- lanterns of snow ----------
    const geometry = snowballs(), m = new T.Matrix4(), turn = new T.Quaternion(), up = new T.Vector3(0, 1, 0), size = new T.Vector3()
    geometry.setAttribute('lit', this.lit = new T.InstancedBufferAttribute(new Float32Array(rows.length), 1).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute)
    const snow = this.snow = new T.InstancedMesh(geometry, candlelit(), rows.length)
    snow.name = 'Heim fyrir jól · snjóluktir'
    snow.receiveShadow = true
    rows.forEach(([station, right], i) => {
      const { s, x, z } = spot(station, right), big = .92 + .2 * lot(i + 60)
      // On a slope the foot is pressed in as far as its lowest ball needs.
      let y = Infinity
      for (let k = 0; k < 6; k++) y = Math.min(y, ground(x + .46 * big * Math.cos(k * 1.047), z + .46 * big * Math.sin(k * 1.047)))
      y -= .035
      snow.setMatrixAt(i, m.compose(new T.Vector3(x, y, z), turn.setFromAxisAngle(up, 6.28 * lot(i + 80)), size.setScalar(big)))
      const first = glows.add('warmth', 0xffa552, .95 * big, .0011, { x, y: y + .42 * big, z }, 0)
      // Far down the road it is a point of light, like a window.
      glows.add('star', farWarm, .34, .0058, { x, y: y + .5 * big, z }, 0, { from: [13, 40] })
      this.lanterns.push({ s, x, y, z, i: first, since: -1, power: 0 })
    })
    snow.computeBoundingSphere()

    // ---------- the plough at rest ----------
    const massey = parkedMassey(true)
    if (massey) {
      const { x, z, yaw } = this.parked, look = yaw + plough.turn, dx = Math.sin(look), dz = -Math.cos(look), stand = new T.Group()
      const front = ground(x - axle * dx, z - axle * dz), back = ground(x - rear * dx, z - rear * dz), left = ground(x + dz, z - dx), right = ground(x - dz, z + dx)
      stand.name = 'Heim fyrir jól · plógurinn'
      const plate = blade(axle)
      // Let down to the snow.
      plate.position.y = -.15
      stand.add(massey, plate)
      stand.position.set(x, (front * rear - back * axle) / (rear - axle) - .02, z)
      stand.rotation.set(Math.atan2(front - back, rear - axle), -look, Math.atan2(right - left, 2), 'YXZ')
      massey.traverse(o => { if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && o.name === 'Lamp glass' && o.material.color.getHex() === 0xcfd3cc) { o.material.emissive.setHex(0xffe0ae); o.material.emissiveIntensity = 1.5 } })
      stand.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = false; o.receiveShadow = true } })
      stand.updateMatrixWorld(true)
      for (const side of [-1, 1]) {
        const p = new T.Vector3(lamp[0] * side, lamp[1], lamp[2]).applyMatrix4(stand.matrixWorld)
        glows.add('star', 0xffd9a4, .42, .0066, p, .8, { face: { x: dx, z: dz } })
      }
      // What they throw on the snow before the blade: the cone every machine has.
      const { at, look: ahead } = this.lamps
      at.set(0, lamp[1], lamp[2]).applyMatrix4(stand.matrixWorld)
      ahead.x = dx
      ahead.z = dz
      this.lamps.above = at.y - ground(at.x, at.z)
      root.add(this.stand = stand);
      // Soft shade under her and under every wheel.
      [[0, 0, 2.5, 3.8], [.99, rear, .9, 1.25], [-.99, rear, .9, 1.25], [.84, axle, .62, .85], [-.84, axle, .62, .85]].forEach(([u, v, wide, long], i) => shades.place(ewes.length + i, x - dz * u - dx * v, z + dx * u - dz * v, -look, wide, long, ground))
    } else for (let i = 0; i < 5; i++) shades.hide(ewes.length + i)

    // ---------- the ewes ----------
    const pack = packOf('sheep')
    if (pack) {
      const herd = this.herd = new Herd<Beast>(pack, new Rig(pack, sheepWay), ewes.length, 'ewes by the road', pack.measure.tall)
      ewes.forEach(({ coat, turn, size, lies }, i) => {
        const { x, z, yaw } = this.at[i], one = new Beast(x, z, Math.PI - yaw + turn, size, .21 + .19 * i)
        one.coat = [...coatRow(sheepCoats[coat]), i === 2 ? 1 : 0]
        one.snow = .3
        one.lie = lies ? 1 : 0
        herd.beasts.push(one)
        shades.place(i, x, z, one.yaw, lies ? .9 : .66, lies ? 1.3 : 1.15, ground)
      })
      herd.root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = false })
      root.add(herd.root)
    } else ewes.forEach((_, i) => shades.hide(i))
    root.add(snow, glows.mesh, shades.mesh)
  }

  /** As it stands for a start further on. */
  from(part: Part, s: number) { for (const l of this.lanterns) { l.since = part === 'valley' && s > l.s - ahead ? 9 : -1; l.power = -1 } }

  /** After the lamp field was cleared for this picture. */
  update(dt: number, way: Homeward, eye: T.Vector3, car: T.Vector3) {
    const s = way.part === 'valley' ? way.s : -1e4, { glows, lit, herd, at } = this
    this.lanterns.forEach((l, i) => {
      if (l.since < 0 && s >= l.s - ahead) l.since = 0
      if (l.since >= 0 && l.since < 9) l.since += dt
      const power = smooth(l.since, 0, .8)
      if (power !== l.power) { l.power = power; lit.setX(i, power); lit.needsUpdate = true; glows.dim(l.i, .85 * power); glows.dim(l.i + 1, .75 * power) }
      if (power > 0 && l.s > s - 26 && l.s < s + 100) lampField.add(l.x, l.y + .55, l.z, 4.6, lampWarm, .8 * power)
    })
    if (this.parked.s > s - 26 && this.parked.s < s + 130) lampField.cone(this.lamps.at, this.lamps.look, lamp[0], this.lamps.above, 'work', this.stand ? .6 : 0)
    if (!herd) return
    let near = false
    herd.beasts.forEach((b, i) => {
      const to = at[i].s - s, sees = to < 60 && to > -14
      if (to < 260 && to > -40) near = true
      b.graze = ewes[i].lies || sees ? 0 : 1
      b.look = b.perk = sees ? 1 : 0
      b.chew = ewes[i].lies || !sees ? 1 : 0
      b.lookX = car.x; b.lookY = car.y + 1; b.lookZ = car.z
      const wink = (b.time + 5 * b.seed) % 3.6
      b.blink = wink < .16 ? Math.sin(Math.PI * wink / .16) : 0
    })
    this.eyes[0].copy(eye)
    if (near) herd.update(dt, this.eyes, this.ctx.ground)
    else herd.root.visible = false
  }

  dispose() {
    this.herd?.dispose()
    // The tractor, the snow and the shades stay in the scene: the stage gives them back.
    this.glows.dispose()
  }
}
