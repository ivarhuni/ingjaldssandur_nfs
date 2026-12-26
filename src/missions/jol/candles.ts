import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { yardName } from '../../brekka-yard'
import { parcel } from '../../christmas-world-sites'
import { plotName } from '../../farm-footing'
import { FarmKit, type Frame } from '../../farm-kit'
import { farmSurfaces, nightFill } from '../../farm-surface'
import { farmsModelled } from '../../farm-stand'
import { activeGraphics } from '../../graphics'
import { lampField } from '../../lamp-field'
import { candleOn, shelterSite } from '../../sandsheidi'
import type { FieldBales } from '../../field-bales'
import type { FieldContext } from '../../field'
import { Lights } from './lights'
import { Roofs } from './roofs'
import { cues, evenly, smooth, valleyWay, type Homeward, type Part } from './route'

// Seven candles in a window. The valley is dark when he comes down into it,
// and farm after farm lights its windows, his own last. Far away a window is
// one point of light. At Guðnabúð and at Brekka it is the true thing: a dark
// bar, white candles, lit from the middle outward. No window makes a sound,
// and nothing flickers.

const warm = 0xffd9a0, lampWarm = 0xffc27a
/** A window far down the valley: amber also after the night has made it glow. */
const farWarm = 0xffa850
/** The lamps of the yards, the head and what it throws on the snow. */
const yardLamp = 0xffbd72, yardWarm = 0xffdfb4
/** Left to right along the bar: where each candle stands, how high, and how long after the middle one it lights. */
const arch = Array.from({ length: 7 }, (_, i) => { const a = Math.abs(i - 3); return { x: (i - 3) * .066, y: .16 - .11 * (a / 3) ** 1.6, after: a * .12 } })
const rise = .25, farPower = .55

/** A window: middle of the pane, its height, and the way it faces, in metres of the house. */
type Pane = readonly [x: number, y: number, z: number, h: number, nx: number, nz: number]
const row = (x: number, y: number, h: number, nx: number, zs: readonly number[]): Pane[] => zs.map(z => [x, y, z, h, nx, 0])
const end = (z: number, y: number, h: number, nz: number, xs: readonly number[]): Pane[] => xs.map(x => [x, y, z, h, 0, nz])
// Read off the models in public/farms.
const farms = {
  saebol: [...row(-5.18, 1.64, 1.26, -1, [-8.54, -1.71, 1.71, 5.12, 8.54]), ...row(5.18, 1.76, 1.39, 1, [2.04, 4.28, 6.56, 8.77]), ...end(-10.18, 1.73, 1.03, -1, [-1.81]), ...end(10.18, 1.89, .45, 1, [-.36]), ...row(8.74, 1.28, 1.37, 1, [-5.7, -1.2])],
  astun: [...row(-4.5, 2.03, 1.39, -1, [-4.36, .77, 3.74]), ...end(-5.7, 2.03, 1.39, -1, [-1.86, 2]), ...end(-5.7, 4.25, 1.08, -1, [0]), ...end(5.7, 2.03, 1.39, 1, [-2, 1.86]), ...end(5.7, 4.25, 1.08, 1, [0]), ...row(4.5, 2.03, 1.39, 1, [-3.55, .38, 3.73])],
  hraun: [...row(-3.25, 2.75, 1.39, -1, [.78, 4.83]), ...row(-5.75, 2.75, 1.39, -1, [-5.84]), ...end(-7.3, 2.75, 1.39, -1, [-4.14, -1.5, 1.92, 4.25]), ...end(7.3, 2.75, 1.39, 1, [-.87, 3.3]), ...row(5.75, 2.75, 1.39, 1, [-5.89, -4.31, -1.29, 1.86, 5.37])],
} satisfies Record<string, Pane[]>
/** The order the valley lights in: how many windows, how long between them, and where the yard lamp stands. */
const order = [
  { name: 'saebol', at: 'saebol', windows: 5, gap: .3, lamp: [-9.4, -9] },
  { name: 'astun', at: 'astun', windows: 4, gap: .3, lamp: [7.2, 9.4] },
  { name: 'hraun', at: 'hraun', windows: 6, gap: .36, lamp: [-10.8, -8.4] },
] as const
// Brekka, in the order he sees them light while he rolls into the yard with the whole house before him: the gable
// first, then along the wall with the door, upstairs and downstairs. The one beside the door is last, as he stops.
const long = (y: number, z: number): Pane => [3.46, y, z, 1.22, 1, 0], gable = (x: number, y: number): Pane => [x, y, 6.71, 1.22, 0, 1]
const home: readonly Pane[] = [
  gable(-1.78, 4.1), gable(1.78, 4.1), gable(-1.78, 1.48), gable(1.78, 1.48),
  long(4.1, 1.77), long(4.1, -.14), long(4.1, -2.72), long(4.1, -4.62), long(1.48, -4.62), long(1.48, 1.77), long(1.48, -.14), long(1.48, -2.72),
]

