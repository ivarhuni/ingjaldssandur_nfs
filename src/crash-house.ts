import * as T from 'three'
import type { Blow, Play, Theatre } from './crash-acts'
import { housePaint, type HousePaint } from './crash-give'
import { colours } from './crash-mess'
import { islands } from './crash-parts'
import type { Hosts } from './crash-hosts'
import { footprint, type Building } from './crash-stands'
import { farmShape, farmSheet } from './farm-models'
import { farmSurfaces } from './farm-surface'
import type { NeonPlace } from './neon-save'
import type { NeonSigns } from './neon-signs'
import type { SkyLight } from './sky'

// Houses. Nobody comes to harm and nothing breaks: a wall gives where the car hit
// it and springs back in a puff of dust, and the lights go on to see who it was.

const { sin, cos, exp, abs, min, max, atan2 } = Math
const code = (name: string) => farmSurfaces.indexOf(name)

interface Pane { x: number, y: number, z: number, nx: number, nz: number, w: number, h: number }
interface Cut { walls: T.BufferGeometry, lid: T.BufferGeometry, snow?: T.BufferGeometry, eave: number, top: number, wide: number, long: number, roof: readonly [number, number, number], panes: Pane[], chimney?: readonly [number, number, number], middle: readonly [number, number] }
const cuts = new Map<string, Cut>()

/** The model in two, walls and lid, that share every corner with the house that stands there. */
export function cutHouse(id: string): Cut | undefined {
  const old = cuts.get(id)
  if (old) return old
  const sheet = farmSheet(id, 0), whole = farmShape(id, 0)
  if (!sheet || !whole) return
  const { of, count } = islands(sheet.position, sheet.index), { position: p, index, make } = sheet
  const box = new Float32Array(6 * count), first = new Int32Array(count).fill(-1)
  for (let i = 0; i < count; i++) box.fill(Infinity, 6 * i, 6 * i + 3).fill(-Infinity, 6 * i + 3, 6 * i + 6)
  for (let i = 0; i < index.length; i++) {
    const k = of[(i - i % 3) / 3], c = index[i]
    if (first[k] < 0) first[k] = i - i % 3
    for (let e = 0; e < 3; e++) { box[6 * k + e] = min(box[6 * k + e], p[3 * c + e]); box[6 * k + 3 + e] = max(box[6 * k + 3 + e], p[3 * c + e]) }
  }
  let roof = -1, most = 0, top = 0
  for (let k = 0; k < count; k++) {
    top = max(top, box[6 * k + 4])
    const m = make[4 * index[first[k]]], area = (box[6 * k + 3] - box[6 * k]) * (box[6 * k + 5] - box[6 * k + 2])
    if ((m === code('iron') || m === code('turf')) && box[6 * k + 1] > 1 && area > most) { most = area; roof = k }
  }
  const eave = roof < 0 ? top * .65 : box[6 * roof + 1], isLid = new Uint8Array(count)
  for (let k = 0; k < count; k++) isLid[k] = +(box[6 * k + 1] > eave - .14)
  const parts = [0, 1].map(want => {
    const list: number[] = []
    for (let i = 0; i < index.length; i += 3) if (isLid[of[i / 3]] === want) list.push(index[i], index[i + 1], index[i + 2])
    const g = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'uv', 'tint', 'make']) g.setAttribute(name, whole.getAttribute(name))
    g.setIndex(new T.BufferAttribute(new Uint32Array(list), 1))
    g.boundingSphere = whole.boundingSphere!.clone()
    g.boundingSphere.radius *= 2.5
    return g
  })
  const panes: Pane[] = []
  let chimney: Cut['chimney'], tall = 0
  for (let k = 0; k < count; k++) {
    const [x0, y0, z0, x1, y1, z1] = box.subarray(6 * k, 6 * k + 6), m = make[4 * index[first[k]]]
    if (m === code('glass') && y1 - y0 > .35 && max(x1 - x0, z1 - z0) > .3 && min(x1 - x0, z1 - z0) < .3) {
      const thinX = x1 - x0 < z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2
      panes.push({ x, y: (y0 + y1) / 2, z, nx: thinX ? Math.sign(x) || 1 : 0, nz: thinX ? 0 : Math.sign(z) || 1, w: (thinX ? z1 - z0 : x1 - x0) * .96, h: (y1 - y0) * .96 })
    }
    // A chimney stands on the lid, is narrow, and goes higher than the ridge.
    if (isLid[k] && x1 - x0 < 1.3 && z1 - z0 < 1.3 && y1 - y0 > .4 && y1 > tall && y1 > top - .9 && (m === code('render') || m === code('smooth') || m === code('metal') || m === code('stone'))) { tall = y1; chimney = [(x0 + x1) / 2, y1, (z0 + z1) / 2] }
  }
  const t = sheet.tint, c = roof < 0 ? 0 : 4 * index[first[roof]], low = whole.boundingBox ?? (whole.computeBoundingBox(), whole.boundingBox!)
  const cut: Cut = { walls: parts[0], lid: parts[1], snow: farmShape(id, 0, 'snow'), eave, top, wide: low.max.x - low.min.x, long: low.max.z - low.min.z, roof: [t[c] / 255, t[c + 1] / 255, t[c + 2] / 255], panes, chimney, middle: [(low.max.x + low.min.x) / 2, (low.max.z + low.min.z) / 2] }
  cuts.set(id, cut)
  return cut
}

