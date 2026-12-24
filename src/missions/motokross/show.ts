import * as T from 'three'
import { Company, type Act, type CastId } from '../../cutscene-cast'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { fastNormals } from '../../fast-normals'
import { Flames } from '../../flames'
import { lampField } from '../../lamp-field'
import { bagAt, bagFrom, bagTo, jumps, place, shoulder, spotAt, type Pit } from './course'
import type { Ride } from './ride'
import { look, Solid } from './solid-kit'
import { solidMaterial } from './bikes'

// The show, when all three heats are ridden: the arm of the digger goes up, the
// crew blows air into the largest cushion in three fjords, and Aron and
// grandfather have the whole sky to themselves, three times, higher each time.
// Three judges sit beside it. One of them is a sheep, and she eats her card.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const lip = jumps.find(j => j.id === 'digger')!.lip
/** How fast the lip throws them up, and where they come down. */
export const flights: readonly { up: number, to: number }[] = [{ up: 9.4, to: 282 }, { up: 12, to: 290 }, { up: 14.6, to: 298 }]
export const runFrom = lip - 66
/** Where the judges sit. */
export const judgesAt = { s: 296, lat: 10.4 }
/** What each judge says to a flight: tricks they asked for themselves, and how many of them were different. */
export function marks(own: number, kinds: number, all: number): readonly [number, number, number] {
  return [Math.min(10, 6 + Math.min(1, all) + kinds + (own > 3 ? 1 : 0)), Math.min(10, 7 + Math.min(1, all) + Math.min(2, own)), 10]
}

class Card {
  readonly mesh: T.Mesh
  private readonly canvas?: HTMLCanvasElement
  private readonly map: T.Texture
  /** 0 behind the table, 1 up. */
  up = 0
  want = 0
  private speed = 0
  bites = 0
  constructor(private readonly colour: string) {
    if (typeof document !== 'undefined') { this.canvas = document.createElement('canvas'); this.canvas.width = 256; this.canvas.height = 300; this.map = new T.CanvasTexture(this.canvas); this.map.colorSpace = T.SRGBColorSpace } else this.map = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    const board = new T.PlaneGeometry(.62, .72).translate(0, .36, 0)
    this.mesh = new T.Mesh(board, new T.MeshStandardMaterial({ name: 'A judge\'s card', map: this.map, roughness: .7, alphaTest: .5, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: this.map, emissiveIntensity: .16 }))
    this.mesh.name = 'A judge\'s card'; this.mesh.castShadow = true
    this.draw('10')
  }
  private word = ''
  draw(word: string, bites = 0) {
    this.word = word; this.bites = bites
    const c = this.canvas?.getContext('2d')
    if (!c) return
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 256, 300)
    c.fillStyle = this.colour; c.beginPath(); c.roundRect(4, 4, 248, 292, 26); c.fill()
    c.fillStyle = '#fbf8ee'; c.beginPath(); c.roundRect(18, 18, 220, 264, 16); c.fill()
    c.fillStyle = '#0d1a2b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'italic 900 ' + (word.length > 2 ? 108 : word.length > 1 ? 196 : 236) + 'px "Barlow Condensed",Arial,sans-serif'
    c.fillText(word, 122, 160, 200)
    // Whoever eats paper starts at a corner.
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < bites; i++) for (const [x, y, r] of [[6 + 38 * i, 18 + 20 * ((i * 3) % 4), 46], [-6 + 30 * i, 74 + 44 * (i % 3), 42], [30 + 40 * i, 52 + 30 * (i % 5), 34]] as const) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
    this.map.needsUpdate = true
  }
  bite() { this.draw(this.word, this.bites + 1) }
  update(dt: number) {
    this.speed += ((this.want - this.up) * 190 - this.speed * 13) * dt
    this.up += this.speed * dt
  }
}

