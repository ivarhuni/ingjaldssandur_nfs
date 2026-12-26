import * as T from 'three'
import { aloft } from './aloft'
import { Grain } from './grains'
import { hayFall } from './hay-fall'
import { paintedGLSL } from './lamp-light'
import { fieldGLSL } from './meadow-field'
import { planGLSL } from './meadow-plan'
import { nearPlan } from './meadow-size'

// What a car carries home from the field: paint, glass, plates and people stay
// clean. Long tall grass leaves at most three cut straws along the front edge.
// Only a bale that bursts over the car itself lays a mop of hay on the whole of
// it, and that joke is over within five seconds, the straws going one by one.
// Hay comes down on it through hay-fall.ts.

/** Cars that can wear one, clumps of hay on each, straws in a clump, and the straws that catch along the nose. */
export const heads = 8, clumps = 26, straws = 32, caught = 3
/** Seconds a mop of hay stays, and how long before that it begins to go. */
export const mopFor = 5, mopGoes = 1.6
/** Squares of the map of a car seen from above. */
const across = 16, along = 36
const none = -99

/** How high a car is, seen from above in its own metres. Cells that nothing covers hold a very low number. */
export interface TopMap { readonly x0: number, readonly z0: number, readonly wide: number, readonly long: number, readonly heights: Float32Array }
export function topMap(root: T.Object3D, half: number, reach: number): TopMap {
  const heights = new Float32Array(across * along).fill(none), wide = 2 * half / across, long = 2 * reach / along
  const inverse = new T.Matrix4().copy(root.matrixWorld).invert(), toCar = new T.Matrix4(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), box = new T.Box3(), size = new T.Vector3()
  root.traverseVisible(node => {
    const mesh = node as T.Mesh, at = mesh.isMesh ? mesh.geometry?.attributes.position : undefined
    if (!at || (mesh as unknown as T.InstancedMesh).isInstancedMesh || (mesh.geometry as T.InstancedBufferGeometry).isInstancedBufferGeometry) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    toCar.multiplyMatrices(inverse, mesh.matrixWorld)
    box.copy(mesh.geometry.boundingBox!).applyMatrix4(toCar).getSize(size)
    // Beams, dust and halos belong to the air around the car.
    if (size.x > 4 || size.y > 4 || size.z > 8 || size.x < .12) return
    const { index } = mesh.geometry, count = (index ? index.count : at.count) / 3, step = Math.max(1, Math.floor(count / 6000))
    for (let t = 0; t < count; t += step) {
      const [i, j, k] = [3 * t, 3 * t + 1, 3 * t + 2].map(n => index ? index.getX(n) : n)
      a.fromBufferAttribute(at, i).applyMatrix4(toCar); b.fromBufferAttribute(at, j).applyMatrix4(toCar); c.fromBufferAttribute(at, k).applyMatrix4(toCar)
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z), middle = (a.y + b.y + c.y) / 3
      const put = (u: number, v: number, y: number) => { if (u >= 0 && v >= 0 && u < across && v < along) heights[v * across + u] = Math.max(heights[v * across + u], y) }
      put(Math.floor(((a.x + b.x + c.x) / 3 + half) / wide), Math.floor(((a.z + b.z + c.z) / 3 + reach) / long), middle)
      if (Math.abs(area) < wide * long * .5) continue
      const u0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) + half) / wide)), u1 = Math.min(across - 1, Math.floor((Math.max(a.x, b.x, c.x) + half) / wide))
      const v0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) + reach) / long)), v1 = Math.min(along - 1, Math.floor((Math.max(a.z, b.z, c.z) + reach) / long))
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const x = (u + .5) * wide - half, z = (v + .5) * long - reach
        const q = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area, r = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
        if (q >= 0 && r >= 0 && q + r <= 1) put(u, v, a.y + q * (b.y - a.y) + r * (c.y - a.y))
      }
    }
  })
  return { x0: -half, z0: -reach, wide, long, heights }
}
/** The height at a place on the car, and undefined beside it. Small holes are closed by what lies round them. */
export function topAt({ x0, z0, wide, long, heights }: TopMap, x: number, z: number) {
  const u = Math.floor((x - x0) / wide), v = Math.floor((z - z0) / long)
  let sum = 0, n = 0, best = none
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    if (u + i < 0 || v + j < 0 || u + i >= across || v + j >= along) continue
    const y = heights[(v + j) * across + u + i]
    if (y === none) continue
    if (!i && !j) best = y
    sum += y; n++
  }
  return best > .15 ? best : n > 3 && sum / n > .3 ? sum / n : undefined
}

