import * as T from 'three'
import { paintedGLSL } from './lamp-light'
import { fieldGLSL } from './meadow-field'
import { crowd, herbs, herbsAt, mown, species, type Herb } from './meadow-herbs'
import { planGLSL } from './meadow-plan'
import { nearPlan } from './meadow-size'
import { plant } from './meadow-plants'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

// The flowers near the lens, each a plant with petals. Which of them stand
// where is drawn from the drifts in meadow-herbs.ts, a square of eight metres
// at a time, and kept. The shader sets each on the ground the grass grows
// from, so none stands on a road or a roof, and hands over to the coloured
// tips of the grass where a petal gets smaller than a pixel.

const tile = 8
/** How far from the lens each kind is a plant of its own. The tall ones carry further, with a plainer model from `plain` metres on. */
const reach: Partial<Record<Herb, { far: number, plain?: number }>> = { lupine: { far: 58, plain: 15 }, angelica: { far: 110, plain: 22 }, meadowsweet: { far: 34 } }
const usual = 26, plainFrom = 9
/** Plants of one kind in one picture. */
const room = 5200
const each = 4

const vertexShader = /* glsl */`
  attribute vec4 tint;
  attribute vec4 seat;     // where it stands, a number of its own below 1 on top of the bits of the cars near it, its size
  uniform vec4 span;       // nearest and farthest metres, and how many metres it takes to come and go
  uniform float height;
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
    vec2 root = seat.xy;
    gl_Position = vec4(2.,2.,2.,1.);
    tone = vec3(0.);
    vec4 turf = turfAt(root);
    if (turf.a < .045) return;
    float ground = groundAt(root), own = fract(seat.z);
    float range = distance(vec3(root.x,ground,root.y),cameraPosition);
    float stand = smoothstep(span.x,span.x + span.z,range + span.z*own) * (1. - smoothstep(span.y - span.w,span.y,range + span.w*(own - .5)));
    if (span.x < 0.) stand = 1. - smoothstep(span.y - span.w,span.y,range + span.w*(own - .5));
    if (stand <= 0.) return;
    float size = seat.w * smoothstep(.0,.35,stand) * smoothstep(.03,.16,turf.a);
    vec4 lay = layAt(root), herb = herbAt(root);
    Touch hit = touched(root,ground,own,floor(seat.z));
    float a = 6.2832 * fract(own * 7.31), c = cos(a), s = sin(a);
    vec3 at = position * size;
    at.xz = mat2(c,s,-s,c) * at.xz;
    vec3 n = normal;
    n.xz = mat2(c,s,-s,c) * n.xz;
    float up = max(0.,at.y), top = height * size, t = up / max(.01,top);
    vec3 wind = windAt(root,own);
    vec2 lean = (wind.xy * .42 + lay.yz * .25 + vec2(sin(own*61.),cos(own*47.)) * .16) * (1. - .7*hit.pressed) + hit.push * .8;
    float l = dot(lean,lean), curl = inversesqrt(1. + .85*l*t*t);
    at.xz += lean * t * curl * up;
    at.y *= curl;
    at.y *= min(1. - .72*hit.pressed,min(hit.most,underSight(root,ground)) / max(.09,top));
    at += vec3(root.x,ground + .36*lay.x*herb.g*(1. - hit.pressed),root.y);
    vec3 toEye = normalize(cameraPosition - at);
    n = normalize(n + vec3(lean.x,0.,lean.y) * t * .6);
    if (dot(n,toEye) < 0.) n = -n;
    // Kept as the display shows them. Squares are near enough to its curve.
    vec3 skin = tint.rgb * tint.rgb;
    float lit = litAt(vec3(root.x,ground + top*.7,root.y));
    float direct = max(0.,dot(n,sun)), through = max(0.,-dot(n,sun)) * tint.a;
    // Leaves near the ground stand in the shade of the grass.
    float deep = mix(.42,1.,smoothstep(.0,.55,up / max(.1,turf.a * .5)));
    vec3 day = petals * (.50 + .62*direct*lit + .55*through*lit) * mix(vec3(.62,.72,.92),vec3(1.),lit);
    tone = skin * day * deep;
    #ifdef LOW_SUN
      float glow = max(0.,dot(-toEye,sun));
      glow *= glow * glow;
      tone += skin * sunlight * lit * glow * tint.a * .8;
    #endif
    #ifdef LAMPS
      tone += underLamps(skin,at,n,0.,1.2);
    #endif
    vec4 mvPosition = viewMatrix * vec4(at,1.);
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

type Plants = readonly { readonly kind: number, readonly seats: Float32Array }[]
/** What stands in one square, and how high it lies. Nothing is drawn of a square until it is sown. */
type Bed = { readonly y: number, /** no farther than this can anything in it be seen */ readonly far: number, plants?: Plants }
type Layer = { kind: number, geometry: T.InstancedBufferGeometry, seats: T.InstancedBufferAttribute, near: number, far: number, count: number, mesh: T.Mesh }
const box = new T.Box3()
/** Squares round the lens, the nearest first. */
function around(far: number) {
  const n = Math.ceil(far / tile) + 1, list: { i: number, j: number, away: number }[] = []
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const away = Math.hypot(i, j) * tile
    if (away < far + 1.42 * tile) list.push({ i, j, away })
  }
  return list.sort((a, b) => a.away - b.away)
}
/** What does not grow on the bank of the river is never seen from farther than this. */
const inland = Math.max(...herbs.filter(kind => kind !== 'angelica').map(kind => reach[kind]?.far ?? usual))

export class MeadowFlowers {
  readonly root = new T.Group()
  private readonly layers: Layer[] = []
  private readonly beds = new Map<number, Bed>()
  private readonly land
  private readonly origin: T.Vector2
  private readonly river: number
  private readonly far: number
  private readonly squares: ReturnType<typeof around>

  constructor(track: Track, shared: Record<string, T.IUniform>, defines: Record<string, number>) {
    this.land = terrainFor(track)
    this.origin = shared.origin.value
    this.river = this.land.streams[0]?.width ?? 5
    this.root.name = 'Meadow | flowers'
    for (const kind of herbs) {
      const { far = usual, plain = plainFrom } = reach[kind] ?? {}
      for (const [near, end, rough] of [[-1, plain + 3, false], [plain - 3, far, true]] as const) {
        const { geometry, height } = plant(kind, rough)
        const seats = new T.InstancedBufferAttribute(new Float32Array(room * each), each).setUsage(T.DynamicDrawUsage)
        geometry.setAttribute('seat', seats)
        geometry.instanceCount = 0
        const material = new T.ShaderMaterial({ name: 'Meadow flowers', side: T.DoubleSide, lights: true, fog: true, toneMapped: false, defines, vertexShader, fragmentShader,
          uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...T.UniformsUtils.clone(T.UniformsLib.lights), ...shared,
            span: { value: new T.Vector4(near, end, 5, !rough ? 5 : Math.min(18, end * .32)) }, height: { value: height } } })
        const mesh = new T.Mesh(geometry, material)
        mesh.name = 'Meadow | ' + kind
        mesh.frustumCulled = mesh.matrixAutoUpdate = false
        this.root.add(mesh)
        this.layers.push({ kind: species.indexOf(kind), geometry, seats, near, far: end, count: 0, mesh })
      }
    }
    this.far = Math.max(...this.layers.map(l => l.far))
    this.squares = around(this.far)
  }

  /** What stands in one square of the valley. The same every time. */
  bed(i: number, j: number): Plants {
    const { land, origin } = this, found: number[][] = species.map(() => [])
    let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 0x5bd1e995) >>> 0
    const random = () => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return ((seed ^ seed >>> 14) >>> 0) / 4294967296 }
    for (let k = 0; k < 5; k++) random()
    const mid = (i + .5) * tile, across = (j + .5) * tile, height = land.height(mid, across)
    if (height < 3.2 || height > 200) return []
    // Within the reach of the queries a corner may still be nearer than the middle.
    const road = land.roadEdge(mid, across), water = land.nearbyRiver(mid, across) - this.river, crop = mown(mid + origin.x, across + origin.y) ? 1 : 0
    // The drifts are wide enough to be read off every other metre.
    for (let b = 0; b < tile; b += 2) for (let a = 0; a < tile; a += 2) {
      const x = i * tile + a + 1, z = j * tile + b + 1
      const edge = road > 22 ? 14 : Math.min(14, land.roadEdge(x, z)), bank = water > 14 ? 7 : Math.min(7, land.nearbyRiver(x, z) - this.river)
      if (edge < .3 || bank < 1.2) continue
      const share = herbsAt(x + origin.x, z + origin.y, { road: edge, river: bank, height, crop })
      for (const [n, kind] of herbs.entries()) {
        const amount = share[n + 1] * crowd[kind] * 4 * (.5 + random())
        if (amount < .08) continue
        for (let k = Math.floor(amount + random()); k > 0; k--) found[n + 1].push(x + random() * 2.5 - 1.25, z + random() * 2.5 - 1.25, .998 * random(), .74 + .5 * random())
      }
    }
    return found.flatMap((list, kind) => list.length ? [{ kind, seats: new Float32Array(list) }] : [])
  }

  /** The plants this lens can see. fresh is how many new squares may be sown for one picture. */
  prepare(eye: T.Vector3, frustum: T.Frustum, company: (x: number, z: number, tile: number) => number, fresh = 5) {
    const { layers, land, beds, far, squares } = this, i0 = Math.floor(eye.x / tile), j0 = Math.floor(eye.z / tile)
    for (const layer of layers) layer.count = 0
    if (beds.size > 9000) beds.clear()
    for (const { i: di, j: dj } of squares) {
      const i = i0 + di, j = j0 + dj, x = i * tile, z = j * tile
      // Small enough for a whole number, and no two places of one valley share it.
      const key = (i & 32767) * 32768 + (j & 32767)
      let bed = beds.get(key)
      if (bed?.plants && !bed.plants.length) continue
      const away = Math.hypot(Math.max(x - eye.x, eye.x - x - tile, 0), Math.max(z - eye.z, eye.z - z - tile, 0))
      if (away > (bed?.far ?? far)) continue
      if (!bed) {
        const mx = x + tile / 2, mz = z + tile / 2
        beds.set(key, bed = { y: land.height(mx, mz), far: land.nearbyRiver(mx, mz) - this.river < 7 + tile ? far : inland })
        if (away > bed.far) continue
      }
      box.min.set(x - 1.4, bed.y - 5, z - 1.4)
      box.max.set(x + tile + 1.4, bed.y + 6.5, z + tile + 1.4)
      if (!frustum.intersectsBox(box)) continue
      if (!bed.plants) {
        if (fresh-- <= 0) continue
        bed.plants = this.bed(i, j)
      }
      const guests = bed.plants.length ? company(x, z, tile) : 0
      for (const { kind, seats } of bed.plants) for (const layer of layers) {
        if (layer.kind !== kind || away > layer.far || away + tile * 1.42 < layer.near) continue
        const n = Math.min(room - layer.count, seats.length / each), list = layer.seats.array as Float32Array, first = layer.count * each
        list.set(n * each === seats.length ? seats : seats.subarray(0, n * each), first)
        if (guests) for (let k = 0; k < n; k++) list[first + k * each + 2] += guests
        layer.count += n
      }
    }
    for (const { geometry, seats, count, mesh } of layers) {
      geometry.instanceCount = count
      mesh.visible = count > 0
      if (!count) continue
      seats.clearUpdateRanges()
      seats.addUpdateRange(0, count * each)
      seats.needsUpdate = true
    }
  }

  dispose() {
    for (const { geometry, mesh } of this.layers) {
      geometry.dispose()
      ;(mesh.material as T.Material).dispose()
    }
  }
}