/** What one sees through a window when somebody is at home: a lamp, a wall, two curtains and the cross of the frame. */
function cosy() {
  const n = 64, data = new Uint8Array(4 * n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + .5) / n, v = (j + .5) / n, lamp = exp(-((u - .5) ** 2 * 9 + (v - .72) ** 2 * 7)), side = min(u, 1 - u), fold = .72 + .28 * sin(side * 120 + 3 * v), drawn = side < .20 + .05 * sin(v * 5)
    let c = drawn ? [.72 * fold, .16 * fold, .10 * fold].map(x => x * (.55 + .6 * lamp)) : [.62 + .38 * lamp, .33 + .48 * lamp, .10 + .34 * lamp]
    if (!drawn && v < .2) c = [.36, .17, .07]
    if (abs(u - .5) < .022 || abs(v - .5) < .022 || side < .03 || min(v, 1 - v) < .035) c = [.62, .58, .5]
    data.set([255 * min(1, c[0]), 255 * min(1, c[1]), 255 * min(1, c[2]), 255], 4 * (i + n * j))
  }
  const t = new T.DataTexture(data, n, n)
  t.colorSpace = T.SRGBColorSpace; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true
  return t
}
const turn = new T.Quaternion(), about = new T.Vector3(), tip = new T.Euler(), v = new T.Vector3()
/** The double of a house while it has its say. */
/** Whose sign hangs on which house. */
const signOf: Readonly<Record<string, NeonPlace>> = { brekka: 'brekka', hraun: 'hraun', saebol: 'saebol', vonarland: 'hall', 'barn-astun': 'astun' }
export class Stunt {
  /** The glass tubes of the valley. One of them at a time can be taken off its house. */ signs?: NeonSigns
  private hang?: () => void
  /** Where its sign hung, while it is off. */ get sign() { return this.hang && this.house ? this.signs!.mounted.get(signOf[this.house.id])?.site : undefined }
  readonly root = new T.Group()
  private readonly walls: T.Mesh
  private readonly lid: T.Mesh
  private readonly snow: T.Mesh
  private readonly loft: T.Mesh
  readonly lights: T.InstancedMesh
  private readonly paint: readonly [HousePaint, HousePaint]
  house?: Building
  cut?: Cut
  /** The whole: how high it hangs, how it is turned, tipped over and stretched. */
  y = 0; yaw = 0; tipX = 0; tipZ = 0; sx = 1; sy = 1; sz = 1
  /** Both: bent over in the valley's directions, swinging, wrung, blown up. */
  bendX = 0; bendZ = 0; twist = 0; swell = 0
  /** The lid by itself. */
  up = 0; askew = 0; lidX = 0; lidZ = 0; slipX = 0; slipZ = 0
  /** How deep the dent is. */
  dent = 0
  private readonly at = new T.Vector4()
  private readonly push = new T.Vector3()
  constructor(light: SkyLight, private readonly winter: boolean, clock: T.IUniform<number>) {
    this.paint = [housePaint(light, winter, clock), housePaint(light, winter, clock)]
    // Until it is needed it is a triangle too small to be seen, so that its paint is linked behind the loading card.
    const tiny = new T.BufferGeometry()
    for (const [name, size, kind, even] of [['position', 3, Float32Array, false], ['normal', 4, Int8Array, true], ['uv', 2, Int16Array, true], ['tint', 4, Uint8Array, true], ['make', 4, Uint8Array, true]] as const) tiny.setAttribute(name, new T.BufferAttribute(new kind(size * 3), size, even))
    tiny.setIndex([0, 1, 2])
    this.tiny = tiny
    this.walls = new T.Mesh(tiny, this.paint[0].material); this.lid = new T.Mesh(tiny, this.paint[1].material); this.snow = new T.Mesh(tiny, this.paint[1].material)
    this.loft = new T.Mesh(new T.BoxGeometry(1, .12, 1), new T.MeshStandardMaterial({ color: 0x6b4c30, roughness: .9 }))
    this.lights = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: cosy(), color: new T.Color(1.9, 1.75, 1.6), side: T.DoubleSide }), 48)
    this.lights.frustumCulled = false
    this.lights.name = 'Crash · windows'
    for (let i = 0; i < 48; i++) this.lights.setMatrixAt(i, nowhere)
    this.loft.scale.setScalar(1e-4)
    this.root.name = 'Crash · house'
    for (const m of [this.walls, this.lid, this.snow, this.loft]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false }
    this.lid.add(this.snow)
    this.walls.add(this.loft, this.lights)
    this.root.add(this.walls, this.lid)
  }
  private readonly tiny: T.BufferGeometry
  begin(house: Building, b: Blow) {
    this.house = house
    this.root.visible = true
    house.busy = true
    const cut = this.cut = cutHouse(house.id)
    this.rest()
    if (cut) {
      this.walls.geometry = cut.walls; this.lid.geometry = cut.lid; this.snow.geometry = this.winter && cut.snow || this.tiny
      // The floor of the loft, within the walls.
      const [x, z, hx, hz] = footprint(house.id)[0] ?? [0, 0, 1, 1]
      this.loft.scale.set(hx * 1.8, 1, hz * 1.8)
      this.loft.position.set(x, cut.eave - .22, z)
      // The yard's own lamp shines on it as before.
      const lamp = ((house.lod!.levels[0].object as T.Mesh).material as T.Material).userData.farm as { farmLamp: { value: T.Vector4 } } | undefined
      if (lamp) for (const { material } of this.paint) (material.userData.farm as typeof lamp).farmLamp.value.copy(lamp.farmLamp.value)
      house.lod!.visible = false
    }
    // The sign jumps off, for its tubes cannot bend with the house.
    const { signs } = this, place = signOf[house.id]
    if (signs && place && signs.tubes.covered.value.x < 0) this.hang = signs.cover(place)
    // The dent, in the model's own directions.
    const c = cos(house.yaw), s = sin(house.yaw), dx = b.x - house.x, dz = b.z - house.z
    this.at.set(dx * c - dz * s, .9, dx * s + dz * c, 1.7 + .9 * b.hard)
    this.push.set(b.dx * c - b.dz * s, .12, b.dx * s + b.dz * c)
    for (let i = 0; i < 48; i++) this.lights.setMatrixAt(i, nowhere)
    this.lights.instanceMatrix.needsUpdate = true
    this.draw()
  }
  private rest() { this.y = this.yaw = this.tipX = this.tipZ = this.bendX = this.bendZ = this.twist = this.swell = this.up = this.askew = this.lidX = this.lidZ = this.slipX = this.slipZ = this.dent = 0; this.sx = this.sy = this.sz = 1 }
  end() {
    const { house } = this
    if (!house) return
    this.rest()
    this.draw()
    this.hang?.()
    this.hang = undefined
    house.lod!.visible = true
    house.busy = this.root.visible = false
    this.house = undefined
    if (this.cut) { this.walls.geometry = this.lid.geometry = this.snow.geometry = this.tiny; this.loft.scale.setScalar(1e-4) }
    for (let i = 0; i < 48; i++) this.lights.setMatrixAt(i, nowhere)
    this.lights.instanceMatrix.needsUpdate = true
  }
  stretch(s: number) { this.sy = max(.05, s); this.sx = this.sz = 1 / Math.sqrt(max(.3, s)) }
  size(s: number) { this.sx = this.sy = this.sz = s }
  /** Light behind one pane, from 0 to 1. */
  lamp(i: number, on: number) {
    const w = this.cut?.panes[i]
    if (!w || i >= 48) return
    m.compose(v.set(w.x + w.nx * .035, w.y, w.z + w.nz * .035), turn.setFromAxisAngle(yAxis, atan2(w.nx, w.nz)), about.set(on > 0 ? w.w : 0, on > 0 ? w.h * min(1, on) : 0, 1))
    this.lights.setMatrixAt(i, m)
    this.lights.instanceMatrix.needsUpdate = true
  }
  /** Where a point of the model is in the valley, as the house stands now. */
  point(x: number, y: number, z: number, out: T.Vector3) { this.root.updateMatrixWorld(); return out.set(x, y, z).applyMatrix4(this.cut ? this.root.matrixWorld : this.house!.lod!.matrixWorld) }
  draw() {
    const { house, cut, root } = this
    if (!house) return
    const target = cut ? root : house.lod!
    target.position.set(house.x, house.y + this.y, house.z)
    target.quaternion.setFromEuler(tip.set(this.tipX, house.yaw + this.yaw, this.tipZ, 'YXZ'))
    target.scale.set(this.sx, this.sy, this.sz)
    if (!cut) { target.updateMatrixWorld(true); return }
    const c = cos(house.yaw), s = sin(house.yaw)
    for (const { give } of this.paint) {
      give.bend.set(this.bendX * c - this.bendZ * s, this.bendX * s + this.bendZ * c, cut.top, max(cut.wide, cut.long) / 2)
      give.dent.copy(this.at)
      give.push.set(this.push.x * this.dent, this.push.y * this.dent, this.push.z * this.dent, this.twist)
      give.tone.w = this.swell
    }
    // The lid turns about its own middle at the height of the eaves.
    const { lid } = this, y = cut.eave
    lid.quaternion.setFromEuler(tip.set(this.lidX, this.askew, this.lidZ, 'YXZ'))
    v.set(cut.middle[0], y, cut.middle[1])
    lid.position.copy(v).sub(about.copy(v).applyQuaternion(lid.quaternion))
    lid.position.x += this.slipX; lid.position.y += this.up; lid.position.z += this.slipZ
  }
  dispose() { this.tiny.dispose(); for (const { material } of this.paint) material.dispose(); this.lights.dispose(); ((this.lights.material as T.MeshBasicMaterial).map as T.Texture).dispose(); this.loft.geometry.dispose(); (this.loft.material as T.Material).dispose() }
}
const nowhere = new T.Matrix4().makeScale(0, 0, 0), m = new T.Matrix4(), yAxis = new T.Vector3(0, 1, 0)

