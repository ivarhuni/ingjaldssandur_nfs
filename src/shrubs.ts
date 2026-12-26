import * as T from 'three'
import { coverOf } from './ground/valley-relief'
import { paintedGLSL } from './lamp-light'
import { groveTrees, trees } from './groves'
import { fieldGLSL } from './meadow-field'
import { drift, mown } from './meadow-herbs'
import { planGLSL } from './meadow-plan'
import { farPlan, nearPlan, reachOf } from './meadow-size'
import { road624 } from './road-624'
import { crossing, sheepWay } from './shepherd-land'
import { roughPlan } from './rough-plan'
import { shrub, shrubs, type Copy, type Shrub } from './shrub-models'
import { tidy } from './meadow-tidy'
import { terrainFor } from './terrain-height'
import { trailRoutes } from './trailride-drive'
import { swayGLSL, treeSway } from './tree-sway'
import type { Track } from './types'

// Willow in the lee of the brooks, dwarf birch over the old heath, a crooked
// birch wood beside a farm or two, a row of spruces that somebody planted for
// shelter, and the weed that the last high tide left on the shore. They grow
// in thickets with nothing between them, and never in a hayfield. They bend
// in the gusts that cross the grass, and a car that goes through one lays it
// over until it is past.

const tile = 24, cell = 2.4
/** As far as the finer map of the ground goes. */
const reachOfNear = reachOf(nearPlan)
/** Metres at which each copy gives way to the plainer one, and where the last is gone. */
const reach: Readonly<Record<Shrub, readonly [number, number, number]>> = {
  willow: [24, 84, 420], dwarf: [15, 52, 200], birch: [34, 120, 560], spruce: [30, 110, 560], wrack: [13, 52, 170], rowan: [34, 120, 560],
}
const farthest = Math.max(...Object.values(reach).map(r => r[2]))
/** The wind has bent them all to one side, the soft ones most. */
const lee: Readonly<Record<Shrub, readonly [bent: number, sways: number]>> = { willow: [.30, .20], dwarf: [.12, .10], birch: [.10, .10], spruce: [.05, .05], wrack: [0, 0], rowan: [.06, .08] }
/** Bushes of one kind and copy in one picture. */
const room = 1500
const each = 4

/** What comes off each kind. */
const foliage: Readonly<Partial<Record<number, { colours: readonly number[], many: number, wide: number }>>> = {
  0: { colours: [0x8fa066, 0xb4bfa0, 0x7d8f56, 0xa9b68c], many: 26, wide: .8 },
  1: { colours: [0xb98a30, 0xb0502a, 0x93382a], many: 9, wide: .5 },
  2: { colours: [0x86a044, 0xb0a64c, 0x6f8a3a], many: 34, wide: .4 },
  5: { colours: [0xd8351c, 0xe04a20, 0x6f8a3a, 0xc02a18], many: 44, wide: .4 },
}