interface Window { first: number, count: number, x: number, y: number, z: number, nx: number, nz: number, since: number, start: number, low: boolean }
interface Farm { cue: number, points: { i: number, after: number }[], since: number, lamp: number, glow: number, answered: boolean }

const away = new Set(['Vorblóm · Icelandic flag', 'Pasture · field banks'])
/** The yard lamp on the walls round it, and how much of the sky and the snow they see when the house is lit. */
const onWalls = 2.2, bounce = () => activeGraphics().shader === 'high' ? 1.5 : .7
const white = new T.Vector3(1, 1, 1)
/** Every room and lamp of the valley, dark until he has looked up at the sky. */
class Rooms {
  private readonly nights: { night: { value: number }, was: number }[] = []
  private readonly walls: { lamp: T.Vector4, was: T.Vector4, fill?: { value: T.Vector3 }, had: T.Vector3 }[] = []
  private readonly paints: { material: T.MeshBasicMaterial, was: T.Color }[] = []
  private readonly pools: { colour: T.BufferAttribute, was: Float32Array }[] = []
  private readonly yards: { glow: { value: number }, was: number }[] = []
  private readonly marks: { make: T.BufferAttribute, was: Uint8Array }[] = []
  private readonly hidden: T.Object3D[] = []
  private readonly dims: { color: T.Color, was: T.Color }[] = []
  private readonly bales: FieldBales[] = []
  constructor(scene: T.Object3D | null, keep: T.Vector3) {
    const seen = new Set<unknown>()
    scene?.traverse(node => {
      // The bales beside the lane are white, and his lamps would make them the brightest things of the evening.
      const bales = node.userData.bales as FieldBales | undefined
      if (bales) { bales.shade(.4); this.bales.push(bales); return }
      if (!(node instanceof T.Mesh)) return
      if (node.name === 'Farm contact shadows') {
        // Lamplight painted on the yards. The lamps that burn tonight throw their own.
        const colour = node.geometry.getAttribute('color') as T.BufferAttribute
        if (colour?.itemSize !== 4 || seen.has(colour)) return
        seen.add(colour)
        const was = (colour.array as Float32Array).slice()
        for (let i = 0; i < colour.count; i++) if (colour.getX(i) > .5) colour.setW(i, 0)
        colour.needsUpdate = true
        this.pools.push({ colour, was })
        return
      }
      if (node.name === plotName) {
        // The same on the ground that was fitted to its house.
        const { lamp } = node.material.uniforms
        this.yards.push({ glow: lamp, was: lamp.value })
        lamp.value = 0
        return
      }
      // Flags are taken in at sunset. The banks between the fields lie under the snow: only their edges cut through it, black.
      if (away.has(node.name)) { const whole = node.parent instanceof T.LOD ? node.parent : node; if (whole.visible) { whole.visible = false; this.hidden.push(whole) } return }
      if (node.parent?.userData.bales) return
      // Below High they are plain ones.
      if (node.name === 'Farms · bales') { const { color } = node.material as T.MeshStandardMaterial; if (color?.isColor) { this.dims.push({ color, was: color.clone() }); color.multiplyScalar(.4) } return }
      if (node.parent?.userData.model === 'brekka') this.nobodyOut(node.geometry, seen)
      if (node.name === yardName) {
        // And the one under Brekka's own lamp, orange on the snow.
        const { glow } = node.material.uniforms
        this.yards.push({ glow, was: glow.value })
        glow.value = 0
        return
      }
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (seen.has(material)) continue
        seen.add(material)
        const farm = material?.userData?.farm as { farmNight: { value: number }, farmLamp?: { value: T.Vector4 }, farmFill?: { value: T.Vector3 } } | undefined
        if (farm?.farmNight && !seen.has(farm.farmNight)) {
          seen.add(farm.farmNight)
          this.nights.push({ night: farm.farmNight, was: farm.farmNight.value })
          const lamp = farm.farmLamp?.value
          // One lamp burns on a wall tonight, the one in this yard. It reaches thirty metres: no other farm.
          if (lamp) { this.walls.push({ lamp, was: lamp.clone(), fill: farm.farmFill, had: new T.Vector3().copy(farm.farmFill?.value ?? white) }); lamp.set(keep.x, keep.y, keep.z, onWalls) }
        }
        if (['Farms · pane', 'Farms · archLight', 'Farms · halo'].includes(node.name) && material instanceof T.MeshBasicMaterial) this.paints.push({ material, was: material.color.clone() })
      }
    })
  }
  /** Two rooms at Brekka are dark every other night. Tonight somebody is in all of them. */
  private nobodyOut(geometry: T.BufferGeometry, seen: Set<unknown>) {
    const at = geometry.getAttribute('position'), make = geometry.getAttribute('make') as T.BufferAttribute | undefined, glass = farmSurfaces.indexOf('glass')
    if (!make || seen.has(make) || !(make.array instanceof Uint8Array)) return
    seen.add(make)
    const array = make.array, was = array.slice()
    let most = 0
    for (let i = 0; i < make.count; i++) if (array[4 * i] === glass) most = Math.max(most, array[4 * i + 1])
    for (let i = 0; i < make.count; i++) if (array[4 * i] === glass && home.some(([x, y, z, , nx]) => Math.abs(at.getY(i) - y) < .8 && (nx ? Math.abs(at.getX(i) - x) < .4 && Math.abs(at.getZ(i) - z) < .7 : Math.abs(at.getZ(i) - z) < .4 && Math.abs(at.getX(i) - x) < .7))) array[4 * i + 1] = most
    make.needsUpdate = true
    this.marks.push({ make, was })
  }
  set(k: number) {
    for (const { night, was } of this.nights) night.value = was * k
    // The snow of the yard and the lit rooms throw their light back on the house.
    const much = bounce()
    for (const { fill, had } of this.walls) if (fill) fill.value.copy(had).multiplyScalar(1 + (much / nightFill - 1) * k)
    for (const { material, was } of this.paints) material.color.copy(was).multiplyScalar(.03 + .97 * k)
  }
  dispose() {
    this.set(1)
    for (const { lamp, was, fill, had } of this.walls) { lamp.copy(was); fill?.value.copy(had) }
    for (const { colour, was } of this.pools) { (colour.array as Float32Array).set(was); colour.needsUpdate = true }
    for (const { glow, was } of this.yards) glow.value = was
    for (const { make, was } of this.marks) { (make.array as Uint8Array).set(was); make.needsUpdate = true }
    for (const node of this.hidden) node.visible = true
    for (const { color, was } of this.dims) color.copy(was)
    for (const bales of this.bales) bales.shade(1)
  }
}