function* over(seconds: number, each: (k: number, t: number, dt: number) => void): Play { for (let t = 0; t < seconds;) { const dt = yield; t += dt; each(min(1, t / seconds), t, dt) } }

/** One answer: dust, the wall gives and springs back within .6 s, and somebody turns the lights on for a while. */
export function* houseShow(s: Theatre, h: Stunt, house: Building, b: Blow, hosts?: Hosts): Play {
  const first = !house.hits++
  h.begin(house, b)
  try {
    s.mess.dust(26 * (.5 + b.hard), b.x, b.y + .7, b.z, -b.dx * 5, -b.dz * 5, 1.2, colours.plaster, { out: 4.5, up: 3.4, stay: 1.2 })
    const deep = .5 + .8 * b.hard
    yield* over(.05, k => { h.dent = deep * k; h.draw() })
    yield* over(.55, (k, t) => { h.dent = deep * exp(-7 * t) * cos(18 * t) * (1 - k); h.draw() })
    h.dent = 0
    h.draw()
    // Who was that?
    const panes = min(48, h.cut?.panes.length ?? 0)
    for (let i = 0; i < panes; i++) h.lamp(i, 1)
    if (hosts && first) yield* hosts.lean(s, h)
    yield* over(3, () => {})
  } finally { h.end() }
}