export class Show {
  readonly root = new T.Group()
  /** The cushion, blown up: 0 to 1. */
  air = 0
  wantAir = 0
  /** The burning ring: 0 dark on the ground, 1 burning at the top of its masts. */
  ring = 0
  wantRing = 0
  private readonly dent = { value: new T.Vector4(0, 0, 0, 3.4) }
  private readonly full = { value: 0 }
  private deep = 0
  private sink = 0
  private readonly cards = [new Card('#e63a6f'), new Card('#2467c9'), new Card('#2f9a4e')]
  private readonly people: Company
  private readonly paths = new Map<CastId, ReturnType<Company['path']>>()
  private readonly herd?: Herd<Beast>
  private readonly sheep = new Beast(0, 0, 0, 1.12, .3)
  private readonly eyes = [new T.Vector3()]
  private readonly flames = new Flames(24, 'The ring of fire', 'flames')
  private readonly hoop = new T.Group()
  private readonly hoopAt = new T.Vector3()
  private readonly out = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  private readonly from = new T.Vector3()
  private clock = 0
  /** Since the cards were asked for, or -1. */
  private shown = -1
  private eaten = 0
  private readonly table = { x: 0, y: 0, z: 0, yaw: 0 }
  private readonly bales = () => this.table.y + .545
  /** How high the floor lies on which the judges sit. */
  get deck() { return this.table.y }
  /** Told about every bite. */
  crunch?: () => void
  readonly keep: { x: number, z: number, r: number }

  constructor(private readonly pit: Pit) {
    this.root.name = 'Motocross · the show'
    const p = spotAt(judgesAt.s, judgesAt.lat), q = spotAt(judgesAt.s - 5, 0), yaw = Math.atan2(q.x - p.x, q.z - p.z), at = (x: number, z: number) => ({ x: p.x + x * Math.cos(yaw) + z * Math.sin(yaw), z: p.z - x * Math.sin(yaw) + z * Math.cos(yaw) })
    // They sit on a scaffold over the river bank, high enough to see everything.
    const under = legs.map(([x, z]) => { const a = at(x, z); return pit.ground(a.x, a.z) }), y = Math.max(pit.floor(judgesAt.s) + 1.15, ...under.map(h => h + .25))
    Object.assign(this.table, { x: p.x, y, z: p.z, yaw })
    this.keep = { x: p.x, z: p.z, r: 4.6 }
    this.root.add(this.cushion())
    const stand = new T.Mesh(judges(under.map(h => h - y)).geometry(), solidMaterial(white(), 'The judges\' table', false, { team: { first: 0xd8231f, second: 0xf4f5f3, number: '', name: '' }, state: new T.Vector4() }))
    stand.name = 'The judges\' table'; stand.position.set(p.x, y, p.z); stand.rotation.y = yaw; stand.castShadow = stand.receiveShadow = true
    this.root.add(stand)
    const bulbs = new T.InstancedMesh(new T.SphereGeometry(.05, 10, 8), new T.MeshBasicMaterial({ name: 'Bulbs under the roof', color: new T.Color(3.6, 2.5, 1.25) }), 12), one = new T.Matrix4()
    for (let i = 0; i < 12; i++) { const a = at(-3.135 + i * .57, 1.38); bulbs.setMatrixAt(i, one.makeTranslation(a.x, y + 2.24, a.z)) }
    bulbs.name = 'Bulbs under the roof'; bulbs.computeBoundingSphere()
    this.root.add(bulbs)
    this.people = new Company(['gauja', 'gummi'], () => y)
    this.root.add(this.people.root)
    for (const [id, x] of [['gauja', -1.35], ['gummi', 0]] as const) this.paths.set(id, this.people.path(id, { ...at(x, -.78), yaw }))
    this.cards.forEach((c, i) => { const a = at([-.70, .68, 1.74][i], -.10); c.mesh.position.set(a.x, y, a.z); c.mesh.rotation.y = yaw; this.root.add(c.mesh) })
    const herds = packOf('sheep'), s = this.sheep, m = at(1.42, -1.0)
    s.x = m.x; s.z = m.z; s.yaw = yaw; s.coat = [...coatRow(sheepCoats.white), 1]
    if (herds) { this.herd = new Herd(herds, new Rig(herds, sheepWay), 1, 'a judge', herds.measure.tall, undefined, true); this.herd.beasts.push(s); this.root.add(this.herd.root) }
    this.masts()
    this.root.add(this.hoop, this.flames.mesh)
    this.set(0)
    this.update(0, undefined, this.eyes[0], 0)
  }
  /** Three flights: 0, 1, 2. */
  set(i: number) {
    const f = flights[i], start = { s: lip, y: place(this.pit, lip, 0)[1] }, rise = f.up / 8.9, all = 2 * rise, at = start.s + (f.to - start.s) * rise / all * .98
    spotAt(at, 0, spot)
    this.hoopAt.set(spot.x, start.y + f.up ** 2 / 17.8 + 1.0, spot.z)
    this.hoop.rotation.y = Math.atan2(spot.fx, spot.fz)
    this.shown = -1; this.eaten = 0
    for (const c of this.cards) c.want = 0
    for (const b of [...this.cards]) b.draw('')
  }
  score(points: readonly [number, number, number]) { this.shown = 0; this.eaten = 0; points.forEach((p, i) => this.cards[i].draw(i === 2 ? 'MEEE!' : String(p))) }
  /** Somebody came down on it. */
  thump(s: number, lat: number, hard: number) { spotAt(s, lat, spot); this.dent.value.set(spot.x, spot.z, 0, 3.4); this.pit.dentAt = s; this.sink = Math.min(9, 3 + hard * .5) }

