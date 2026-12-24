import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { activeGraphics } from '../../graphics'
import { dressGround, hasMaterial } from '../../material-library'
import { boulders, breaks, clamp, clefts, cragTop, length, mix, part, partAt, planks, reach, smooth, spotAt, within, type Trail } from './trail'

// The skin of the way: rock, moss, bog, snow and sand laid over the mountain,
// and what stands on it: a wall of loose stones, planks, boulders in a brook.

const noise = /* glsl */`
  float hashAt(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float noiseAt(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(hashAt(i),hashAt(i + vec2(1.,0.)),f.x),mix(hashAt(i + vec2(0.,1.)),hashAt(i + vec2(1.,1.)),f.x),f.y); }
`
// kind: loose stones, moss, snow, sand. more: how wet, how deep down in a cleft, bare rock, worn by wheels.
const code = /* glsl */`
  float n = .6*noiseAt(at.xz*.33) + .4*noiseAt(at.xz*1.7), steepness = 1. - clamp(normalize(up).y,0.,1.);
  g = ground(GROUND_SCREE,at.xz,dx.xz,dy.xz);
  // Basalt that has lain in the rain: brown and grey, with a little yellow on it.
  g.colour = mix(vec3(dot(g.colour,vec3(.3,.55,.15))),g.colour,.35)*mix(vec3(1.08,1.,.84),vec3(1.16,1.05,.70),smoothstep(.55,.8,noiseAt(at.xz*2.3)));
  float faces = clamp(vMore.z + smoothstep(.22,.42,steepness)*(1. - vKind.z)*(1. - vKind.w),0.,1.);
  if (faces > .01) { Ground c = groundFace(GROUND_CLIFF,at,up,dx,dy,up); g = groundMix(g,c,smoothstep(.25,.75,faces + .35*(n - .5)),.03); }
  if (vKind.y > .01) { Ground m = ground(GROUND_MOSS,at.xz,dx.xz,dy.xz), h = ground(GROUND_HEATH,at.xz,dx.xz,dy.xz); m = groundMix(m,h,smoothstep(.40,.62,noiseAt(at.xz*.21 + 7.)),.02); m.colour = mix(vec3(dot(m.colour,vec3(.3,.55,.15))),m.colour,.66)*vec3(.90,.98,.94); m.height += .02; g = groundMix(g,m,smoothstep(.30,.70,vKind.y + .55*(n - .5))*(1. - .75*faces),.03); }
  if (vKind.w > .01) { Ground s = ground(GROUND_SAND,at.xz,dx.xz,dy.xz); g = groundMix(g,s,smoothstep(.25,.75,vKind.w + .3*(n - .5)),.02); }
  if (vMore.x > .01) { Ground m = ground(GROUND_MUD,at.xz,dx.xz,dy.xz); g = groundMix(g,m,smoothstep(.35,.75,vMore.x + .3*(n - .5))*(1. - vKind.w)*(1. - faces),.02); }
  g.colour *= 1. - .30*vMore.w*(.6 + .4*n);
  g = groundWet(g,vMore.x,vMore.x*clamp((.52 - n)*.16,0.,.06)*(1. - faces));
  if (vKind.z > .01) {
    Ground s = ground(GROUND_SNOW,at.xz,dx.xz,dy.xz);
    s.height += .05;
    g = groundMix(g,s,smoothstep(.30,.62,vKind.z + .35*(n - .5)),.04);
    // Old ice shows blue where the snow has split.
    float ice = smoothstep(.02,.35,vMore.y)*smoothstep(.2,.6,vKind.z);
    g.colour = mix(g.colour,mix(vec3(.30,.62,.78),vec3(.03,.14,.24),smoothstep(.2,1.,vMore.y)),ice*.9);
    g.rough = mix(g.rough,.22,ice);
    g.slope *= 1. - .6*ice;
  }
  up = groundNormal(up,vec3(1.,0.,0.),vec3(0.,0.,1.),g.slope*(1. - .75*faces));`