export class Candles {
  readonly root = new T.Group()
  private readonly glows: Lights
  private readonly farms: Farm[] = []
  private readonly windows: Window[] = []
  private readonly hutPane: Window
  private hutLit = 0
  /** The wall round that window, where no map tells it of the lamps. */
  private readonly wall?: { value: T.Vector4 }
  private readonly rooms: Rooms
  private readonly roofs: Roofs
  private readonly lamp: T.Vector3
  /** Before the door, under its lamp. */
  private readonly porch: T.Vector3
  /** The farm that lit last, and whether everything at home shall light now. */
  private last = -1
  private horn = false
  private warmth = 0

  constructor(private readonly ctx: FieldContext) {
    this.root.name = 'Heim fyrir jól · kerti'
    const kit = new FarmKit(ctx.ground, ctx.light), panes = Object.values(farms).reduce((n, list) => n + list.length, 0)
    const glows = this.glows = new Lights(panes + 3 + 1 + 9 * (home.length + 1), 'Heim fyrir jól · ljós')
    const wood = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), parts: T.BufferGeometry[] = []

    // ---------- the farms far away ----------
    for (const { name, at, windows, gap, lamp } of order) {
      const { p } = parcel(kit, ctx, name), points: Farm['points'] = []
      const from = spotOf(cues[at]), face = ([, , , , nx, nz]: Pane, x: number, z: number) => {
        const o = p.point(0, 0, 0), n = p.point(nx, 0, nz).sub(o), l = Math.hypot(x - o.x, z - o.z)
        return (n.x * (x - o.x) + n.z * (z - o.z)) / l
      }
      const list = farms[name].map(pane => ({ pane, seen: face(pane, from.x, from.z) })).sort((a, b) => b.seen - a.seen)
      // Those that look his way light one after another, from one end of the house to the other. The rest of the house keeps them company.
      const first = list.slice(0, windows), side = ({ pane }: typeof list[number]) => { const q = p.point(pane[0], 0, pane[2]); return (q.x - from.x) * (p.origin.z - from.z) - (q.z - from.z) * (p.origin.x - from.x) }
      first.sort((a, b) => side(a) - side(b))
      list.forEach(one => {
        const k = first.indexOf(one), [x, y, z, , nx, nz] = one.pane, q = p.point(x + nx * .3, y, z + nz * .3), looks = p.point(nx, 0, nz).sub(p.origin)
        points.push({ i: glows.add('star', farWarm, name === 'hraun' ? .9 : .6, name === 'hraun' ? .0105 : .0072, q, 0, { face: looks }), after: gap * (k < 0 ? points.length % windows : k) })
      })
      const foot = p.ground(lamp[0], lamp[1]).point(1.4, 5.75, 0)
      this.farms.push({ cue: cues[at], points, since: -1, lamp: glows.add('star', yardLamp, .8, .0125, foot, 0), glow: 0, answered: false })
    }