  update(dt: number, ride: Ride | undefined, eye: T.Vector3, time: number) {
    this.clock += dt
    this.air = ease(this.air, this.wantAir, 1.5, dt)
    this.ring = ease(this.ring, this.wantRing, 1.1, dt)
    this.full.value = this.air
    this.pit.bag = this.air
    // A cushion gives way, and gives back.
    const on = ride && !ride.air && ride.s > bagFrom && ride.s < bagTo && this.air > .5
    if (on && ride) { this.pit.dentAt = ride.s; spotAt(ride.s, ride.lat, spot); this.dent.value.x = spot.x; this.dent.value.y = spot.z }
    this.sink += ((on ? .34 : 0) - this.deep) * 70 * dt - this.sink * 6.5 * dt
    this.deep = clamp(this.deep + this.sink * dt, -.12, .95)
    this.dent.value.z = this.pit.sunk = this.deep * this.air
    if (this.shown >= 0) {
      this.shown += dt
      this.cards.forEach((c, i) => { c.want = this.shown > .35 + .5 * i ? 1 : 0 })
      const bites = Math.floor((this.shown - 2.3) / .32)
      if (this.shown > 2.3 && bites < 7 && bites >= this.eaten) { this.eaten = bites + 1; this.cards[2].bite(); this.crunch?.() }
    }
    const { table: t } = this
    for (const c of this.cards) { c.update(dt); c.mesh.position.y = t.y - .75 + 1.62 * c.up; c.mesh.rotation.z = .05 * Math.sin(this.clock * 5 + c.mesh.position.x) * c.up }
    const wild: Act[] = this.shown > 0 ? [{ do: 'smile', t: 0 }, { do: 'raise', t: .3, dur: 2.4, arm: 'R' }, { do: 'cheer', t: 2.8 }] : ride?.air ? [{ do: 'gasp', t: 0 }] : [{ do: 'smile', t: 0 }, { do: 'clap', t: .5, dur: 2 }]
    for (const [i, id] of (['gauja', 'gummi'] as const).entries()) this.people.play(id, this.shown > 0 ? Math.max(0, this.shown - .4 * i) : (time + i * .7) % 5, wild, { blocking: this.paths.get(id) })
    const s = this.sheep
    s.look = 1; s.lookX = ride && ride.air ? eye.x : t.x + Math.sin(t.yaw) * 6; s.lookY = ride?.air ? eye.y + 2 : t.y + 1; s.lookZ = ride && ride.air ? eye.z : t.z + Math.cos(t.yaw) * 6
    s.chew = this.shown > 2.2 || Math.sin(this.clock * .7) > .3 ? 1 : 0; s.perk = this.shown > 0 ? 1 : 0
    this.eyes[0].copy(eye)
    this.herd?.update(dt, this.eyes, this.bales, dt === 0)
    for (const x of [-2.3, 2.3]) lampField.add(t.x + Math.sin(t.yaw) * 3.4 + Math.cos(t.yaw) * x, t.y + 1.9, t.z + Math.cos(t.yaw) * 3.4 - Math.sin(t.yaw) * x, 10, 0xffe6bd, this.shown >= 0 ? 4.6 : 3)
    if (this.air > .3) for (const at of [bagFrom + 9, bagTo - 12]) { spotAt(at, 0, spot); lampField.add(spot.x, this.pit.floor(at) + 5, spot.z, 24, 0xffeccd, 3.2 * this.air) }
    this.burn()
  }

