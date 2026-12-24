import * as T from 'three'
import { Flames } from '../../flames'
import { GlowLights } from '../../glow-lights'
import { activeGraphics } from '../../graphics'
import { lampField } from '../../lamp-field'
import { libraryMaterial, metreUV } from '../../material-library'
import { parkedMassey } from '../../parked-massey'
import { makeRoadMachine } from '../../roadworks-machines'
import { bankAt, banks, curveAt, jumps, lapLength, nearest, origin, shoulder, spotAt, tunnel, type Pit } from './course'
import { solidMaterial, type Team } from './bikes'
import { look, Solid, type V } from './solid-kit'

// Everything the road crew has put up round the track: two diggers that hold the
// arch, a gate that falls, a tunnel of tyres, a digger whose arm swings under a
// jump, straw, flags, boards, light towers, and flames for the evening.

const spot = { x: 0, z: 0, fx: 0, fz: 0 }
const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s3 = new T.Vector3(), Y = new T.Vector3(0, 1, 0)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const crew: Team = { first: 0xf08a14, second: 0xf4f5f3, number: '', name: '' }
/** Turned so that -z looks along the track there. */
const headingAt = (s: number, lat: number) => { spotAt(s, lat, spot); return Math.atan2(-spot.fx, -spot.fz) }
export const gateAt = 9.7
export const diggerAt = { s: 256.5, lat: -8.9 } as const

/** How the boom and the stick stand so that the bucket's pin is so far ahead of the machine and so high. */
export function armTo(ahead: number, up: number) {
  const a = 3.08, b = 2.42, dz = ahead - .45, dy = up - 1.576, far = Math.max(.9, Math.min(a + b - .02, Math.hypot(dz, dy))), at = Math.atan2(dy, dz)
  const boom = at + Math.acos((a * a + far * far - b * b) / (2 * a * far)), stick = at - Math.acos((b * b + far * far - a * a) / (2 * b * far))
  return { boom, stick: stick - boom }
}

function painted(solid: Solid, name: string, map: T.Texture) {
  const mesh = new T.Mesh(solid.geometry(), solidMaterial(map, name, false, { team: crew, state: new T.Vector4() }))
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
function many(name: string, g: T.BufferGeometry, material: T.Material, list: readonly T.Matrix4[], shadow = true) {
  const mesh = new T.InstancedMesh(g, material, Math.max(1, list.length))
  mesh.name = name
  list.forEach((at, i) => mesh.setMatrixAt(i, at))
  mesh.count = list.length
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}
const words = ['MÓTORKROSS', 'INGJALDSSANDUR', 'TÖFRI 450', 'ÁFRAM ARON!', 'ÁFRAM AFI!', 'KLEINUR', 'SÆBÓL', 'VEGAGENGIÐ']
const inks: readonly (readonly [string, string])[] = [['#ff4c25', '#f7fafc'], ['#061120', '#5de8ee'], ['#d8231f', '#f7fafc'], ['#ffc61a', '#061120'], ['#17305c', '#ffc61a'], ['#f7fafc', '#ff4c25'], ['#0b7a8c', '#f7fafc'], ['#f08a14', '#061120']]
function boards() {
  if (typeof document === 'undefined') return new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 1024
  const c = canvas.getContext('2d')!
  words.forEach((word, i) => {
    const y = i * 128, [ground, ink] = inks[i]
    c.fillStyle = ground; c.fillRect(0, y, 1024, 128)
    c.fillStyle = ink
    c.globalAlpha = .18
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(k * 130 - 40, y); c.lineTo(k * 130 + 12, y); c.lineTo(k * 130 - 48, y + 128); c.lineTo(k * 130 - 100, y + 128); c.fill() }
    c.globalAlpha = 1
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 104px "Barlow Condensed",Arial,sans-serif'
    c.fillText(word, 512, y + 68, 960)
  })
  const map = new T.CanvasTexture(canvas)
  map.name = 'Motocross · boards'
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 6
  return map
}