    // ---------- Brekka ----------
    const { p, w: wide } = parcel(kit, ctx, 'brekka'), out = farmsModelled() ? .035 : .16
    const candleIn = (f: Frame, low: boolean, start: number) => {
      const first = this.count
      parts.push(...candles(f))
      for (const { x, y } of arch) { const q = f.point(x, y + .084, 0); glows.add('flame', warm, .125, .003, q, 0); this.count++ }
      // The seven together make the pane and the wall round it warm.
      const o = f.point(0, 0, 0), n = f.point(0, 0, 1).sub(o)
      glows.add('warmth', 0xffb060, .7, .0011, f.point(0, .15, .02), 0)
      // From where he turns into the yard the seven run together to one warm point.
      glows.add('star', farWarm, .3, .0062, f.point(0, .17, .05), 0, { face: n, from: [16, 44] })
      this.count += 2
      return { first, count: 9, x: o.x, y: o.y, z: o.z, nx: n.x, nz: n.z, since: -1, start, low }
    }
    this.count = panes + 3
    const post = p.ground(13, 3.9, -.8).point(1.4, 5.75, 0)
    this.lamp = post
    this.porch = p.at(wide / 2, 0, 0, Math.PI / 2).at(1.5, 0, 0).point(0, 1.5, 1.3)
    glows.add('star', yardLamp, .55, .0125, post, .85)
    this.count++
    const when = evenly(home.length, cues.windows, cues.lit)
    home.forEach(([x, y, z, h, nx, nz], i) => this.windows.push(candleIn(p.at(x + nx * out, y - h / 2 + .02, z + nz * out, Math.atan2(nx, nz)), y < 2.5, when[i])))

    // ---------- the hut ----------
    const hut = shelterSite(ctx.track), floor = ctx.ground(hut.x, hut.z)
    this.hutPane = candleIn(new FarmKit(() => floor, ctx.light).world.at(hut.x, floor, hut.z, hut.yaw).at(.17, 1.09, 1.785), false, 0)
    this.wall = candleOn(ctx.root.parent)