const vertexShader = /* glsl */`
  attribute vec4 tint;
  attribute vec4 seat;     // where it stands, a number of its own below 1 on top of the bits of the cars near it, its size
  uniform vec2 span;       // the metres from the lens where this copy shows
  uniform vec4 habit;      // its height, how far it is bent, how much it sways, and where its kind is gone
  uniform vec3 lens;       // a shadow is thrown by the copy that the lens sees
  varying vec3 tone;
  #include <common>
  #include <packing>
  #include <fog_pars_vertex>
  #ifdef CASTS
    #undef USE_SHADOWMAP
  #endif
  PLAN
  ${fieldGLSL}
  #ifdef TREE
    ${swayGLSL}
  #endif
  #if defined(LAMPS) && !defined(CASTS)
    ${paintedGLSL}
  #endif
  void main() {
    vec2 root = seat.xy;
    gl_Position = vec4(2.,2.,2.,1.);
    tone = vec3(0.);
    float own = fract(seat.z), size = seat.w;
    #ifndef BARE
      // Nothing grows on a road, a yard or a roof.
      size *= smoothstep(.03,.12,turfAt(root).a);
      if (size < .05) return;
    #endif
    float ground = groundAt(root), range = distance(vec3(root.x,ground,root.y),lens), turnover = 5. * own;
    if (range < span.x + turnover * step(.01,span.x) || range >= span.y + turnover * step(span.y,habit.w - .01)) return;
    size *= 1. - smoothstep(habit.w * .74,habit.w,range + .1*habit.w*own);
    #if !defined(FAR) && !defined(BARE)
      size *= min(1.,underSight(root,ground) / max(.1,habit.x * size));
    #endif
    if (size < .05) return;
    float a = 6.2832 * fract(own * 7.31), c = cos(a), s = sin(a);
    vec3 at = position * size * vec3(1.,.86 + .28*fract(own*23.7),1.), n = normal;
    at.xz = mat2(c,s,-s,c) * at.xz;
    n.xz = mat2(c,s,-s,c) * n.xz;
    float up = max(0.,at.y), t = up / max(.01,habit.x * size);
    vec2 lean = vec2(0.);
    Touch hit = Touch(vec2(0.),0.,9.,0.);
    #ifndef BARE
      vec3 wind = windAt(root,own);
      #ifndef FAR
        hit = touched(root,ground,own,floor(seat.z));
        // Every leaf has a tremble of its own.
        float flutter = sin(time*(6. + 5.*own) + dot(position,vec3(31.,17.,23.))) * (.25 + .75*wind.z) * breeze;
        at += n * flutter * .012 * step(.02,habit.z) * size;
      #endif
      lean = (vec2(-.921,-.39) * habit.y * (.7 + .6*fract(own*5.3)) + wind.xy * habit.z) * (1. - .6*hit.pressed) + hit.push * .75;
      #ifdef TREE
        vec2 sway = swayOf(root);
        lean += sway;
        at *= lowOf(sway); up *= lowOf(sway);
      #endif
    #endif
    // A tree gives way and stands up again. Only what is low is run over.
    hit.pressed *= 1. - .8 * smoothstep(1.,1.9,habit.x * size);
    float l = dot(lean,lean), curl = inversesqrt(1. + .85*l*t*t);
    at.xz += lean * t * curl * up;
    at.y *= curl * (1. - .66*hit.pressed);
    at += vec3(root.x,ground,root.y);
    #ifdef CASTS
      gl_Position = projectionMatrix * viewMatrix * vec4(at,1.);
    #else
      vec3 toEye = normalize(cameraPosition - at);
      n = normalize(n);
      vec3 skin = tint.rgb * tint.rgb;
      // No two bushes of a thicket have the same green.
      skin *= mix(vec3(.80,.90,.92),vec3(1.20,1.08,.90),fract(own * 13.7));
      #ifdef FAR
        float lit = 1.;
      #else
        float lit = litAt(at + n*.10 + sun*.12);
      #endif
      float direct = max(0.,dot(n,sun)), through = max(0.,-dot(n,sun)) * tint.a;
      tone = skin * petals * (.44 + .30*max(0.,n.y) + .70*direct*lit + .42*through*lit) * mix(vec3(.62,.74,.94),vec3(1.),lit);
      #ifdef LOW_SUN
        float glow = max(0.,dot(-toEye,sun));
        glow *= glow * glow;
        tone += skin * sunlight * lit * glow * tint.a * .7;
      #endif
      #ifdef GLOSS
        // Weed that never quite dries.
        vec3 half2 = normalize(sun + toEye);
        tone += sunlight * lit * (.05 + .22*pow(max(0.,dot(n,half2)),30.)) * .35;
      #endif
      #ifdef LAMPS
        tone += underLamps(skin,at,n,0.,1.2);
      #endif
      vec4 mvPosition = viewMatrix * vec4(at,1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    #endif
  }
`
const fragmentShader = /* glsl */`
  varying vec3 tone;
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  void main() {
    #ifndef CASTS
      gl_FragColor = vec4(tone,1.);
      #include <colorspace_fragment>
      #include <fog_fragment>
    #endif
  }
`

const smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
type Plants = readonly { readonly kind: number, readonly seats: Float32Array }[]
type Bed = { readonly y: number, plants?: Plants }
type Layer = { kind: number, near: number, far: number, geometry: T.InstancedBufferGeometry, seats: T.InstancedBufferAttribute, mesh: T.Mesh, count: number, close: boolean }
const box = new T.Box3()

export class Shrubs {
  readonly root = new T.Group()
  private readonly layers: Layer[] = []
  private readonly beds = new Map<number, Bed>()
  private readonly squares: { i: number, j: number }[] = []
  private readonly land
  private readonly origin: T.Vector2
  private readonly river: number
  private readonly lens = { value: new T.Vector3() }
  /** Where each lens was at its last picture. */
  private readonly were = [new T.Vector3(1e6), new T.Vector3(1e6)] as const
  /** Trees that stand where they were planted, by the square they stand in. */
  private readonly planted = new Map<string, number[][]>()
  /** Ways through the heath that are kept open for cars, in squares of four metres. */
  private readonly open = new Set<string>()