/** Where things catch, best first: along the front edge, in the corner below the windscreen, then on the roof and everywhere. */
function perches(map: TopMap, half: number, reach: number, random: () => number) {
  const found: { x: number, y: number, z: number, nx: number, ny: number, nz: number, worth: number }[] = []
  for (let k = 0; k < 420; k++) {
    const x = (random() * 2 - 1) * half * .86, z = (random() * 2 - 1) * reach * .92, y = topAt(map, x, z)
    if (y === undefined) continue
    const l = topAt(map, x - .14, z) ?? y, r = topAt(map, x + .14, z) ?? y, f = topAt(map, x, z - .16) ?? y - .3, b = topAt(map, x, z + .16) ?? y - .3
    const sx = (l - r) / .28, sz = (f - b) / .32, len = Math.hypot(sx, 1, sz)
    if (Math.abs(sx) > 1.6) continue
    // A step up behind it holds the hay, and so does the edge that met the field first.
    const corner = Math.min(1, Math.max(0, b - y) * 3), nose = z < -reach * .62 ? .9 : 0
    // At the back the highest edge: a roof, a wing, a load.
    const crest = z > .1 * reach ? .8 * y + 2 * Math.max(0, y - b) : 0
    found.push({ x, y, z, nx: sx / len, ny: 1 / len, nz: sz / len, worth: corner + nose + Math.min(2.4, crest) + .5 * random() })
  }
  found.sort((a, b) => b.worth - a.worth)
  // Not two on one spot, and by turns at the back and at the front: a driver sees his own car from behind.
  const kept: typeof found = [], free = (p: typeof found[number]) => kept.every(q => Math.hypot(q.x - p.x, q.z - p.z) > .24)
  for (let k = 0; k < clumps; k++) {
    const next = found.find(p => (k % 3 === 2 ? p.z < 0 : p.z > .1 * reach) && free(p)) ?? found.find(free)
    if (next) kept.push(next)
  }
  for (let k = 0; kept.length && kept.length < clumps; k++) kept.push(kept[k])
  return kept
}

/** Three places along the front edge, low and as far forward as there is anything. */
function edgeOf(map: TopMap, half: number, reach: number) {
  return [-.52, .13, .6].map(share => {
    const x = share * half
    for (let z = -reach; z < -reach * .6; z += .05) { const y = topAt(map, x, z); if (y !== undefined) return { x, y, z } }
    return undefined
  }).filter(p => !!p)
}