type Four = readonly [number, number, number, number]
/** What the ground is made of at a place. */
function made(s: number, lat: number): { kind: Four, more: Four } {
  const p = partAt(s), side = Math.abs(lat), here = within(p, s, 9), off = smooth(4, reach - 3, side)
  const hill: Four = s > 1700 ? [.35, .75, 0, 0] : s > 1100 ? [.9, .25, 0, 0] : [.55, .55, 0, 0]
  let kind: Four = hill, wet = 0, deep = 0, rock = 0
  const blend = (to: Four, k: number) => { kind = kind.map((v, i) => mix(v, to[i], k)) as unknown as Four }
  switch (p.id) {
    case 'wall': blend([.15, .95, 0, 0], here * (1 - off * .5)); break
    case 'bog': blend([.1, .8, 0, 0], here); wet = here * smooth(7, 4, side); break
    case 'crag': rock = here * (1 - off * .35); wet = s < cragTop ? here * smooth(.4, -.6, lat) * smooth(-7, -3, lat) : 0; break
    case 'snow': { blend([.1, 0, 1.1, 0], here * (1 - smooth(9, reach, side) * .7)); for (const [at, half] of clefts) deep = Math.max(deep, smooth(half + .3, half - 1.2, Math.abs(s - at))); break }
    case 'rim': rock = here * .75 * (1 - off); break
    case 'scree': blend([1.1, 0, 0, 0], here); break
    case 'rocks': blend([1, .1, 0, 0], here); wet = here * smooth(7, 4.5, side); break
    case 'heath': blend([.25, .95, 0, 0], here); break
    case 'sand': { const k = smooth(p.from + 6, p.from + 70, s + 14 * Math.sin(lat * .4)); blend([.1, .5 * (1 - k), 0, k * 1.1], Math.max(here, k)); wet = k * smooth(-5, -12, lat) * .7; break }
  }
  const worn = side < 2.4 && p.id !== 'snow' && p.id !== 'sand' && p.id !== 'bog' && p.id !== 'rocks' ? smooth(1.0, .35, Math.abs(side - .0)) : 0
  return { kind, more: [wet, deep, rock, worn] }
}
const lats: readonly number[] = (() => { const out: number[] = []; for (let l = 0; l <= 3; l += .5) out.push(l); for (const l of [3.6, 4.4, 5.4, 6.6, 8, 9.6, 11.4, 13.4, 15.4, 17.2, reach]) out.push(l); return [...out.slice(1).map(v => -v).reverse(), ...out] })()

export class Soil {
  readonly root = new T.Group()
  private readonly planks?: T.InstancedMesh
  private readonly bridges: { mesh: T.InstancedMesh, at: Float32Array, speed: Float32Array, whole: T.Mesh, gone: number }[] = []
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly one = new T.Vector3(1, 1, 1)