  constructor(private readonly track: Track, shared: Record<string, T.IUniform>, defines: Record<string, number>) {
    this.land = terrainFor(track)
    this.origin = shared.origin.value
    this.river = this.land.streams[0]?.width ?? 5
    this.root.name = 'Meadow | bushes'
    const near = planGLSL(nearPlan), wide = planGLSL(farPlan, 'far')
    for (const kind of shrubs) for (const copy of [0, 1, 2] as const satisfies readonly Copy[]) {
      const { geometry, height } = shrub(kind, copy), from = copy ? reach[kind][copy - 1] : 0, to = reach[kind][copy]
      const seats = new T.InstancedBufferAttribute(new Float32Array(room * each), each).setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('seat', seats)
      geometry.instanceCount = 0
      // The map with the finer ground ends before the last copy does.
      const plan = to + 6 > reachOfNear ? wide : near, mine = { ...defines, ...(copy === 2 && { FAR: 1 }), ...(kind === 'wrack' && { BARE: 1, GLOSS: 1 }), ...(copy < 2 && trees[kind] && { TREE: 1 }) }
      const own = { span: { value: new T.Vector2(from, to) }, habit: { value: new T.Vector4(height, ...lee[kind], reach[kind][2]) }, lens: this.lens, ...treeSway }
      const material = new T.ShaderMaterial({ name: 'Bushes', side: T.DoubleSide, lights: true, fog: true, toneMapped: false, defines: mine, vertexShader: vertexShader.replace('PLAN', () => plan), fragmentShader,
        uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...T.UniformsUtils.clone(T.UniformsLib.lights), ...shared, ...own } })
      const mesh = new T.Mesh(geometry, material)
      mesh.name = 'Meadow | ' + kind
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false
      if (copy < 2 && kind !== 'wrack') {
        mesh.castShadow = true
        mesh.customDepthMaterial = new T.ShaderMaterial({ name: 'Bushes · shadow', side: T.DoubleSide, defines: { ...mine, CASTS: 1 }, vertexShader: vertexShader.replace('PLAN', () => plan), fragmentShader, uniforms: { ...shared, ...own } })
      }
      this.root.add(mesh)
      this.layers.push({ kind: shrubs.indexOf(kind), near: from, far: to, geometry, seats, mesh, count: 0, close: copy < 2 })
    }
    this.plant()
    this.clear()
    const n = Math.ceil(farthest / tile) + 1
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * tile < farthest + 1.42 * tile) this.squares.push({ i, j })
    this.squares.sort((a, b) => Math.hypot(a.i, a.j) - Math.hypot(b.i, b.j))
  }

  private plant() {
    const { track, land, planted } = this, all = groveTrees(track)
    for (const { kind, x, z, lot, size } of all) {
      const key = Math.floor(x / tile) + ',' + Math.floor(z / tile), list = planted.get(key) ?? []
      list.push([shrubs.indexOf(kind), x, z, lot, size])
      planted.set(key, list)
    }
    // For whoever may run into them (crash-stands.ts).
    this.root.userData.trees = all.map(({ x, z, foot, high }) => ({ x, y: land.height(x, z), z, foot, high }))
  }

  /** Nothing hides a ramp, a bale or a horseshoe from the driver, and no bush stands between the lens and the quad or the six-wheeler on their way. */
  private clear() {
    if (this.track === road624) for (const { path } of [trailRoutes.quad, trailRoutes.six]) for (const { x, z, stop } of path) {
      const r = stop ? 12 : 7
      for (let a = -r; a <= r; a += 3.5) for (let b = -r; b <= r; b += 3.5) this.open.add(Math.floor((x + a) / 4) + ',' + Math.floor((z + b) / 4))
    }
    // Down the hill behind the flock the lens is eight metres behind the quad, and the quad now and then beside the way.
    // Above the road it goes round all of them to the front of the bus.
    if (this.track === road624) for (const { x, z } of sheepWay) { const r = z > crossing.z ? 17.5 : 10.5; for (let a = -r; a <= r; a += 3.5) for (let b = -r; b <= r; b += 3.5) if (Math.hypot(a, b) < r + .5) this.open.add(Math.floor((x + a) / 4) + ',' + Math.floor((z + b) / 4)) }
    if (!this.track.openSides) return
    for (const { s, x, length, width } of roughPlan(this.track, false).toys) {
      const { position, right } = this.track.at(s), mid = { x: position.x + right.x * x, z: position.z + right.z * x }, r = Math.min(26, Math.max(length, width) / 2 + 3)
      for (let a = -r; a <= r; a += 3) for (let b = -r; b <= r; b += 3) this.open.add(Math.floor((mid.x + a) / 4) + ',' + Math.floor((mid.z + b) / 4))
    }
  }

  /** What stands in one square of the valley. The same every time. */
  bed(i: number, j: number): Plants {
    const { land, origin, river, open } = this, found: number[][] = shrubs.map(() => [])
    for (const [kind, x, z, lot, size] of this.planted.get(i + ',' + j) ?? []) found[kind].push(x, z, lot, size)
    let seed = (Math.imul(i, 83492791) ^ Math.imul(j, 49979687) ^ 0x3c6ef35f) >>> 0
    const random = () => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return ((seed ^ seed >>> 14) >>> 0) / 4294967296 }
    for (let k = 0; k < 5; k++) random()
    const mid = (i + .5) * tile, across = (j + .5) * tile, height = land.height(mid, across)
    if (height > .4 && height < 7) this.shore(i, j, found[4], random)
    const wet = land.nearbyRiver(mid, across) - river < 16 + tile * .71
    if (height > 3.4 && height < 190 && !mown(mid + origin.x, across + origin.y)) for (let b = 0; b < tile; b += cell) for (let a = 0; a < tile; a += cell) {
      const x = i * tile + a + cell * random(), z = j * tile + b + cell * random(), lot = random(), pick = random(), big = random()
      const bx = x + origin.x, bz = z + origin.y, u = .8 * bx - .6 * bz, v = .6 * bx + .8 * bz
      const p = drift(u / 190 + .41, v / 190 + .27), q = drift(u / 43 + .13, v / 43 + .66), r = drift(u / 14 + .72, v / 14 + .38), [bog, gravel, tended] = coverOf(bx, bz)
      const heath = (1 - smooth(tended, .30, .62)) * (1 - gravel) * (1 - .7 * bog), water = wet ? land.nearbyRiver(x, z) - river : 99
      const bank = smooth(water, 2.6, 4) * (1 - smooth(water, 9, 16)) * (1 - .5 * tended)
      const willow = Math.max(smooth(q + .35 * (r - .5) + .25 * (p - .5), .56, .64) * bank, smooth(p + .45 * (q - .5) + .3 * (r - .5), .655, .70) * heath)
      const dwarf = smooth(1 - p + .5 * (q - .5) + .35 * (r - .5), .64, .72) * heath
      if (pick > .62 * willow + .72 * dwarf) continue
      const road = land.roadEdge(x, z)
      if (road < 3.4 || water < 1.8 || open.has(Math.floor(x / 4) + ',' + Math.floor(z / 4)) || mown(bx, bz)) continue
      const y = land.height(x, z)
      if (Math.abs(land.height(x + 1.5, z) - y) + Math.abs(land.height(x, z + 1.5) - y) > 1.7) continue
      // Low beside the road, so that nobody loses sight of the next bend.
      const low = mix(.5, 1, smooth(road, 5, 16)) * mix(1, .6, smooth(y, 90, 170))
      if (pick < .62 * willow) found[0].push(x, z, .998 * lot, (.80 + 1.5 * big * big) * low)
      else found[1].push(x, z, .998 * lot, (.9 + .9 * big) * mix(.75, 1, low))
    }
    if (tidy.lawns.length) for (const list of found) for (let k = list.length - each; k >= 0; k -= each) if (tidy.holds(list[k], list[k + 1], 1.5)) list.splice(k, each)
    return found.flatMap((list, kind) => list.length ? [{ kind, seats: new Float32Array(list) }] : [])
  }

  /** Somebody keeps a lawn where bushes stood, or has left it. */
  forget() { this.beds.clear() }

  /** The line of the last high tide, and a thinner one of the one before. */
  private shore(i: number, j: number, list: number[], random: () => number) {
    const { land } = this
    for (let a = 0; a < tile; a += 1.1) for (const [level, much] of [[1.05, .86], [1.75, .4]] as const) {
      const x = i * tile + a + random() * .6, keep = random(), lot = random(), size = random(), tide = level + .16 * Math.sin(x * .17) + .12 * Math.sin(x * .43 + 1.7)
      if (keep > much * smooth(drift(x / 37 + .2, level * .31), .34, .52)) continue
      // Down the beach until it is as low as the tide came.
      for (let z = j * tile, was = land.height(x, z); z < (j + 1) * tile; z += 1.5) {
        const next = land.height(x, z + 1.5)
        if (was > tide !== next > tide) {
          const at = z + 1.5 * (was - tide) / (was - next)
          if (land.roadEdge(x, at) > 2 && land.nearbyRiver(x, at) > this.river + 1 && Math.abs(next - was) < .5) list.push(x, at, .998 * lot, .55 + .8 * size)
        }
        was = next
      }
    }
  }

  /** The bushes this lens can see. fresh is how many new squares may be sown for one picture. */
  prepare(eye: T.Vector3, frustum: T.Frustum, company: (x: number, z: number, tile: number) => number, fresh = 4, seat: 0 | 1 = 0) {
    const { layers, land, beds, squares } = this, i0 = Math.floor(eye.x / tile), j0 = Math.floor(eye.z / tile)
    // A cut to another place: what stands near the lens is there at once.
    const last = this.were[seat]
    let left = Math.hypot(eye.x - last.x, eye.z - last.z) > 40 ? Math.max(fresh, 180) : fresh
    last.copy(eye)
    this.lens.value.copy(eye)
    for (const layer of layers) layer.count = 0
    if (beds.size > 6000) beds.clear()
    for (const { i: di, j: dj } of squares) {
      const i = i0 + di, j = j0 + dj, x = i * tile, z = j * tile, key = (i & 32767) * 32768 + (j & 32767)
      let bed = beds.get(key)
      if (bed?.plants && !bed.plants.length) continue
      const away = Math.hypot(Math.max(x - eye.x, eye.x - x - tile, 0), Math.max(z - eye.z, eye.z - z - tile, 0))
      const trees = this.planted.has(i + ',' + j)
      if (away > (trees ? farthest : reach.willow[2])) continue
      if (!bed) beds.set(key, bed = { y: land.height(x + tile / 2, z + tile / 2) })
      if (!bed.plants) {
        if (left <= 0) continue
        left--
        bed.plants = this.bed(i, j)
        if (!bed.plants.length) continue
      }
      // Near ones throw shadows into the picture from outside it.
      box.min.set(x - 2, bed.y - 14, z - 2)
      box.max.set(x + tile + 2, bed.y + 19, z + tile + 2)
      const seen = frustum.intersectsBox(box)
      if (!seen && away > 14) continue
      const guests = away < reachOfNear ? company(x, z, tile) : 0
      for (const { kind, seats } of bed.plants) for (const layer of layers) {
        if (layer.kind !== kind || !seen && !layer.close || away > layer.far + 5 || away + tile * 1.42 < layer.near) continue
        const n = Math.min(room - layer.count, seats.length / each), list = layer.seats.array as Float32Array, first = layer.count * each
        list.set(n * each === seats.length ? seats : seats.subarray(0, n * each), first)
        if (guests && layer.close) for (let k = 0; k < n; k++) list[first + k * each + 2] += guests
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

  /** A car has come `way` metres further. Every bush its nose has just reached is shaken: where, the colours of its leaves, and how many come off. */
  brush(x: number, z: number, nx: number, nz: number, right: number, ahead: number, way: number, shaken: (x: number, y: number, z: number, colours: readonly number[], many: number) => void) {
    if (way < .02 || way > 6) return
    const fx = x + nx * ahead, fz = z + nz * ahead, i = Math.floor(fx / tile), j = Math.floor(fz / tile), bed = this.beds.get((i & 32767) * 32768 + (j & 32767))
    if (bed?.plants) for (const { kind, seats } of bed.plants) for (let k = 0, leaves = foliage[kind]; leaves && k < seats.length; k += each) {
      const dx = seats[k] - x, dz = seats[k + 1] - z, size = seats[k + 3], along = dx * nx + dz * nz, reach = leaves.wide * size
      if (along > ahead + reach || along <= ahead + reach - way || Math.abs(dz * nx - dx * nz) > right + reach) continue
      shaken(seats[k], this.land.height(seats[k], seats[k + 1]), seats[k + 1], leaves.colours, leaves.many)
    }
  }

  dispose() {
    for (const { geometry, mesh } of this.layers) {
      geometry.dispose()
      ;(mesh.material as T.Material).dispose()
      mesh.customDepthMaterial?.dispose()
    }
  }
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