  private cushion() {
    const { pit } = this, rows: number[] = [], lats: number[] = [], at: number[] = [], colour: number[] = [], own: number[] = [], index: number[] = [], red = new T.Color(0xd8231f), white_ = new T.Color(0xf6f2e8), blue = new T.Color(0x1f63c0)
    for (let s = bagFrom - .4; s <= bagTo + .41; s += .4) rows.push(s)
    for (let l = -5.6; l <= 5.61; l += .4) lats.push(l)
    // Down the side to the ground, with a round shoulder.
    const across = [-5.9, -5.85, ...lats, 5.85, 5.9], n = across.length
    rows.forEach((s, j) => across.forEach((lat, i) => {
      const foot = i === 0 || i === n - 1, p = spotAt(s, lat, spot), stripe = Math.floor((s - bagFrom) / 2.8), rib = Math.abs(Math.sin(Math.PI * (s - bagFrom) / 2.8)) ** .5
      const round = Math.sqrt(clamp(1 - (Math.max(0, Math.abs(lat) - 4.6) / 1.3) ** 2)), high = foot ? 0 : (bagAt(s) + .10 * (rib - 1) * bagAt(s)) * (.35 + .65 * round)
      at.push(p.x, pit.shape(s, clamp(lat, -shoulder, shoulder)) - (foot ? .25 : .02), p.z)
      const c = Math.abs(lat) > 4.7 ? blue : stripe % 2 ? red : white_
      colour.push(c.r, c.g, c.b); own.push(high)
      if (j < rows.length - 1 && i < n - 1) { const k = j * n + i; index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n) }
    }))
    const g = new T.BufferGeometry(), flat = at.slice()
    // The light needs it as it stands when it is full.
    for (let i = 0; i < own.length; i++) at[3 * i + 1] += own[i]
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colour, 3)); g.setAttribute('puff', new T.Float32BufferAttribute(own, 1)); g.setIndex(index)
    fastNormals(g)
    void flat
    const material = new T.MeshPhysicalMaterial({ name: 'The cushion', vertexColors: true, roughness: .42, clearcoat: .4, clearcoatRoughness: .3, side: T.DoubleSide })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { dent: this.dent, full: this.full })
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float puff; uniform vec4 dent; uniform float full;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec2 toDent = position.xz - dent.xy; float farDent = dot(toDent,toDent)/(dent.w*dent.w), hollow = dent.z*exp(-farDent);
        objectNormal = normalize(objectNormal + vec3(-toDent.x,0.,-toDent.y)*(2.*hollow/(dent.w*dent.w))*-1.);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y -= puff*(1. - full) + hollow*smoothstep(0.,.8,puff);
        // Half full it lies in waves.
        transformed.y += puff*full*(1. - full)*.9*sin(position.x*1.7 + position.z*1.3);`)
    }
    material.customProgramCacheKey = () => 'the cushion 1'
    const mesh = new T.Mesh(g, material)
    mesh.name = 'The cushion'; mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  private masts() {
    const s = new Solid(), steel = look(0xc8ccd0, .35, .8), red = look(0xd8231f, .4)
    // A ring of tube with nozzles, in its own middle.
    const r = 2.9
    s.tube(steel, Array.from({ length: 41 }, (_, i) => { const a = i / 40 * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, 0] as const }), .055, { sides: 9, steps: 80, caps: false })
    for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * Math.PI; s.tube(red, [[Math.cos(a) * (r - .02), Math.sin(a) * (r - .02), 0], [Math.cos(a) * (r + .14), Math.sin(a) * (r + .14), 0]], .05, { sides: 7 }) }
    for (const x of [-1, 1]) {
      const wide = 7.6
      s.tube(steel, [[x * r, 0, 0], [x * wide, .4, 0]], .016, { sides: 5 }); s.tube(steel, [[x * r * .7, r * .7, 0], [x * wide, 2.6, 0]], .012, { sides: 5 })
      for (const [a, b] of [[-.16, -.16], [.16, -.16], [-.16, .16], [.16, .16]] as const) s.tube(red, [[x * wide + a, 3.2, b], [x * wide + a * 1.6, -15.5, b * 1.6]], .035, { sides: 6 })
      for (let y = -15; y < 3; y += 1.1) { s.tube(steel, [[x * wide - .17, y, -.17], [x * wide + .17, y + 1, -.17]], .014, { sides: 4, steps: 1 }); s.tube(steel, [[x * wide - .17, y + 1, .17], [x * wide + .17, y, .17]], .014, { sides: 4, steps: 1 }) }
    }
    const mesh = new T.Mesh(s.geometry(), solidMaterial(white(), 'The ring', false, { team: { first: 0xd8231f, second: 0xf4f5f3, number: '', name: '' }, state: new T.Vector4() }))
    mesh.name = 'The ring'; mesh.castShadow = true; mesh.frustumCulled = false
    this.hoop.add(mesh)
  }
  private burn() {
    const { flames, hoop, hoopAt, ring } = this, low = 17 * (1 - ring)
    hoop.visible = ring > .02
    hoop.position.set(hoopAt.x, hoopAt.y - low, hoopAt.z)
    flames.seconds.value = this.clock
    flames.begin()
    const lit = smooth(.80, .97, ring), c = Math.cos(hoop.rotation.y), s = Math.sin(hoop.rotation.y)
    if (lit > 0) {
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a)
        if (i / 18 > lit * 1.05) continue
        this.from.set(hoopAt.x + c * x * 3.0, hoop.position.y + y * 3.0, hoopAt.z - s * x * 3.0)
        // Fire climbs, also out of the lower half.
        this.out.set(c * x * .75, y * .75 + .85, -s * x * .75).normalize()
        flames.burn(this.from, this.out, 1.25 + .5 * Math.sin(this.clock * 17 + i * 5), .28, 0xff7a1c, 1.5, { lot: i * 7, ragged: 1.5, white: .5 })
      }
      const beat = 1 + .15 * Math.sin(this.clock * 23)
      lampField.add(hoopAt.x, hoopAt.y - 7, hoopAt.z, 34, 0xff8a3a, 5 * lit * beat); lampField.add(hoopAt.x, hoopAt.y, hoopAt.z, 14, 0xff8a3a, 5 * lit * beat)
    }
    flames.end(this.clock === 0)
    void this.up
  }
  /** The lens while they fly: from behind and below, with the ring in the picture, and round to the side where the trick is. */
  lens(k: number, r: Ride, eye: T.Vector3, aim: T.Vector3, u: number) {
    if (k <= .001) return 0
    const a = .22 + 1.75 * smooth(.22, .85, u), far = 5.0 + 1.4 * Math.sin(Math.PI * u), up = -.75 + .9 * smooth(.45, 1, u)
    spotAt(r.s, r.lat, spot)
    const { fx, fz } = spot, x = spot.x - fx * Math.cos(a) * far - fz * Math.sin(a) * far, z = spot.z - fz * Math.cos(a) * far + fx * Math.sin(a) * far
    eye.x += (x - eye.x) * k; eye.z += (z - eye.z) * k
    eye.y += (Math.max(r.y + up + .9, this.pit.ground(eye.x, eye.z) + 1) - eye.y) * k
    aim.x += (spot.x + fx * .4 - aim.x) * k; aim.z += (spot.z + fz * .4 - aim.z) * k; aim.y += (r.y + 1.15 - aim.y) * k
    return k
  }
  release() { this.pit.bag = this.pit.sunk = 0 }
}
const spot = { x: 0, z: 0, fx: 0, fz: 0 }
let whiteMap: T.Texture | undefined
function white() { whiteMap = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); whiteMap.needsUpdate = true; return whiteMap }

/** Where the scaffold stands on the ground: right of the table, and before it. */
const legs: readonly (readonly [number, number])[] = [[-3.2, -2.1], [3.2, -2.1], [-3.2, 1.0], [3.2, 1.0]]
function judges(down: readonly number[]) {
  const s = new Solid(), steel = look(0xb9bec4, .4, .8), pale = look(0xb48a58, .85), red = look(0xd8231f, .7), white_ = look(0xf6f2e8, .75), wood = look(0x8f6a42, .85), cloth = look(0x1c4e9c, .8), gold = look(0xffc61a, .5), straw = look(0xd9b25a, .95), hat = look(0xd8231f, .4)
  s.block(wood, [.05, .80, 0], [4.3, .06, .70], .1)
  for (const x of [-1.95, 2.05]) for (const z of [-.26, .26]) s.tube(wood, [[x, -.3, z], [x, .8, z]], .035, { sides: 7 })
  const fold = (t: number) => .025 * Math.sin(t * 27) + .012 * Math.sin(t * 51 + 1)
  s.sheet(cloth, 90, 7, (u, v) => { const x = (u - .5) * 4.36 + .05; return [x, .835 - .66 * v, .362 + (.01 + fold(x)) * v] }, .003)
  for (let i = 0; i < 9; i++) { const x = -1.9 + i * .49; s.sheet(gold, 4, 4, (u, v) => [x + (u - .5) * .40 * (1 - v), .80 - .26 * v, .385 + .02 * v], .003) }
  // The third judge stands on two bales.
  for (const [x, z] of [[1.0, -1.0], [1.85, -1.0]] as const) { s.block(straw, [x, .27, z], [.82, .54, .95], .12); for (const q of [-.22, .22]) s.tube(hat, [[x + q, .545, z - .475], [x + q, .55, z + .475]], .008, { sides: 5 }) }
  // The scaffold: planks, tubes down to the bank of the river, a rail, and a striped roof with lamps along its edge.
  for (let i = 0; i < 11; i++) s.block(i % 3 ? pale : wood, [0, -.05, -2.05 + i * .305], [6.7, .06, .288], .12)
  for (const z of [-2.0, -.5, .95]) s.tube(steel, [[-3.4, -.13, z], [3.4, -.13, z]], .035, { sides: 7 })
  legs.forEach(([x, z], i) => { s.tube(steel, [[x, Math.min(-.4, down[i] - .4), z], [x, z > 0 ? 2.62 : 3.0, z]], .042, { sides: 8 }); s.block(wood, [x, Math.min(-.3, down[i] + .03), z], [.5, .06, .5], .1) })
  const low = (i: number, k: number) => -.2 + (down[i] + .25) * k
  for (const [i, j] of [[0, 1], [2, 3], [0, 2], [1, 3]] as const) if (down[i] < -.9 || down[j] < -.9) { const [x, z] = legs[i], [u, v] = legs[j]; s.tube(steel, [[x, low(i, 1), z], [u, -.2, v]], .024, { sides: 6 }); s.tube(steel, [[x, -.2, z], [u, low(j, 1), v]], .024, { sides: 6 }) }
  for (const y of [.55, 1.05]) { s.tube(steel, [[-3.2, y, 1.0], [-3.2, y, -2.1], [3.2, y, -2.1], [3.2, y, 1.0]], .026, { sides: 7, steps: 1 }) }
  for (let i = 0; i < 12; i++) {
    const x0 = -3.42 + i * .57, c = i % 2 ? red : white_, roof = (z: number) => 3.03 - (z + 2.1) * .122
    s.sheet(c, 3, 6, (u, v) => { const z = -2.25 + 3.6 * v; return [x0 + u * .57, roof(z) - .06 * Math.sin(Math.PI * v), z] }, .012)
    s.sheet(c, 8, 3, (u, v) => [x0 + u * .57, roof(1.35) - .30 * v * (.62 + .38 * Math.sin(Math.PI * u)), 1.352 + .02 * v], .008)
  }
  // A jug and three glasses.
  for (const x of [-1.75, -.42, .9]) s.loft(look(0xffd257, .15), [[.84, .034, .034, x, .12], [.96, .04, .04, x, .12]], { sides: 12, rows: 1, cap: true })
  return s
}