const vertexShader = /* glsl */`
  attribute vec4 perch;    // where it sits on the car, and the number of the car
  attribute vec4 way;      // which way it lies, and a lot of its own
  attribute vec2 turn;     // the load at which it is there, and how tall it stands
  uniform mat4 bodies1[${heads}];
  uniform vec4 loads[${heads}];     // hay, -, grass along the nose, metres a second
  uniform float pixel;
  varying vec3 tone;
  #include <common>
  #include <packing>
  #include <fog_pars_vertex>
  ${planGLSL(nearPlan)}
  ${fieldGLSL}
  #ifdef LAMPS
    ${paintedGLSL}
  #endif
  void main() {
    gl_Position = vec4(2.,2.,2.,1.);
    tone = vec3(0.);
    int who = int(perch.w);
    vec4 load = loads[who];
    #ifdef NOSE
      float here = smoothstep(turn.x,turn.x + .05,load.z);
    #else
      float here = smoothstep(turn.x,turn.x + .05,load.x);
    #endif
    if (here <= 0.) return;
    mat4 car = bodies1[who];
    float own = way.w, wind = min(1.,load.w * .024);
    vec3 at = perch.xyz, n;
    float flap = sin(now*(17. + 15.*own) + 40.*own) * wind;
    float t = position.y, len = turn.y * here, w = position.x;
    // It leans back with the wind, and its tip whips.
    vec3 lie = normalize(vec3(way.x + .25*flap,way.y * (1. - .55*wind),way.z + 1.1*wind));
    vec3 bow = vec3(0.,-.42,.25*wind) * t * t;
    at += (lie * t + bow) * len;
    at.x += .05 * flap * t * t;
    vec3 side = normalize(cross(lie,vec3(.13,1.,.21)));
    n = normalize(vec3(way.x*.35,1.,way.z*.35));
    #ifdef NOSE
      vec3 skin = mix(vec3(.17,.23,.05),vec3(.34,.35,.11),fract(own*17.7)) * (.62 + .5*t);
    #else
      vec3 skin = mix(vec3(.50,.36,.11),vec3(.78,.61,.27),fract(own*13.1)) * (.62 + .5*t);
    #endif
    vec3 place = (car * vec4(at,1.)).xyz;
    float range = distance(place,cameraPosition);
    if (range > 70.) return;
    place += normalize(mat3(car) * side) * w * max(.0105,pixel * range * .85) * (1. - .7*t);
    n = normalize(mat3(car) * n);
    float lit = litAt(place + n*.04), direct = abs(dot(n,sun));
    tone = petals * skin * mix(vec3(.46,.54,.68),vec3(.70 + .42*direct),lit);
    #ifdef LOW_SUN
      float through = max(0.,dot(normalize(place - cameraPosition),sun));
      tone += skin * sunlight * lit * .8 * through*through*through*through;
    #endif
    #ifdef LAMPS
      tone += underLamps(skin * .8,place,vec3(0.),0.,1.7);
    #endif
    vec4 mvPosition = viewMatrix * vec4(place,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const fragmentShader = /* glsl */`
  varying vec3 tone;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(tone,1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** A straw of three pieces. */
function strand() {
  const at = [-1, 0, 0, 1, 0, 0, -1, .4, 0, 1, .4, 0, -1, .75, 0, 1, .75, 0, 0, 1, 0]
  return { at, index: [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6] }
}

type Head = { car: T.Object3D, /** What rocks on the springs. */ frame: T.Object3D, x: number, z: number, /** The mop when it fell, and its seconds. */ fell: number, age: number, hay: number, grass: number, owed: number }
type Wearer = { root: T.Object3D, half: number, reach: number }
/** The part of a car that rocks on its springs: whatever holds most of it. */
function bodyOf(root: T.Object3D) {
  let best = root, most = 0
  for (const child of root.children) {
    let n = 0
    child.traverse(o => { if ((o as T.Mesh).isMesh) n++ })
    if (n > most && child.type === 'Group') { most = n; best = child }
  }
  return best
}
const place = new T.Vector3()
const strawColours = [0xc9ad66, 0xb79a55, 0xd8c386, 0xa9a058]

export class MeadowWigs {
  readonly root = new T.Group()
  private readonly list: (Head | undefined)[] = Array.from({ length: heads })
  private readonly uniforms = { bodies1: { value: Array.from({ length: heads }, () => new T.Matrix4()) }, loads: { value: Array.from({ length: heads }, () => new T.Vector4()) } }
  private readonly layers: { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>, each: number, lists: T.InstancedBufferAttribute[] }[]
  private seed = 40961
  private random = () => { this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0; return ((this.seed ^ this.seed >>> 15) >>> 0) / 4294967296 }

  constructor(shared: Record<string, T.IUniform>, defines: Record<string, number>) {
    this.root.name = 'Meadow | hay on the cars'
    this.layers = ([[clumps * straws, {}], [caught, { NOSE: 1 }]] as const).map(([each, own], k) => {
      const { at, index } = strand()
      const geometry = new T.InstancedBufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3))
      geometry.setIndex(index)
      const lists = [4, 4, 2].map(size => new T.InstancedBufferAttribute(new Float32Array(heads * each * size), size))
      ;['perch', 'way', 'turn'].forEach((name, i) => geometry.setAttribute(name, lists[i]))
      geometry.instanceCount = 0
      const material = new T.ShaderMaterial({ name: k ? 'Meadow straws on the nose' : 'Meadow hay on cars', side: T.DoubleSide, lights: true, fog: true, toneMapped: false, defines: { ...defines, ...own }, vertexShader, fragmentShader,
        uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...T.UniformsUtils.clone(T.UniformsLib.lights), ...shared, ...this.uniforms } })
      const mesh = new T.Mesh(geometry, material)
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false
      // Every matrix is this picture's own by now.
      mesh.onBeforeRender = () => {
        this.list.forEach((h, i) => { if (h) this.uniforms.bodies1.value[i].copy(h.frame.matrixWorld) })
        material.uniformsNeedUpdate = true
      }
      this.root.add(mesh)
      return { mesh, each, lists }
    })
  }

  /** How much a car wears, for whoever wants to know. */
  worn(car: T.Object3D) { const h = this.list.find(h => h?.car === car); return h ? { hay: h.hay, grass: h.grass } : undefined }

  /** Its own mop for each car, cut to its shape, and the three places along its nose. */
  private measure(slot: number, { root, half, reach }: Wearer) {
    root.updateWorldMatrix(true, true)
    const map = topMap(bodyOf(root), half, reach), spots = perches(map, half, reach, this.random), edge = edgeOf(map, half, reach), { random } = this
    if (!spots.length) return
    const [hay, nose] = this.layers
    for (let i = 0; i < hay.each; i++) {
      const [perch, way, turn] = hay.lists, n = slot * hay.each + i, c = Math.floor(i / straws), s = spots[c], a = 6.2832 * random(), q = Math.sqrt(random()), dx = Math.cos(a) * q, dz = Math.sin(a) * q
      perch.setXYZW(n, s.x + dx * .13, s.y - .02 - (dx * s.nx + dz * s.nz) * .13 / Math.max(.4, s.ny), s.z + dz * .13, slot)
      // A clump is a nest: the straws lie across each other and stick out at its rim.
      const b = a + 2.6 * (random() - .5), lift = .25 + .75 * (1 - q) * random()
      way.setXYZW(n, Math.cos(b) + s.nx * .5, lift + s.ny * .3, Math.sin(b) + s.nz * .5, random())
      turn.setXY(n, (c + .95 * random()) / clumps * .94, (.17 + .25 * random()) * (s.z > .1 * reach ? 1.35 : 1))
    }
    for (let i = 0; i < caught; i++) {
      const [perch, way, turn] = nose.lists, n = slot * caught + i, s = edge[i]
      // It hangs over the front edge with both ends, and lies along it.
      perch.setXYZW(n, s?.x ?? 0, (s?.y ?? 0) - .015, (s?.z ?? 0) + .03, slot)
      way.setXYZW(n, random() < .5 ? -1 : 1, .10 + .12 * random(), -.35 - .3 * random(), random())
      turn.setXY(n, s ? .3 + .2 * i : 9, .16 + .08 * random())
    }
    for (const { each, lists } of this.layers) for (const list of lists) { list.addUpdateRange(slot * each * list.itemSize, each * list.itemSize); list.needsUpdate = true }
  }

  /** Tall grass it has driven through: 0 to 1, a hundred metres of it is a whole one. */
  gather(root: T.Object3D, grass: number) {
    const h = this.list.find(h => h?.car === root)
    if (h) h.grass = Math.min(1, h.grass + grass)
  }

  /** Once a step of the race, after the cars have moved. One new car is measured in a picture. */
  update(cars: readonly Wearer[], dt: number) {
    const { list, uniforms: { loads }, random } = this
    let fresh = 1, mops = 0, noses = 0
    // A picture painted again with no time gone by (a pause, another size of window) spends nothing: no hay falls, slides off or ages.
    const live = dt > 0, falls = live ? hayFall.take() : [], grains = aloft.air?.grains, start = aloft.air?.seconds ?? 0
    for (const wearer of cars) {
      let i = list.findIndex(h => h?.car === wearer.root)
      if (i < 0) {
        i = list.findIndex(h => !h)
        if (i < 0 || !fresh) continue
        fresh--
        place.setFromMatrixPosition(wearer.root.matrixWorld)
        list[i] = { car: wearer.root, frame: bodyOf(wearer.root), x: place.x, z: place.z, fell: 0, age: 0, hay: 0, grass: 0, owed: 0 }
        this.measure(i, wearer)
      }
      const h = list[i]!, m = wearer.root.matrixWorld, e = m.elements
      place.setFromMatrixPosition(m)
      const vx = place.x - h.x, vz = place.z - h.z, way = Math.hypot(vx, vz), speed = dt > 0 && way < 12 ? way / dt : 0
      h.x = place.x; h.z = place.z
      // Over the car, not beside it: in its own metres, and as far round its outline as a bale reaches that meets the bumper.
      for (const f of falls) {
        const dx = f.x - place.x, dz = f.z - place.z
        if (Math.abs(dx * e[0] + dz * e[2]) > wearer.half + .9 || Math.abs(dx * e[8] + dz * e[10]) > wearer.reach + .9) continue
        h.fell = Math.min(1, h.hay + f.much * (1 - .5 * h.hay))
        h.age = 0
      }
      if (live && h.fell) {
        const was = h.hay
        h.hay = h.fell * Math.min(1, Math.max(0, (mopFor - h.age) / mopGoes))
        if (h.age >= mopFor) h.fell = h.hay = 0
        h.age += dt
        h.owed += Math.max(0, was - h.hay) * clumps
        if (grains) for (; h.owed >= 1; h.owed--) {
          const s = random() * 2 - 1
          grains.add(Grain.Straw, place.x + e[0] * s * .7, place.y + 1.1 + .4 * random(), place.z + e[2] * s * .7, start, vx / dt * (.5 + .3 * random()) + s * 1.5, 1 + 2.2 * random(), vz / dt * (.5 + .3 * random()) + s, .08 + .10 * random(), 7 + 6 * random(), strawColours[Math.floor(random() * 4)], random(), place.y)
        }
      }
      // On the road the wind takes the three off again, the last one first.
      if (live) h.grass *= Math.exp(-Math.min(2.2, (speed / 42) ** 2) * .05 * dt)
      const { visible } = wearer.root
      if (h.hay > .004) mops = Math.max(mops, i + 1)
      if (h.grass > .3) noses = Math.max(noses, i + 1)
      loads.value[i].set(visible ? h.hay : 0, 0, visible ? h.grass : 0, speed || loads.value[i].w * (live ? 0 : 1))
    }
    for (const [k, { mesh, each }] of this.layers.entries()) { const worn = k ? noses : mops; mesh.visible = worn > 0; mesh.geometry.instanceCount = worn * each }
  }

  /** Every car measured at once, behind the loading screen, so that no picture of the race has to. */
  fit(cars: readonly Wearer[]) { for (let i = 0; i < Math.min(heads, cars.length); i++) this.update(cars, 0) }

  /** Clean cars for a new race. */
  reset() { for (const h of this.list) if (h) h.fell = h.age = h.hay = h.grass = h.owed = 0; hayFall.take(); this.seed = 40961 }

  dispose() { for (const { mesh } of this.layers) { mesh.geometry.dispose(); mesh.material.dispose() } }
}