  constructor(private readonly trail: Trail, private readonly from: number, private readonly to: number) {
    this.root.name = 'Over the mountain · the way'
    const material = new T.MeshStandardMaterial({ name: 'The way over the mountain', roughness: 1, metalness: 0, color: 0xffffff })
    if (!hasMaterial('scree')) material.color.set(0x6d665c)
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 kind, more; varying vec4 vKind, vMore;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vMore = more;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => '#include <common>\nvarying vec4 vKind, vMore;' + noise)
    }
    material.customProgramCacheKey = () => 'over the mountain 3'
    dressGround(material, 'scree', { code })
    for (let a = from; a < to; a += 64) this.strip(material, a, Math.min(to, a + 64))
    // In the evening world, too, there is a party waiting at the end of the way.
    if (to < length - 80) this.strip(material, length - 70, length)
    const has = (id: Parameters<typeof part>[0]) => part(id).from >= from - 1 && part(id).to <= to + 1
    const { stone } = this
    if (has('wall')) this.wall(stone)
    if (has('bog')) this.planks = this.boards()
    if (has('rocks')) this.boulders(this.stoneMaterial(true))
    if (has('snow')) clefts.forEach((_, i) => this.bridge(i, material))
  }
  private strip(material: T.Material, a: number, b: number) {
    const fine = activeGraphics().shader === 'high', rows: number[] = [], id = partAt((a + b) / 2).id
    let s = a
    const crag = part('crag')
    while (s < b) { rows.push(s); s += s > crag.from && s < cragTop + 2 ? (fine ? .16 : .3) : id === 'snow' ? .4 : (fine ? .5 : 1) * (id === 'sand' || id === 'start' ? 1.6 : 1) }
    rows.push(b)
    const n = lats.length, all = rows.length, count = n * all, position = new Float32Array(3 * count), normal = new Float32Array(3 * count), kind = new Float32Array(4 * count), more = new Float32Array(4 * count), index: number[] = []
    // One row more at either end, so that the strips meet without a seam in the light.
    const s_ = [a - (rows[1] - a), ...rows, b + (b - rows[all - 2])], high = new Float32Array(n * (all + 2)), spot = { x: 0, z: 0, fx: 0, fz: 0 }
    s_.forEach((s, j) => lats.forEach((lat, i) => { high[j * n + i] = this.trail.skin(s, lat) }))
    rows.forEach((s, j) => lats.forEach((lat, i) => {
      const k = j * n + i, h = k + n, l = Math.max(0, i - 1), r = Math.min(n - 1, i + 1)
      spotAt(s, lat, spot)
      position.set([spot.x, high[h], spot.z], 3 * k)
      const ds = (high[h + n] - high[h - n]) / (s_[j + 2] - s_[j]), dl = (high[h - i + r] - high[h - i + l]) / (lats[r] - lats[l]), q = Math.hypot(ds, dl, 1)
      normal.set([(-ds * spot.fx + dl * spot.fz) / q, 1 / q, (-ds * spot.fz - dl * spot.fx) / q], 3 * k)
      const of = made(s, lat)
      kind.set(of.kind, 4 * k); more.set(of.more, 4 * k)
      if (j < all - 1 && i < n - 1) index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n)
    }))
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3))
    g.setAttribute('kind', new T.BufferAttribute(kind, 4)); g.setAttribute('more', new T.BufferAttribute(more, 4))
    g.setIndex(index); g.computeBoundingSphere()
    const mesh = new T.Mesh(g, material)
    mesh.name = 'The way, ' + Math.round(a) + ' m'
    mesh.receiveShadow = true; mesh.castShadow = id === 'crag' || id === 'rim'
    this.root.add(mesh)
  }
  /** Grey stone with a little moss on top, for whoever builds something here. */
  readonly stone: T.Material = this.stoneMaterial()
  /** washed: boulders that a brook has rubbed bare and pale, so that one sees by night where the wheels go. */
  private stoneMaterial(washed = false) {
    const m = new T.MeshStandardMaterial({ name: washed ? 'Boulders by the way' : 'Stones by the way', roughness: 1, metalness: 0, color: 0xffffff })
    if (!hasMaterial('cliff')) { m.color.set(washed ? 0x9a978f : 0x77736c); return m }
    return dressGround(m, 'cliff', { code: /* glsl */`
      g = groundFace(GROUND_CLIFF,at*1.6,up,dx*1.6,dy*1.6,up);
      float top = smoothstep(.55,.9,normalize(up).y);
      Ground moss = ground(GROUND_MOSS,at.xz,dx.xz,dy.xz);
      ${washed ? 'g.colour = mix(vec3(dot(g.colour,vec3(.3,.5,.2))),g.colour,.4)*2.5;' : 'g.colour *= 1.15;'}
      g = groundMix(g,moss,top*smoothstep(-.05,.55,sin(at.x*1.7 + sin(at.z*2.3)*1.4)*sin(at.z*1.5 + sin(at.x*2.1)*1.3) + .35*sin(at.x*5.3 + at.z*4.1)),.02);` })
  }
  /** Stones without mortar, laid by somebody who had time. */
  private wall(material: T.Material) {
    const { trail } = this, w = part('wall'), list: T.Matrix4[] = [], e = new T.Euler(), lot = lots(77)
    const add = (s: number, lat: number, up: number, sx: number, sy: number, sz: number) => {
      const p = spotAt(s, lat), yaw = Math.atan2(p.fx, -p.fz)
      list.push(new T.Matrix4().compose(this.p.set(p.x, trail.floor(s, lat) + up, p.z), this.q.setFromEuler(e.set((lot() - .5) * .22, -yaw + (lot() - .5) * .35, (lot() - .5) * .22)), new T.Vector3(sx, sy, sz)))
    }
    for (let s = w.from + 5; s < w.to - 5; s += .47) {
      const high = trail.wallTop(s)
      const courses = Math.max(1, Math.round((high - .18) / .31))
      for (let c = 0; c < courses; c++) for (const side of [-1, 1]) {
        const y = (c + .5) * (high - .20) / courses, out = .40 - .12 * c / 3
        add(s + (c % 2) * .23 + (lot() - .5) * .1, side * out, y, .22 + .10 * lot(), .20, .30 + .06 * lot())
      }
      add(s + (lot() - .5) * .1, (lot() - .5) * .08, high - .13, .44 + .06 * lot(), .135, .28 + .05 * lot())
    }
    // What has fallen out of it lies beside it.
    for (const b of breaks) for (let i = 0; i < 16; i++) add(b + (lot() - .5) * 3.6, (lot() < .5 ? -1 : 1) * (.7 + 1.9 * lot()), .08, .20 + .12 * lot(), .16, .20 + .12 * lot())
    this.instances('A wall of loose stones', stoneShape(activeGraphics().model === 'high' ? 2 : 1, 5), material, list)
  }
  private boards() {
    const material = new T.MeshStandardMaterial({ name: 'Planks over the bog', color: 0x9a8a72, roughness: .82 })
    if (hasMaterial('driftwood')) dressGround(material, 'mud', { code: /* glsl */`
      vec2 q = vec2(dot(at.xz,vec2(.86,.51)),dot(at.xz,vec2(-.51,.86)));
      float grain = noiseP(vec2(q.x*2.2,q.y*46.)), stain = noiseP(q*3.1);
      g = groundPlain(GROUND_MUD,at.xz*2.,dx.xz*2.,dy.xz*2.);
      g.colour = mix(vec3(.30,.245,.185),vec3(.155,.115,.082),grain*.75)*(.72 + .5*stain); g.rough = .82 - .25*stain; g.slope *= .2; g.open = 1.;` })
    const inner = material.onBeforeCompile
    material.onBeforeCompile = function (shader, r) { inner.call(this, shader, r); shader.fragmentShader = shader.fragmentShader.replace('void main() {', noise.replace('hashAt(vec2', 'hashP(vec2').replaceAll('hashAt(', 'hashP(').replaceAll('noiseAt', 'noiseP') + '\nvoid main() {') }
    material.customProgramCacheKey = () => 'planks over the bog'
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), material, planks.length * 6)
    mesh.name = 'Planks over the bog'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
    this.root.add(mesh)
    this.lay(mesh)
    return mesh
  }
  /** Three boards and three sleepers each. They sink a little under whoever rides on them. */
  private lay(mesh: T.InstancedMesh) {
    const e = new T.Euler(), size = new T.Vector3()
    planks.forEach((k, i) => {
      const s = (k.from + k.to) / 2, long = k.to - k.from, p = spotAt(s, k.lat), a = spotAt(k.from, k.lat), b = spotAt(k.to, k.lat), yaw = Math.atan2(b.x - a.x, -(b.z - a.z)), up = this.trail.floor(s, k.lat) + .125 - .05 * k.dip, tilt = Math.atan2(this.trail.floor(k.to) - this.trail.floor(k.from), long)
      for (let c = 0; c < 3; c++) {
        const off = (c - 1) * .335
        this.q.setFromEuler(e.set(tilt + .004 * Math.sin(i * 3 + c), -yaw + .012 * Math.sin(i * 5 + c * 2), .02 * Math.sin(i + c * 3), 'YXZ'))
        mesh.setMatrixAt(6 * i + c, this.m.compose(this.p.set(p.x + Math.cos(yaw) * off, up, p.z + Math.sin(yaw) * off), this.q, size.set(.315, .055, long + .1 * Math.sin(i * 7 + c * 5))))
        const t = (c + .5) / 3, u = spotAt(mix(k.from, k.to, t), k.lat)
        this.q.setFromEuler(e.set(0, -yaw, 0))
        mesh.setMatrixAt(6 * i + 3 + c, this.m.compose(this.p.set(u.x, this.trail.floor(mix(k.from, k.to, t)) - .02 - .05 * k.dip, u.z), this.q, size.set(1.35, .16, .15)))
      }
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  private boulders(material: T.Material) {
    const position: number[] = [], index: number[] = [], spot = { x: 0, z: 0, fx: 0, fz: 0 }, around = 36, rings = 14
    boulders.forEach((b, q) => {
      const base = position.length / 3
      for (let j = 0; j <= rings; j++) for (let i = 0; i <= around; i++) {
        // Flat where the wheels go, a round shoulder, and a belly that stands wide in the water.
        const a = (i % around) / around * 2 * Math.PI, u = j / rings, top = Math.min(1, u / .56), over = clamp((u - .56) / .22), down = clamp((u - .78) / .22)
        const e = .88 * top + .20 * Math.sin(over * 1.5708) + .16 * down, wob = 1 + .06 * Math.sin(a * 3 + q) + .03 * Math.sin(a * 7 + q * 2) + (over + down) * .035 * Math.sin(a * 5 + u * 9 + q * 3)
        const ds = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .8 * e * b.r * wob, dl = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .8 * e * b.r * 1.15 * wob
        spotAt(b.s + ds, b.lat + dl, spot)
        const low = mix(b.up * (1 - .16 * (.88 * top) ** 2 - .52 * (1 - Math.cos(over * 1.5708))), -1.2, down) + (.03 * top + .05 * over) * Math.sin(a * 5 + e * 6 + q)
        position.push(spot.x, this.trail.floor(b.s + ds * (1 - .7 * down), b.lat + dl * (1 - down)) + low - .015, spot.z)
        if (j < rings && i < around) { const k = base + j * (around + 1) + i; index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1) }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setIndex(index)
    const mesh = new T.Mesh(fastNormals(g), material)
    mesh.name = 'Boulders in the brook'; mesh.castShadow = mesh.receiveShadow = true
    this.root.add(mesh)
    // Small ones between them.
    const r = part('rocks'), list: T.Matrix4[] = [], lot = lots(5), e = new T.Euler()
    for (let i = 0; i < 260; i++) {
      const s = mix(r.from, r.to, lot()), lat = (lot() - .5) * 15, p = spotAt(s, lat), k = .16 + .38 * lot() ** 2
      list.push(new T.Matrix4().compose(this.p.set(p.x, this.trail.skin(s, lat) + .1 * k, p.z), this.q.setFromEuler(e.set(lot() * 6, lot() * 6, lot() * 6)), new T.Vector3(k, k * .7, k)))
    }
    this.instances('Stones in the brook', stoneShape(2, 9), material, list)
  }
  private instances(name: string, shape: T.BufferGeometry, material: T.Material, list: readonly T.Matrix4[]) {
    const mesh = new T.InstancedMesh(shape, material, list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.name = name; mesh.castShadow = mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    this.root.add(mesh)
    return mesh
  }
  /** A back of old snow over a cleft. Once they are across it comes down in lumps. */
  private bridge(i: number, material: T.Material) {
    const [at, half] = clefts[i], { trail } = this, position: number[] = [], kind: number[] = [], more: number[] = [], index: number[] = [], rows = 22, cols = 12, spot = { x: 0, z: 0, fx: 0, fz: 0 }
    for (const under of [0, 1]) for (let j = 0; j <= rows; j++) for (let c = 0; c <= cols; c++) {
      const s = at + (2 * j / rows - 1) * (half + .5), a = Math.PI * (c / cols), lat = -Math.cos(a) * (1.55 + .12 * Math.sin(s * 2)), top = trail.height(s, 0)
      spotAt(s, lat, spot)
      const thin = mix(2.4, .75, smooth(half, 0, Math.abs(s - at)))
      position.push(spot.x, under ? top - thin * Math.sin(a) ** .6 - .12 : top - .30 * (1 - Math.sin(a) ** .5) + .015, spot.z)
      kind.push(.05, 0, 1.1, 0); more.push(0, under ? .30 : 0, 0, 0)
      if (j < rows && c < cols) { const k = under * (rows + 1) * (cols + 1) + j * (cols + 1) + c; if (under) index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2); else index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(kind, 4)); g.setAttribute('more', new T.Float32BufferAttribute(more, 4)); g.setIndex(index)
    const whole = new T.Mesh(fastNormals(g), material)
    whole.name = 'Snow bridge'; whole.castShadow = whole.receiveShadow = true
    this.root.add(whole)
    const n = 46, lumps = new T.InstancedMesh(stoneShape(1, 3), new T.MeshStandardMaterial({ name: 'Lumps of snow', color: 0xeaf3f8, roughness: .85 }), n), lot = lots(31 + i), place = new Float32Array(3 * n), speed = new Float32Array(2 * n)
    for (let k = 0; k < n; k++) { const s = at + (lot() * 2 - 1) * half, lat = (lot() - .5) * 2.8; spotAt(s, lat, spot); place.set([spot.x, trail.height(s, 0) - .2 - .5 * lot(), spot.z], 3 * k); speed[2 * k] = -.35 * lot(); speed[2 * k + 1] = .25 + .55 * lot(); lumps.setMatrixAt(k, this.m.makeScale(0, 0, 0)) }
    lumps.name = 'Lumps of snow'; lumps.frustumCulled = false; lumps.castShadow = true
    this.root.add(lumps)
    this.bridges.push({ mesh: lumps, at: place, speed, whole, gone: 0 })
  }
  /** The bridge behind them gives way. */
  crack(i: number) { const b = this.bridges[i]; if (b && !b.gone) { b.gone = .001; b.whole.visible = false; this.trail.fallen[i] = 1 } }

  update(dt: number) {
    if (this.planks && planks.some(p => p.dip > .001)) this.lay(this.planks)
    const e = tumbling
    for (const b of this.bridges) if (b.gone && b.gone < 5) {
      b.gone += dt
      for (let k = 0; k < b.at.length / 3; k++) {
        const wait = -b.speed[2 * k], t = Math.max(0, b.gone - wait), y = b.at[3 * k + 1] - 4.9 * t * t, r = b.speed[2 * k + 1] * (t > 1.35 ? 0 : 1)
        b.mesh.setMatrixAt(k, this.m.compose(this.p.set(b.at[3 * k], y, b.at[3 * k + 2]), this.q.setFromEuler(e.set(t * 2 + k, t * 3 + k, k)), this.one.set(r, r * .7, r)))
      }
      b.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
const tumbling = new T.Euler()
export const lots = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
/** One stone of radius 1: corners knocked off, never round. */
export function stoneShape(detail: number, seed: number) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, lot = lots(seed), planes = Array.from({ length: 11 }, () => { const v = new T.Vector3(lot() - .5, lot() - .5, lot() - .5).normalize(); return { v, d: .70 + .2 * lot() } }), at = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i)
    for (const { v, d } of planes) { const over = at.dot(v) - d; if (over > 0) at.addScaledVector(v, -over * .92) }
    p.setXYZ(i, at.x, at.y, at.z)
  }
  const out = new T.BufferGeometry()
  out.setAttribute('position', p)
  return fastNormals(out)
}
