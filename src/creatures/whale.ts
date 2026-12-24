import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from '../fast-normals'
import type { SkyLight } from '../sky'
import type { Track } from '../types'
import { lots, type Car } from './flock'
import type { Terrain } from './pasture'
import { sightOf } from './seals'
import { Splashes } from './splash'

// A humpback off the shore. It comes up to breathe where the road looks out over the
// sea: a cloud of breath as high as a house, the long back rolling over like a
// wheel, and last of all the tail.

const turn = 2 * Math.PI
/** The body is bent round a wheel that turns under the water. */
const wheel = 9.4, sink = 8.7, whole = 1.62
/** Larger than any humpback, so that it is a whale from the road as well. */
const large = 1.9

export interface Offing { x: number; z: number; ax: number; viewX: number; viewZ: number }
/** Open water where a driver sees it longest, and where he is when it comes into view. */
export function offingFor(track: Track, terrain: Terrain): Offing | undefined {
  let best: Offing | undefined, worth = 26, low = Infinity, high = -Infinity
  for (let d = 0; d < track.length; d += 40) { const { x } = track.at(d).position; low = Math.min(low, x); high = Math.max(high, x) }
  for (let x = low - 260; x <= high + 260; x += 45) {
    const shore = terrain.shoreline(x), out = terrain.height(x, shore + 90) < terrain.height(x, shore - 90) ? 1 : -1
    for (const far of [80, 130]) {
      const z = shore + out * far
      if ([-40, 0, 40].some(l => terrain.height(x + l, z) > -.8)) continue
      const sight = sightOf(track, terrain, x, 1.4, z, 110, 430, 20)
      if (sight.worth <= worth) continue
      const { position: p } = track.at(sight.from)
      worth = sight.worth
      best = { x, z, ax: out, viewX: p.x, viewZ: p.z }
    }
  }
  return best
}

// From the blowhole back to the root of the tail: the angle on the wheel, and how thick it is there.
const girth: readonly [number, number][] = [[0, .05], [.025, .42], [.08, .72], [.17, .98], [.30, 1.20], [.48, 1.32], [.68, 1.24], [.88, 1.02], [1.06, .76], [1.24, .50], [1.42, .33], [1.56, .24], [whole, .12]]
export function whaleShape() {
  const round = 18, at: number[] = [], tone: number[] = [], index: number[] = []
  girth.forEach(([a, r], k) => {
    for (let i = 0; i < round; i++) {
      const b = turn * i / round, side = Math.cos(b) * r * 1.12, up = Math.sin(b) * r, far = wheel + up
      // The head leads: it lies at the front of the wheel's turn.
      at.push(side, far * Math.cos(a), -far * Math.sin(a))
      const t = .85 + .3 * Math.sin(a * 23 + i) * Math.sin(i * 2.3 + a * 9)
      tone.push(t, t, t)
    }
    if (k) for (let i = 0; i < round; i++) { const p = (k - 1) * round + i, n = (k - 1) * round + (i + 1) % round; index.push(p, p + round, n, n, p + round, n + round) }
  })
  const body = new T.BufferGeometry()
  body.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  body.setAttribute('color', new T.Float32BufferAttribute(tone, 3))
  body.setIndex(index)
  fastNormals(body)
  /** A flat thing on the wheel: outline points (across, out from the back), some thickness. */
  const plate = (a: number, lean: number, points: readonly [number, number][], thick: number) => {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), g = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: thick * .7, bevelThickness: thick * .8, bevelSegments: 2, curveSegments: 4 })
    g.translate(0, 0, -thick / 2).rotateX(lean)
    g.applyMatrix4(new T.Matrix4().makeRotationX(-a).multiply(new T.Matrix4().makeTranslation(0, wheel, 0)))
    g.deleteAttribute('uv')
    g.setAttribute('color', new T.Float32BufferAttribute(new Array(3 * g.attributes.position.count).fill(.9), 3))
    return g
  }
  // The small hooked fin far back on a humpback, standing along the body.
  const fin = plate(.98, 0, [[-.55, .7], [.42, .7], [.12, 1.02], [-.30, 1.34], [-.46, 1.36], [-.40, 1.05]], .10).applyMatrix4(new T.Matrix4())
  fin.applyMatrix4(new T.Matrix4().makeRotationX(.98)).translate(0, -wheel, 0).rotateY(-Math.PI / 2).translate(0, wheel, 0).applyMatrix4(new T.Matrix4().makeRotationX(-.98))
  const half: [number, number][] = [[.16, -.35], [.55, .10], [1.25, .42], [2.05, .52], [2.42, .95], [1.75, 1.02], [1.05, 1.10], [.45, 1.22], [0, 1.02]]
  // The flukes stand up as the tail comes over: that is how it goes down.
  const fluke = plate(whole - .03, -.35, [...half, ...half.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])], .10)
  return mergeGeometries([body, fin, fluke].map(p => p.index ? p.toNonIndexed() : p))!
}

