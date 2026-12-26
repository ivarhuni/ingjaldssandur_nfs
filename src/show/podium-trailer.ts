import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { drain, type Steps } from '../steps'
import { asOne, box, rod, weldSteps, type Part } from './parts'

// The podium of the valley: a farm's flatbed with three steps built on it, for
// the three first machines, side by side with their noses out. Planed boards,
// red enamel, a string of bulbs along every step and bunting overhead.

/** Where each of the three stands on the bed, in the trailer's own axes. Its long side looks along +z. */
export const steps = [{ x: 0, y: 1.5, w: 3.7 }, { x: -3.72, y: 1.16, w: 3.62 }, { x: 3.72, y: .98, w: 3.62 }] as const
const deck = .72, deep = 5.2, long = 11.3, poleTall = 4.9
const medals = [0xf7b410, 0xcfdbe6, 0xb85f28] as const

const lots = (seed: number) => () => (seed = Math.imul(seed, 48271) % 2147483647, seed < 0 && (seed += 2147483646), seed / 2147483647)

/** Long grain with a knot here and there, drawn once from numbers. */
function* grainSteps(): Steps<Uint8Array<ArrayBuffer>> {
  const w = 256, h = 256, data = new Uint8Array(w * h * 4), lot = lots(5)
  const waves = Array.from({ length: 9 }, () => [lot() * 6.28, 2 + Math.floor(lot() * 26), .25 + lot()])
  const knots = Array.from({ length: 5 }, () => [lot() * w, lot() * h, 5 + lot() * 8])
  for (let y = 0; y < h; y++) {
    if (y % 16 === 15) yield
    for (let x = 0; x < w; x++) {
    let bend = 0, ring = 0
    for (const [kx, ky, r] of knots) {
      const dx = Math.min(Math.abs(x - kx), w - Math.abs(x - kx)) / r, dy = Math.min(Math.abs(y - ky), h - Math.abs(y - ky)) / (r * 2.6), d = dx * dx + dy * dy
      bend += 7 * Math.exp(-d * .6) * Math.sign(x - kx)
      ring += Math.exp(-d * 3)
    }
    let v = 0
    for (const [phase, k, a] of waves) v += a * Math.sin((x + bend) / w * 6.28318 * k + phase + .5 * Math.sin(y / h * 6.28318 + phase))
    const tone = Math.max(0, Math.min(1, .78 + v * .035 - ring * .42)), i = (y * w + x) * 4
    data[i] = 255 * tone
    data[i + 1] = 255 * tone * (.985 - .06 * ring)
    data[i + 2] = 255 * tone * (.95 - .12 * ring)
    data[i + 3] = 255
    }
  }
  return data
}
function grainMap(data: Uint8Array<ArrayBuffer>) {
  const texture = new T.DataTexture(data, 256, 256)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** 1, 2 and 3 as tall white figures with a dark edge. A page without a canvas gets a plain plate. */
function figures() {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const c = canvas.getContext('2d')
  if (!c) return
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'italic 800 250px "Barlow Condensed", "Arial Narrow", sans-serif'
  c.lineJoin = 'round'
  for (let i = 0; i < 3; i++) {
    c.lineWidth = 26
    c.strokeStyle = '#1b120a'
    c.strokeText(String(i + 1), 128 + i * 256, 138)
    c.fillStyle = '#ffffff'
    c.fillText(String(i + 1), 128 + i * 256, 138)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

interface Bed { boards: T.BufferGeometry; enamel: T.BufferGeometry; steel: T.BufferGeometry; rubber: T.BufferGeometry; coins: T.BufferGeometry; ribbon: T.BufferGeometry; planks: Uint8Array<ArrayBuffer>; poles: number[][] }
// The same trailer stands in every race: its shapes are made once and kept.
let bed: Bed | undefined

/** The slow part of the trailer, for a menu to do ahead. */
export function* podiumSteps(): Steps<void> { bed ??= yield* bedWork() }

function* bedWork(): Steps<Bed> {
  const wood: Part[] = [], enamel: Part[] = [], steel: Part[] = [], rubber: Part[] = [], lot = lots(17)
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

  // The chassis: two beams, outriggers under the boards and a bumper bar all round.
  const iron = 0x23272c, red = 0xb5121f
  for (const z of [-.62, .62]) {
    box(steel, iron, long + .5, .05, .17, 0, deck - .1, z)
    box(steel, iron, long + .5, .2, .022, 0, deck - .22, z)
    box(steel, iron, long + .5, .03, .17, 0, deck - .32, z)
  }
  for (let i = 0; i < 10; i++) box(steel, iron, .06, .12, deep - .2, -long / 2 + .5 + i * (long - 1) / 9, deck - .13, 0)
  for (const z of [-deep / 2, deep / 2]) box(enamel, red, long + .12, .17, .055, 0, deck - .065, z, .02)
  for (const x of [-long / 2, long / 2]) box(enamel, red, .055, .17, deep + .1, x, deck - .065, 0, .02)
  // Rope hooks along both edges.
  for (const z of [-1, 1]) for (let i = 0; i < 12; i++) {
    const hook = new T.TorusGeometry(.036, .009, 8, 16, Math.PI)
    steel.push({ geometry: hook.rotateX(Math.PI).translate(-long / 2 + .5 + i * (long - 1) / 11, deck - .15, z * (deep / 2 + .038)), colour: 0xaab0b6 })
  }

  // Boards of the bed, each with its own shade.
  const board = (x: number, y: number, z: number, w: number, d: number, thick = .045) =>
    box(wood, new T.Color(0xc99a62).offsetHSL((lot() - .5) * .016, (lot() - .5) * .08, (lot() - .5) * .085), w, thick, d, x, y, z, .009)
  for (let i = 0; i < 27; i++) board(0, deck, -deep / 2 + .095 + i * (deep - .19) / 26, long, .178)
  // Three steps, boarded across, each with a painted front.
  yield
  steps.forEach(({ x, y, w }, place) => {
    for (let i = 0; i < 24; i++) board(x, y - .024, -deep / 2 + .16 + i * (deep - .3) / 23, w, .196)
    const high = y - .05 - deck - .02
    box(enamel, medals[place], w - .03, high, .06, x, deck + .02 + high / 2, deep / 2 - .1, .02)
    box(enamel, medals[place], w - .03, high, .06, x, deck + .02 + high / 2, -deep / 2 + .1, .02)
    for (const side of [-1, 1]) box(enamel, red, .05, high, deep - .24, x + side * (w / 2 - .03), deck + .02 + high / 2, 0, .016)
    // A lip of bright metal that a wheel can ride over.
    box(steel, 0xc4cbd1, w, .03, .075, x, y - .012, deep / 2 - .06, .012)
  })

  yield
  // Six twin wheels on three axles.
  const profile = [[.20, .0], [.30, .012], [.375, .03], [.405, .062], [.41, .1], [.41, .17], [.405, .208], [.375, .24], [.30, .258], [.20, .27]].map(([r, z]) => new T.Vector2(r, z))
  const rim = [[0, .06], [.07, .05], [.085, .075], [.15, .12], [.19, .09], [.215, .03], [.215, 0]].map(([r, z]) => new T.Vector2(r, z))
  for (const x of [-1.02, 0, 1.02]) for (const side of [-1, 1]) for (const row of [0, .3]) {
    const place = (g: T.BufferGeometry) => g.rotateX(side * Math.PI / 2).translate(x, .41, side * (2.18 - row) + side * .135)
    rubber.push({ geometry: place(new T.LatheGeometry(profile, 44).translate(0, -.27, 0)), colour: 0x17181a })
    if (!row) {
      steel.push({ geometry: place(new T.LatheGeometry(rim, 36).translate(0, -.055, 0)), colour: 0xe8ecef })
      for (let k = 0; k < 8; k++) {
        const nut = new T.CylinderGeometry(.014, .014, .03, 6), a = k / 8 * Math.PI * 2
        steel.push({ geometry: place(nut.translate(.115 * Math.cos(a), .048, .115 * Math.sin(a))), colour: 0x8d959c })
      }
    }
  }
  for (const x of [-1.02, 0, 1.02]) rod(steel, 0x33383d, .055, v(x, .41, -2), v(x, .41, 2))
  for (const side of [-1, 1]) {
    // One long mudguard over the three.
    box(enamel, red, 3.3, .035, .7, 0, .885 - .19, side * 2.02, .014)
    for (const x of [-1.62, 1.62]) box(rubber, 0x101113, .03, .42, .62, x, .46, side * 2.05, .008)
  }
  yield
  // Drawbar, jack and ring at one end.
  for (const z of [-.55, .55]) rod(steel, iron, .055, v(-long / 2, deck - .2, z), v(-long / 2 - 1.75, .5, 0))
  rod(steel, 0x9aa2a9, .04, v(-long / 2 - 1.2, .92, .2), v(-long / 2 - 1.2, .05, .2))
  box(steel, 0x9aa2a9, .24, .025, .24, -long / 2 - 1.2, .03, .2)
  steel.push({ geometry: new T.TorusGeometry(.075, .026, 12, 28).rotateX(Math.PI / 2).translate(-long / 2 - 1.86, .5, 0), colour: 0x9aa2a9 })

  // Poles for the bunting.
  const poles = [[-long / 2 + .12, -deep / 2 + .12], [long / 2 - .12, -deep / 2 + .12], [-long / 2 + .12, deep / 2 - 1.5], [long / 2 - .12, deep / 2 - 1.5]]
  for (const [x, z] of poles) {
    rod(steel, 0xe9edf0, .034, v(x, deck, z), v(x, poleTall, z))
    steel.push({ geometry: new T.SphereGeometry(.07, 18, 12).translate(x, poleTall + .04, z), colour: medals[0] })
  }

  // A medal as big as a wheel hangs in front of every step.
  const coins: Part[] = [], ribbon: Part[] = []
  const coin = [[0, .055], [.47, .055], [.485, .075], [.545, .085], [.565, .07], [.565, -.03], [0, -.03]].map(([r, z]) => new T.Vector2(r, z))
  steps.forEach(({ x, y }, i) => {
    const size = i ? .92 : 1.1, z = deep / 2 + .1, low = deck - .17
    coins.push({ geometry: new T.LatheGeometry(coin, 64).rotateX(Math.PI / 2).scale(size, size, 1).translate(x, low, z), colour: medals[i] })
    for (let k = 0; k < 40; k++) coins.push({ geometry: new T.SphereGeometry(.019, 8, 6).translate(x + .515 * size * Math.cos(k / 20 * Math.PI), low + .515 * size * Math.sin(k / 20 * Math.PI), z + .085), colour: medals[i] })
    for (const side of [-1, 1]) {
      const band = new RoundedBoxGeometry(.2, y - low - .2, .02, 1, .008).rotateZ(side * -.34)
      ribbon.push({ geometry: band.translate(x + side * .24, low + (y - low) * .5 + .18, deep / 2 - .02), colour: side < 0 ? 0x1c5fc4 : 0xd8172a })
    }
  })
  yield
  const boards = yield* weldSteps(wood)
  // Grain runs along each board, a different stretch of it on every one.
  const { position, uv, normal } = boards.attributes
  for (let i = 0; i < position.count; i++) {
    const strip = Math.round(position.getZ(i) / .2)
    uv.setXY(i, (Math.abs(normal.getY(i)) > .5 ? position.getZ(i) : position.getY(i)) * 1.1 + strip * .37, position.getX(i) * .42 + strip * .29)
  }
  yield
  return {
    boards, enamel: yield* weldSteps(enamel), steel: yield* weldSteps(steel), rubber: yield* weldSteps(rubber),
    coins: yield* weldSteps(coins), ribbon: yield* weldSteps(ribbon), planks: yield* grainSteps(), poles,
  }
}

export class PodiumTrailer {
  readonly root = new T.Group()
  private readonly seconds = { value: 0 }

  constructor(private readonly night: boolean) {
    const { boards, enamel, steel, rubber, coins, ribbon, planks, poles } = bed ??= drain(bedWork())
    const put = (geometry: T.BufferGeometry, name: string, look: T.MeshStandardMaterialParameters) =>
      this.root.add(asOne(geometry, new T.MeshStandardMaterial({ name, vertexColors: true, ...look }), name))
    put(boards, 'Podium boards', { roughness: .74, map: grainMap(planks) })
    put(enamel, 'Podium enamel', { roughness: .26, metalness: .05, envMapIntensity: 1.2 })
    put(steel, 'Podium steel', { roughness: .42, metalness: .72 })
    put(rubber, 'Podium tyres', { roughness: .86 })
    put(coins, 'Podium medals', { roughness: .3, metalness: .5, envMapIntensity: 1.3 })
    put(ribbon, 'Podium ribbons', { roughness: .55 })
    const map = figures()
    if (map) {
      const plates = steps.map(({ x }, i) => {
        const size = i ? .92 : 1.1, g = new T.PlaneGeometry(.86 * size, .86 * size).translate(x - .02, deck - .17, deep / 2 + .162), { uv } = g.attributes
        for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 3)
        return g
      })
      const figure = new T.Mesh(mergeGeometries(plates), new T.MeshStandardMaterial({ name: 'Podium figures', map, transparent: true, roughness: .4, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: this.night ? .5 : .16, polygonOffset: true, polygonOffsetFactor: -2 }))
      figure.name = 'Podium figures'
      this.root.add(figure)
    }
    this.bulbs()
    this.bunting(poles)
    this.root.name = 'Podium trailer'
    this.root.visible = false
  }

  // Warm bulbs along the front of each step and the bed. They burn and do not run: the results stand before them.
  private bulbs() {
    const places: number[][] = []
    for (const { x, y, w } of steps) for (let i = 0; i < 13; i++) places.push([x - w / 2 + .14 + i * (w - .28) / 12, y - .085, deep / 2 - .055])
    for (let i = 0; i < 40; i++) places.push([-long / 2 + .12 + i * (long - .24) / 39, deck - .065, deep / 2 + .036])
    const geometry = new T.InstancedBufferGeometry(), ball = new T.SphereGeometry(.03, 12, 8)
    geometry.setIndex(ball.index)
    for (const key of ['position', 'normal']) geometry.setAttribute(key, ball.getAttribute(key))
    geometry.setAttribute('place', new T.InstancedBufferAttribute(new Float32Array(places.flat()), 3))
    geometry.instanceCount = places.length
    geometry.boundingSphere = new T.Sphere(new T.Vector3(), 8)
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({ name: 'Podium bulbs', toneMapped: false, uniforms: { power: { value: this.night ? 4.4 : 6 } },
      vertexShader: 'attribute vec3 place; varying vec3 n; void main() { n = normalMatrix*normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position + place,1.); }',
      fragmentShader: /* glsl */`
        uniform float power;
        varying vec3 n;
        void main() {
          float core = max(0.,normalize(n).z);
          gl_FragColor = vec4(mix(vec3(1.,.46,.12),vec3(1.,.86,.6),core)*power*(.35 + .65*core),1.);
          #include <colorspace_fragment>
        }
      ` }))
    mesh.name = 'Podium bulbs'
    this.root.add(mesh)
  }

  // Pennants on a slack line round three sides, moving in the valley's wind.
  private bunting(poles: number[][]) {
    const [a, b, c, d] = poles, points: number[] = [], colours: number[] = [], loose: number[] = [], normals: number[] = [], tint = new T.Color()
    const flags = [0xe02318, 0xffffff, 0x1f6fe0, 0xffc21c, 0x20b45c]
    let n = 0
    const push = (p: T.Vector3, hang: number, colour: number, way: T.Vector3) => {
      points.push(p.x, p.y, p.z)
      loose.push(hang)
      normals.push(-way.z, .15, way.x)
      tint.set(colour).toArray(colours, colours.length)
    }
    for (const [from, to, sag] of [[a, b, .8], [a, c, .3], [b, d, .3]] as const) {
      const p = (u: number) => new T.Vector3(from[0] + (to[0] - from[0]) * u, poleTall - .06 - sag * 4 * u * (1 - u), from[1] + (to[1] - from[1]) * u)
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]), count = Math.round(length / .42), way = p(1).sub(p(0)).normalize()
      for (let i = 0; i < 48; i++) {
        const l = p(i / 48), r = p((i + 1) / 48), up = new T.Vector3(0, .014, 0)
        for (const q of [l, r, r.clone().add(up), l, r.clone().add(up), l.clone().add(up)]) push(q, 0, 0xf4f4f0, way)
      }
      for (let i = 0; i < count; i++) {
        const l = p((i + .1) / count), r = p((i + .9) / count), tip = p((i + .5) / count), colour = flags[n++ % flags.length]
        tip.y -= .46
        push(l, 0, colour, way); push(tip, 1, colour, way); push(r, 0, colour, way)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    geometry.setAttribute('hang', new T.Float32BufferAttribute(loose, 1))
    const material = new T.MeshStandardMaterial({ name: 'Podium bunting', vertexColors: true, side: T.DoubleSide, roughness: .72 })
    material.onBeforeCompile = shader => {
      shader.uniforms.seconds = this.seconds
      shader.vertexShader = 'attribute float hang; uniform float seconds;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        float gust = sin(seconds*5.3 + position.x*2.1 + position.z*1.7) + .5*sin(seconds*9.1 + position.x*5.);
        transformed += vec3(-.10,.05,-.08)*hang*(.9 + .7*gust);`)
    }
    material.customProgramCacheKey = () => 'podium-bunting'
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'Podium bunting'
    mesh.castShadow = true
    this.root.add(mesh)
  }

  update(dt: number) { this.seconds.value += dt }
  reset() {
    this.seconds.value = 0
    this.root.visible = false
  }
}