export class Dress {
  readonly root = new T.Group()
  private readonly wind = { value: 0 }
  private readonly bars = new T.Group()
  private readonly digger = makeRoadMachine('wheeled')
  private readonly arms: { boom: T.Object3D, stick: T.Object3D, scoop: T.Object3D, swivel: T.Object3D }[] = []
  private readonly machines = [makeRoadMachine('tracked'), makeRoadMachine('tracked')]
  private readonly flames?: Flames
  private readonly glow?: GlowLights
  private readonly jets: { x: number, y: number, z: number, s: number, side: number }[] = []
  private readonly lampGlass: T.MeshStandardMaterial
  private readonly fires: number[] = []
  /** 1 shut, 0 lying on the ground. */
  gate = 1
  private fall = 0
  /** 1: the digger under the jump waves to everybody. */
  wave = 0
  /** 0 to 1: how high the arm under the jump stands. */
  reach = 0
  /** 0 to 1: raised for the show. */
  lift = 0
  /** How bright the towers burn. */
  power = 0
  readonly towers: V[] = []
  /** Where each of them throws its light on the lane. */
  private readonly pools: V[] = []
  /** Where nobody else may stand. */
  readonly keep: { x: number, z: number, r: number }[] = []

  constructor(private readonly pit: Pit, map: T.Texture, private readonly night: boolean) {
    this.root.name = 'Motocross · what the crew put up'
    const fine = activeGraphics().model === 'high'
    this.lampGlass = new T.MeshStandardMaterial({ name: 'Floodlight glass', color: 0xe8eef2, roughness: .15, emissive: 0xfff0d2, emissiveIntensity: 0 })
    this.start(map)
    this.tyres(fine)
    this.digs()
    this.straw(fine)
    this.flags()
    this.posters()
    this.lights(map)
    this.tractors()
    if (night) {
      this.flames = new Flames(28, 'Motocross flames', 'flames')
      this.root.add(this.flames.mesh)
      this.glow = new GlowLights()
      this.glow.night = true
      this.root.add(this.glow.mesh)
      this.burn(0, true)
    }
    for (const j of jumps) if (j.big > .45) for (const side of [-1, 1]) {
      spotAt(j.lip - .4, side * 6.5, spot)
      this.jets.push({ x: spot.x, y: pit.height(j.lip - .4, side * 6.5), z: spot.z, s: j.lip, side })
    }
    this.fires = this.jets.map(() => 0)
    if (this.jets.length) {
      const g = new Solid()
      g.tube(look(0x1a1c20, .5, .6), [[0, -.3, 0], [0, .62, 0]], .11, { sides: 12 })
      g.tube(look(0xc9a13a, .3, .9), [[0, .60, 0], [0, .72, 0]], .13, { sides: 12 })
      g.block(look(0xd8231f, .4), [0, .12, .20], [.30, .40, .22])
      const mesh = many('Flame pots', g.geometry(), solidMaterial(map, 'Flame pots', false, { team: crew, state: new T.Vector4() }), this.jets.map(j => new T.Matrix4().makeTranslation(j.x, j.y, j.z)))
      this.root.add(mesh)
    }
    this.root.traverse(o => { o.updateMatrix() })
  }