const puffs = 7
const breath: Record<SkyLight, readonly [number, number, number]> = { day: [.86, .91, .95], sunset: [1.0, .70, .50], aurora: [.09, .15, .16], rain: [.40, .44, .47] }
/** Its breath: soft balls that stand towards the lens, rise, grow and drift away. */
function breathCloud(light: SkyLight, clock: T.Uniform<number>) {
  const material = new T.MeshBasicMaterial({ name: 'Whale breath', color: new T.Color(...breath[light]), transparent: true, depthWrite: false })
  material.customProgramCacheKey = () => 'whale-breath-1'
  material.onBeforeCompile = shader => {
    shader.uniforms.blown = clock
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      uniform float blown;
      varying vec3 vPuff;`)
      .replace('#include <project_vertex>', `
      float nth = float(gl_InstanceID), late = nth * .075, t = max(0., blown - late), rise = (1. - exp(-2.6 * t));
      vec3 middle = vec3(sin(nth * 2.4) * (.25 + .5 * t), (1.5 + 1.25 * nth) * rise + .3 * t, 0.) + vec3(-1.35, 0., -.55) * t * (.4 + .12 * nth);
      middle *= 1.9;
      float wide = 1.9 * (.75 + .24 * nth) * (.35 + 1.5 * (1. - exp(-1.5 * t)));
      vec4 mvPosition = modelViewMatrix * vec4(middle, 1.);
      mvPosition.xy += position.xy * 2. * wide;
      vPuff = vec3(position.xy * 2., t <= 0. ? 0. : (1. - smoothstep(.9, 3.1, t)));
      gl_Position = projectionMatrix * mvPosition;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPuff;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float puffAt = length(vPuff.xy) + .12 * sin(vPuff.x * 7. + 2. * vPuff.y) * sin(vPuff.y * 6. - vPuff.x);
      diffuseColor.a *= .8 * vPuff.z * pow(max(0., 1. - puffAt), 1.25);`)
  }
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), material, puffs), m = new T.Matrix4()
  for (let i = 0; i < puffs; i++) mesh.setMatrixAt(i, m)
  mesh.name = 'Creatures · whale breath'
  mesh.frustumCulled = false
  return mesh
}

/** Seconds from one time up to the next. */
const every = 10.5, up = 6.2
export class Whale {
  readonly root = new T.Group()
  readonly x: number
  readonly z: number
  private readonly body: T.Mesh
  private readonly cloud: T.InstancedMesh
  private readonly blown = new T.Uniform(9)
  private readonly splashes: Splashes
  private random: () => number
  private clock = 0
  private began = -1
  private heading = 0

  constructor(private readonly at: Offing, light: SkyLight, private readonly seed: number) {
    this.x = at.x
    this.z = at.z
    this.random = lots(seed)
    this.body = new T.Mesh(whaleShape(), new T.MeshStandardMaterial({ name: 'Whale', color: new T.Color(.062, .074, .090), vertexColors: true, roughness: .36, metalness: 0 }))
    this.body.name = 'Creatures · whale'
    this.body.rotation.order = 'YXZ'
    this.body.scale.setScalar(large)
    this.cloud = breathCloud(light, this.blown)
    this.splashes = new Splashes(4, light, seed + 3)
    this.root.add(this.body, this.cloud, this.splashes.root)
    this.root.name = 'Creatures · whale'
    this.reset()
  }

  reset() {
    this.random = lots(this.seed)
    this.clock = every - 2.5
    this.began = -1
    this.blown.value = 9
    this.body.visible = this.cloud.visible = false
    this.splashes.reset()
  }

  step(dt: number, cars: readonly Car[] = []) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1)
    // It waits for somebody to look: half a second after a driver first sees the bay it blows.
    const next = Math.ceil(this.clock / every) * every
    if (this.clock % every > up + .8 && next - this.clock > .5 && cars.some(c => c.led && Math.hypot(c.x - this.at.viewX, c.z - this.at.viewZ) < 40)) this.clock = next - .5
    const { body, at, random } = this, was = this.clock % every, t = (this.clock += dt) % every, wave = Math.floor(this.clock / every)
    if (wave !== this.began && t < up) {
      this.began = wave
      // Out to sea on a slant, now one way and now the other, so that the tail stands broad against the light.
      const l = (random() - .5) * 34, way = random() < .5 ? -1 : 1
      this.heading = (at.ax > 0 ? 0 : Math.PI) + way * (.6 + .35 * random())
      body.position.set(at.x + l, -sink * large, at.z + (random() - .3) * 26 * at.ax)
      this.cloud.position.set(body.position.x - Math.sin(this.heading) * 2.6 * large, .8, body.position.z - Math.cos(this.heading) * 2.6 * large)
      this.blown.value = 0
      this.splashes.at(this.cloud.position.x, 0, this.cloud.position.z, 3.6)
    }
    this.blown.value += dt
    this.cloud.visible = this.blown.value < 3.9
    // From the head just under the surface to the tail gone.
    const s = t / up
    body.visible = this.began >= 0 && s < 1
    body.rotation.set(-.42 + (whole + .75) * s, this.heading, 0)
    const gone = up * (whole + .42 + .06) / (whole + .75)
    if (body.visible && was < gone && t >= gone) this.splashes.at(body.position.x, 0, body.position.z, 4.6)
    this.splashes.update(dt)
  }

  dispose() {
    this.splashes.dispose()
    this.cloud.dispose()
    for (const m of [this.body, this.cloud]) { m.geometry.dispose(); (m.material as T.Material).dispose() }
  }
}