    const bars = new T.Mesh(mergeGeometries(parts)!, wood)
    bars.name = 'Heim fyrir jól · aðventuljós'
    for (const part of parts) part.dispose()
    this.root.add(bars, glows.mesh)
    ctx.root.add(this.root)
    this.rooms = new Rooms(ctx.root.parent, post)
    this.roofs = new Roofs(ctx.root.parent, 'brekka')
    this.rooms.set(0)
  }
  private count = 0

  /** The arch in the hut on the heath, t seconds after somebody put a hand to it. */
  hut(t: number) { this.hutLit = this.kindle(this.hutPane.first, t) }
  /** One arch, t seconds after its middle candle was lit, in a room that is lit so far. How much of it burns. */
  private kindle(first: number, t: number, room = 0) {
    let all = 0
    arch.forEach(({ after }, i) => { const k = smooth((t - after) / rise); this.glows.dim(first + i, k); all += k / 7 })
    this.glows.dim(first + 7, Math.max(all, .5 * room))
    this.glows.dim(first + 8, .8 * Math.max(all, .75 * room))
    return all
  }
  /** Everything lights that is not lit: he is home, or he has said so with the horn. */
  all() { this.horn = true }
  /** 0 the rooms behind the panes are dark, 1 they are lit: from far off he drives towards a window that burns. */
  private open(k: number) {
    if (k === this.warmth) return
    this.warmth = k
    this.rooms.set(k)
    for (const w of this.windows) this.kindle(w.first, w.since, k)
  }
  /** As it stands for a start further on. */
  from(part: Part, s: number) {
    const inside = part === 'valley'
    this.last = -1
    this.farms.forEach((farm, i) => {
      farm.since = inside && s > farm.cue ? 99 : -1
      farm.answered = false
      farm.glow = 0
      if (farm.since > 0) this.last = i
      for (const { i } of farm.points) this.glows.dim(i, farm.since > 0 ? farPower : 0)
      this.glows.dim(farm.lamp, 0)
    })
    for (const w of this.windows) { w.since = -1; this.kindle(w.first, -1) }
    this.horn = false
    this.open(inside ? smooth(s, cues.look, cues.back) : 0)
  }

  update(dt: number, way: Homeward, kvitta = false) {
    const { glows, farms, windows, porch } = this, s = way.part === 'valley' ? way.s : -1, { run } = way
    lampField.clear()
    // While the lens looks at the sky somebody lights the rooms, and they stay lit: nothing changes when he stops.
    this.open(smooth(s, cues.look, cues.back))
    farms.forEach((farm, k) => {
      if (farm.since < 0 && s >= farm.cue) { farm.since = 0; this.last = k }
      if (farm.since >= 0 && farm.since < 9) {
        farm.since += dt
        for (const { i, after } of farm.points) glows.dim(i, farPower * smooth((farm.since - after) / rise))
      }
      if (farm.answered && farm.glow < 1) glows.dim(farm.lamp, smooth(farm.glow = Math.min(1, farm.glow + dt / .5)))
    })
    if (kvitta) {
      if (s >= cues.windows) this.horn = true
      else if (this.last >= 0) farms[this.last].answered = true
    }
    for (const w of windows) {
      if (w.since < 0 && (this.horn || s >= w.start)) w.since = 0
      if (w.since < 0) continue
      if (w.since < 9) {
        w.since += dt
        this.kindle(w.first, w.since, this.warmth)
      }
    }
    // The first of them all, on the heath: warm on the wall, the sill and the snow before it.
    const { hutPane: hut, hutLit } = this
    if (hutLit > 0 && s < 0) for (const [out, down, reach, power] of [[.34, -.1, 2.9, 1.5], [1.7, .7, 4.6, .8]] as const) lampField.add(hut.x + hut.nx * out, hut.y - down, hut.z + hut.nz * out, reach, lampWarm, power * hutLit)
    this.wall?.value.set(hut.x + hut.nx * .34, hut.y + .1, hut.z + hut.nz * .34, s < 0 ? .7 * hutLit : 0)
    // The rooms on the snow under the wall, the lamp at the door, and the lamp in the yard.
    const lit = this.warmth * smooth((125 - Math.hypot(porch.x - run.x, porch.z - run.z)) / 30)
    if (lit > 0) {
      for (const w of windows) if (w.low) lampField.add(w.x + w.nx * 1.1, w.y, w.z + w.nz * 1.1, 4.6, warm, 1.05 * lit)
      lampField.add(porch.x, porch.y, porch.z, 5, warm, 1.1 * lit)
    }
    // Wide and pale, so that the light from the door is the warmest thing in the yard.
    lampField.add(this.lamp.x, this.lamp.y - 1, this.lamp.z, 22, yardWarm, .6)
    lampField.add(this.lamp.x, this.lamp.y - 2.4, this.lamp.z, 10, yardWarm, .3)
  }

  dispose() {
    this.rooms.dispose()
    this.roofs.dispose()
    this.glows.dispose()
    // The candles stay in the scene: the stage gives them back.
    lampField.clear()
    this.wall?.value.setW(0)
  }
}

const spotOf = (s: number) => valleyWay.at(s)

/** The wood and the wax: a bar on two feet, a bow over it, seven candles. */
function candles(f: Frame) {
  const parts: T.BufferGeometry[] = [], colour = new T.Color()
  const box = (hex: number, x: number, y: number, w: number, h: number, d: number) => {
    const g = new T.BoxGeometry(w, h, d).translate(x, y + h / 2, 0).applyMatrix4(new T.Matrix4().makeRotationY(f.yaw).setPosition(f.origin))
    colour.setHex(hex)
    const n = g.getAttribute('position').count, rgb = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) colour.toArray(rgb, 3 * i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  box(0x2a1a10, 0, 0, .46, .022, .05)
  for (const { x, y } of arch) {
    // The bow under the candle, and the candle.
    box(0x2a1a10, x, .02, .012, y - .045, .012)
    box(0x2a1a10, x, y - .03, .034, .012, .03)
    box(0xf3efe2, x, y - .018, .017, .066, .017)
  }
  return parts
}