  /** Two diggers hold up the arch, and the gate stands between the straw. */
  private start(map: T.Texture) {
    const { pit } = this, at = 2
    this.machines.forEach((machine, i) => {
      const side = i ? 1 : -1, lat = side * 9.7
      spotAt(at, lat, spot)
      machine.root.position.set(spot.x, pit.outfield(spot.x, spot.z) + .02, spot.z)
      machine.root.rotation.y = headingAt(at, lat) + side * Math.PI / 2
      this.keep.push({ x: spot.x, z: spot.z, r: 7 })
      this.root.add(machine.root)
      this.arms.push(this.armOf(machine.root))
    })
    // The cloth between the buckets.
    spotAt(at, 0, spot)
    const y = pit.floor(at), wide = 12.6, cloth = new T.PlaneGeometry(wide, 1.9, 30, 4), a = cloth.attributes.position
    for (let i = 0; i < a.count; i++) { const x = a.getX(i) / wide * 2; a.setY(i, a.getY(i) - .55 * (1 - x * x)); a.setZ(i, .12 * Math.sin(x * 9)) }
    const uv = cloth.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - (1 - uv.getY(i)) / 8)
    cloth.computeBoundingSphere()
    const banner = new T.Mesh(cloth, this.cloth())
    banner.name = 'Start banner'
    banner.position.set(spot.x, y + 5.15, spot.z)
    banner.rotation.y = headingAt(at, 0)
    banner.castShadow = true
    this.root.add(banner)
    const back = new T.Mesh(cloth, this.cloth())
    back.position.copy(banner.position); back.rotation.y = banner.rotation.y + Math.PI; back.name = 'Start banner, from behind'
    this.root.add(back)
    // The gate: nine hoops on one rod, held by a latch.
    const g = new Solid(), steel = look(0xc8ccd0, .35, .85), red = look(0xffffff, .35, 0, 1), white = look(0xf2f3f2, .4)
    g.tube(steel, [[-5.0, .06, 0], [5.0, .06, 0]], .035, { sides: 8 })
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.02
      g.tube(i % 2 ? white : red, [[x - .42, .06, 0], [x - .42, .52, 0], [x - .30, .62, 0], [x + .30, .62, 0], [x + .42, .52, 0], [x + .42, .06, 0]], .026, { sides: 8, steps: 22 })
      g.tube(steel, [[x - .42, .32, 0], [x + .42, .32, 0]], .016, { sides: 6 })
    }
    const bars = painted(g, 'Start gate', map)
    this.bars.add(bars)
    spotAt(gateAt, 0, spot)
    this.bars.position.set(spot.x, pit.height(gateAt, 0) + .04, spot.z)
    this.bars.rotation.set(0, headingAt(gateAt, 0), 0, 'YXZ')
    this.root.add(this.bars)
    const box = new Solid(), orange = look(0xffffff, .4, 0, 1)
    for (const s of [-1, 1]) { box.block(orange, [s * 5.35, .5, 0], [.5, 1.1, .6]); box.block(look(0x16181c, .5), [s * 5.35, 1.12, 0], [.56, .12, .66]); box.tube(steel, [[s * 5.35, 1.1, 0], [s * 5.35, 2.5, 0]], .05); box.block(look(0x16181c, .5), [s * 5.35, 2.75, 0], [.34, .74, .24]) }
    const posts = painted(box, 'Gate posts', map)
    posts.position.copy(this.bars.position); posts.rotation.y = this.bars.rotation.y
    this.root.add(posts)
  }
  private cloth() {
    const map = this.boardMap ??= boards()
    return this.boardMaterial ??= new T.MeshStandardMaterial({ name: 'Motocross boards', map, roughness: .72, side: T.FrontSide })
  }
  private boardMap?: T.Texture
  private boardMaterial?: T.MeshStandardMaterial
  private armOf(root: T.Object3D) {
    const find = (name: string) => root.getObjectByName(name) ?? new T.Object3D()
    return { swivel: find('Turntable'), boom: find('Boom'), stick: find('Dipper'), scoop: find('Bucket') }
  }

  private tyres(fine: boolean) {
    const g = new Solid(), rubber = look(0x1b1b1d, .88), R = .52, w = .15, sides = fine ? 20 : 12
    g.turned(rubber, [0, 0, 0], [[-w * .7, .30], [-w, .36], [-w, .45], [-w * .72, R], [w * .72, R], [w, .45], [w, .36], [w * .7, .30], [-w * .7, .30]], { sides, soft: true })
    const list: T.Matrix4[] = [], tints: T.Color[] = [], radius = 5.75, n = 17, gap = fine ? .60 : 1.2
    const turn = new T.Quaternion(), flat = new T.Quaternion()
    let ring = 0
    for (let s = tunnel[0]; s <= tunnel[1]; s += gap, ring++) for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + .5 + (ring % 2 ? .0 : .5) - .25) / n, lat = radius * Math.cos(a), up = radius * .92 * Math.sin(a) - .1, near = clamp(lat, -shoulder, shoulder)
      spotAt(s, lat, spot)
      turn.setFromAxisAngle(Y, headingAt(s, lat) + Math.PI / 2)
      flat.setFromAxisAngle(p.set(0, 0, 1), .06 * Math.sin(i * 5 + ring * 3))
      list.push(new T.Matrix4().compose(p.set(spot.x, this.pit.floor(s) + up, spot.z), turn.clone().multiply(flat), s3.setScalar(1)))
      tints.push(new T.Color(ring % 6 === 0 ? 0xf2f3f0 : ring % 6 === 3 ? 0xe8501e : 0xffffff).multiplyScalar(ring % 3 === 0 ? 5.5 : 1))
      void near
    }
    const material = new T.MeshStandardMaterial({ name: 'Tunnel tyres', vertexColors: true, roughness: .86 })
    const mesh = many('Tunnel of tyres', g.geometry(), material, list)
    tints.forEach((c, i) => mesh.setColorAt(i, c))
    this.root.add(mesh)
  }

  /** The digger beside the third straight. Its arm lies under the arc of the jump. */
  private digs() {
    const { s, lat } = diggerAt
    spotAt(s, lat, spot)
    const { root } = this.digger
    root.position.set(spot.x, this.pit.outfield(spot.x, spot.z) + .02, spot.z)
    root.rotation.y = headingAt(s, lat) - Math.PI / 2
    this.keep.push({ x: spot.x, z: spot.z, r: 8 })
    this.root.add(root)
    this.arms.push(this.armOf(root))
  }

  private straw(fine: boolean) {
    const list: T.Matrix4[] = [], g = metreUV(new T.BoxGeometry(1.15, .46, .52)), lot = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v) }
    const put = (x: number, y: number, z: number, yaw: number) => list.push(new T.Matrix4().compose(p.set(x, y, z), q.setFromAxisAngle(Y, yaw), s3.set(.94 + .12 * lot(list.length), .95 + .1 * lot(list.length + 7), 1)))
    // The inside of every bend, two high.
    for (let s = 0; s < lapLength; s += 1.22) {
      const b = bankAt(s), k = curveAt(s)
      if (Math.abs(b) < .35 || !k) continue
      const lat = Math.sign(k) * (shoulder + .1), yaw = headingAt(s, lat) + Math.PI / 2
      spotAt(s, lat, spot)
      if (this.pit.brook(spot.x, spot.z) < 7) continue
      const y = this.pit.shape(s, lat)
      for (let h = 0; h < 2; h++) put(spot.x, y + .20 + .45 * h, spot.z, yaw + .06 * (lot(s + h) - .5))
    }
    // A wall of it in front of the people.
    for (const [a, b, v, high] of banks) for (const side of high > 1.2 ? [-1, 1] : [v < -50 ? 1 : -1]) for (let u = a; u < b; u += 1.25) {
      const x = origin.x + v + side * 5.1, z = origin.z - u
      if (this.pit.brook(x, z) < 9 || nearest(x, z).away < shoulder + .4) continue
      put(x, this.pit.outfield(x, z) + .2, z, Math.PI / 2 + .1 * (lot(u) - .5))
      if (lot(u * 3) > .72) put(x, this.pit.outfield(x, z) + .65, z, Math.PI / 2 + .5 * (lot(u) - .5))
    }
    const mesh = many('Straw bales', g, libraryMaterial('hay'), list, true)
    this.root.add(mesh)
    void fine
  }

  private flags() {
    // Tall sail flags where something happens.
    const shape = new T.PlaneGeometry(1, 1, 5, 14), a = shape.attributes.position, kind = new Float32Array(a.count)
    for (let i = 0; i < a.count; i++) { const v = a.getY(i) + .5, u = a.getX(i) + .5, w = .95 * Math.min(1, v * 6 + .25) * Math.sqrt(Math.max(0, 1 - Math.max(0, v - .72) ** 2 / .078)); a.setXYZ(i, u * w, .75 + v * 4.1, 0); kind[i] = u }
    shape.setAttribute('sail', new T.BufferAttribute(kind, 1))
    const material = new T.MeshStandardMaterial({ name: 'Sail flags', roughness: .75, side: T.DoubleSide })
    material.onBeforeCompile = shader => {
      shader.uniforms.wind = this.wind
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sail; uniform float wind; varying vec2 vSail;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float lot = instanceMatrix[3].x*.7 + instanceMatrix[3].z*.31;
          vSail = vec2(sail,position.y);
          transformed.z += sail*(.16*sin(wind*5. + lot + position.y*1.7 + sail*3.) + .10*sin(wind*8.3 + lot*2.));
          transformed.x += .05*(position.y - .75)*sin(wind*1.1 + lot);`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSail;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb,vec3(.93),step(.5,fract(vSail.y*.42 + vSail.x*.34))*step(vSail.y,4.4)*.92);')
    }
    material.customProgramCacheKey = () => 'motocross sails'
    const list: T.Matrix4[] = [], tints: T.Color[] = [], tones = [0xe2341d, 0x0f6fd0, 0xffb915, 0x14956a, 0x6a35c4]
    const at = (s: number, lat: number) => {
      spotAt(s, lat, spot)
      if (this.pit.brook(spot.x, spot.z) < 7) return
      list.push(new T.Matrix4().compose(p.set(spot.x, this.pit.outfield(spot.x, spot.z) - .1, spot.z), q.setFromAxisAngle(Y, headingAt(s, lat) + (lat > 0 ? 0 : Math.PI)), s3.setScalar(1)))
      tints.push(new T.Color(tones[Math.floor(s / 7) % tones.length]))
    }
    for (const j of jumps) for (const side of [-1, 1]) for (const d of j.big > .6 ? [-9, -4.5, 0] : [-5, 0]) at(j.lip + d, side * (shoulder + 1.0))
    for (let s = 18; s < 40; s += 7) for (const side of [-1, 1]) at(s, side * (shoulder + 1.0))
    const mesh = many('Sail flags', shape, material, list, true)
    tints.forEach((c, i) => mesh.setColorAt(i, c))
    this.root.add(mesh)
    const pole = new Solid()
    pole.tube(look(0xe4e6e6, .35, .3), [[0, -.1, 0], [0, 3.6, 0], [.03, 4.6, 0], [.35, 4.95, 0]], t => [.022 - .012 * t, .022 - .012 * t], { sides: 6, steps: 10 })
    const poles = new T.MeshStandardMaterial({ name: 'Flag poles', color: 0xdfe2e3, roughness: .35, metalness: .3 })
    this.root.add(many('Flag poles', pole.geometry(), poles, list, false))
  }

  /** Boards along the outside of the bends and the long straights. */
  private posters() {
    const list: T.Matrix4[] = [], which: number[] = [], g = new T.BoxGeometry(4.2, .92, .05), uv = g.attributes.uv
    let k = 0
    const at = (s: number, lat: number, lift: number) => {
      spotAt(s, lat, spot)
      if (this.pit.brook(spot.x, spot.z) < 8) return
      list.push(new T.Matrix4().compose(p.set(spot.x, this.pit.outfield(spot.x, spot.z) + lift, spot.z), q.setFromAxisAngle(Y, headingAt(s, lat) + (lat > 0 ? -Math.PI / 2 : Math.PI / 2)), s3.setScalar(1)))
      which.push(k++ % words.length)
    }
    for (let s = 6; s < lapLength; s += 5) {
      const b = bankAt(s)
      if (Math.abs(b) > .55) { if (Math.floor(s / 5) % 2 === 0) at(s, -Math.sign(b) * (shoulder + .8), .62) }
    }
    for (const s of [20, 26, 32, 104, 109, 226, 232, 238, 258, 264, 530, 536, 555, 566, 600, 606, 612, 722, 728]) for (const side of [-1, 1]) at(s, side * (shoulder + 1.5), .55)
    void uv
    const material = new T.MeshStandardMaterial({ name: 'Boards along the track', map: this.boardMap ??= boards(), roughness: .6 })
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float word;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.y = 1. - (word + 1. - vMapUv.y)/8.;')
    }
    material.customProgramCacheKey = () => 'motocross boards'
    g.setAttribute('word', new T.InstancedBufferAttribute(new Float32Array(which), 1))
    this.root.add(many('Boards along the track', g, material, list))
  }

  private lights(map: T.Texture) {
    const steel = look(0x3a3f45, .5, .5), g = new Solid(), glass = new Solid()
    g.block(look(0xffffff, .42, 0, 1), [0, .45, 0], [1.3, .8, .9], .2)
    g.block(look(0x15171b, .6), [0, .08, 0], [1.5, .16, 1.1])
    for (const [y, r] of [[2.4, .075], [4.6, .058], [6.8, .042]]) g.tube(steel, [[0, y - 2.2, 0], [0, y, 0]], r, { sides: 8 })
    g.block(steel, [0, 6.85, 0], [2.3, .09, .09])
    for (const s of [-1, 1]) for (const [i, y] of [[.95, 7.02], [.35, 7.02]] as const) {
      g.block(look(0x202327, .5), [s * i, y, .02], [.50, .36, .16], .3)
      glass.block(look(0xffffff, .2), [s * i, y, -.075], [.44, .30, .03], .2)
    }
    const list: T.Matrix4[] = []
    const at = (s: number, lat: number) => {
      spotAt(s, lat, spot)
      const x = spot.x, z = spot.z, y = this.pit.outfield(x, z)
      if (this.pit.brook(x, z) < 8) return
      list.push(new T.Matrix4().compose(p.set(x, y, z), q.setFromAxisAngle(Y, headingAt(s, lat) + (lat > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI), s3.setScalar(1)))
      this.towers.push([x, y + 7, z])
      spotAt(s, lat * .22, spot)
      this.pools.push([spot.x, this.pit.floor(s) + 5.2, spot.z])
      this.keep.push({ x, z, r: 1.4 })
    }
    for (const j of jumps) at(j.lip + 6, (j.lip * 7) % 2 > 1 ? 12.6 : -12.6)
    for (const s of [30, 172, 219, 345, 437, 505, 575, 660, 700, 755]) at(s, s % 2 ? 12.4 : -12.4)
    this.root.add(many('Light towers', g.geometry(), solidMaterial(map, 'Light towers', false, { team: crew, state: new T.Vector4() }), list))
    const lamps = many('Floodlights', glass.geometry(), this.lampGlass, list, false)
    this.root.add(lamps)
  }

  private tractors() {
    for (const [u, turn] of [[8, .5], [17, .35], [26, .2]] as const) {
      const tractor = parkedMassey(false)
      if (!tractor) return
      const x = origin.x - 57.5, z = origin.z - u
      tractor.position.set(x, this.pit.outfield(x, z), z)
      tractor.rotation.y = -Math.PI / 2 + turn
      this.keep.push({ x, z, r: 3 })
      this.root.add(tractor)
    }
  }

  /** Drops the gate, or stands it up again. */
  drop() { this.fall = Math.max(this.fall, .01) }
  stand() { this.fall = 0; this.gate = 1 }

  update(dt: number, time: number, hero: { s: number, vs: number }, eye: T.Vector3) {
    this.wind.value += dt
    if (this.fall > 0 && this.gate > 0) { this.fall += dt * 9; this.gate = Math.max(0, this.gate - this.fall * dt) }
    // Falls away from them, forward.
    this.bars.rotation.x = -(1 - this.gate) * 1.50
    // The two at the arch hold still, and nod when somebody comes through.
    this.machines.forEach((machine, i) => {
      machine.update(dt, 0, 0, 0)
      const { swivel, boom, stick, scoop } = this.arms[i]
      swivel.rotation.y = 0
      const pose = armTo(3.45 + .03 * Math.sin(time * 1.3 + i), 6.15)
      boom.rotation.x = pose.boom; stick.rotation.x = pose.stick; scoop.rotation.x = -.9 - pose.boom - pose.stick
    })
    const d = ((diggerAt.s - hero.s) % lapLength + lapLength) % lapLength
    this.reach += ((this.wave ? .5 + .5 * Math.sin(time * 5) : d < 46 || d > lapLength - 6 ? .5 + .5 * Math.sin(time * 2.4) : .1) - this.reach) * Math.min(1, dt * 3)
    this.digger.update(dt, 0, 0, 0, 1, { legs: 1 })
    const arm = this.arms[2]
    arm.swivel.rotation.y = .10 * Math.sin(time * .9)
    const pose = armTo(5.15 - 1.2 * this.lift, 1.75 + .75 * this.reach + 2.5 * this.lift)
    arm.boom.rotation.x = pose.boom; arm.stick.rotation.x = pose.stick; arm.scoop.rotation.x = -.5 - pose.boom - pose.stick + .5 * Math.sin(time * 3.1) * this.reach
    this.flicker = Math.max(0, this.flicker - dt)
    this.lampGlass.emissiveIntensity = 5 * this.power * (this.flicker > 0 && Math.sin(this.wind.value * 50) < .2 ? .1 : 1)
    if (this.night) this.burn(dt, false, eye)
  }
  /** The pots beside a jump go up. */
  fire(s: number, strong = 1) { this.jets.forEach((j, i) => { if (Math.abs(j.s - s) < 3) this.fires[i] = Math.max(this.fires[i] ?? 0, strong) }) }
  /** How high the pots burn when nobody jumps. */
  embers = .16
  private readonly from = new T.Vector3()
  private readonly way = new T.Vector3()
  private burn(dt: number, warm: boolean, eye?: T.Vector3) {
    const { flames } = this
    if (!flames) return
    flames.seconds.value += dt
    flames.begin()
    this.glow?.begin()
    if (eye) this.shine(eye)
    this.jets.forEach((j, i) => {
      const f = this.fires[i] = Math.max(this.embers, (this.fires[i] ?? 0) - dt * .75), t = flames.seconds.value
      const tall = 5.2 * f + .25 * Math.sin(t * 19 + i * 3) * f
      flames.burn(this.from.set(j.x, j.y + .70, j.z), this.way.set(.07 * Math.sin(t * 3 + i), 1, .07 * Math.cos(t * 2.3 + i)).normalize(), tall, .20 + .30 * f, 0xff7a1c, .55 + .8 * f, { lot: i * 7, ragged: 1.4, white: .5 })
      lampField.add(j.x, j.y + 1 + tall * .4, j.z, 9 + 9 * f, 0xff8a3a, 1.2 + 5 * f)
      this.glow?.add(j.x, j.y + 1 + tall * .4, j.z, 9 + 9 * f, 0xff8a3a, .8 + 2.2 * f, false)
    })
    flames.end(warm)
    this.glow?.end(warm)
  }
  /** The towers near the lens light the lane, each as bright as it burns just now. */
  private shine(eye: T.Vector3) {
    this.towers.forEach(([x, y, z], i) => {
      const lit = this.lit(i)
      if (lit < .02 || (x - eye.x) ** 2 + (z - eye.z) ** 2 > 88 ** 2) return
      const [px, py, pz] = this.pools[i]
      lampField.add(px, py, pz, 38, 0xffe3b4, 5.5 * lit)
      this.glow?.add(x, y, z, 5, 0xffe6bd, 1.1 * lit, false)
    })
  }
  /** They come on one by one, and stutter when they go. */
  private lit(i: number) { const n = this.towers.length, on = clamp(this.power * (n + 2) - i); return on * (this.flicker > 0 ? (Math.sin(this.wind.value * (40 + i * 3)) > .2 ? 1 : .1) : 1) }
  flicker = 0
}
void clamp; void m
