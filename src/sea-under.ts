import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { stoneShape, stoneSkin } from './creatures/wall'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import type { Sea } from './sea-water'

// What is down there: a forest of kelp that leans with the swell, round stones,
// starfish, shoals that turn like one body and part before a boat, and for the
// eye that dives itself light in slanting shafts, motes that drift past and the
// bubbles of its own way down.

const lots = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const matrix = new T.Matrix4(), turn = new T.Quaternion(), place = new T.Vector3(), size = new T.Vector3(), euler = new T.Euler(0, 0, 0, 'YXZ'), tint = new T.Color()

/** One plant: six blades from one foot, each a ribbon that narrows to its tip. y runs from 0 to 1. */
function kelpShape() {
  const at: number[] = [], normal: number[] = [], rgb: number[] = [], index: number[] = [], steps = 7
  for (let b = 0; b < 6; b++) {
    const a = b / 6 * Math.PI * 2 + b, c = Math.cos(a), s = Math.sin(a), tall = .62 + .38 * ((b * 37) % 10) / 10, first = at.length / 3
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, w = .055 * Math.sin(Math.PI * Math.min(1, .16 + u * .84)) + .006, out = .05 + .16 * u * u
      for (const side of [-1, 1]) {
        at.push(c * out - s * w * side, u * tall, s * out + c * w * side)
        normal.push(c * .8, .5, s * .8)
        const k = .35 + .75 * u; tint.setRGB(.30 * k + .16 * u, .20 * k + .13 * u, .030 * k); rgb.push(tint.r, tint.g, tint.b)
      }
      if (i) { const k = first + i * 2; index.push(k - 2, k - 1, k, k, k - 1, k + 1) }
    }
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)).setAttribute('normal', new T.Float32BufferAttribute(normal, 3)).setAttribute('color', new T.Float32BufferAttribute(rgb, 3)).setIndex(index)
}
function kelpSkin(clock: { value: number }) {
  const material = new T.MeshLambertMaterial({ name: 'Kelp', vertexColors: true, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'sea-kelp-1'
  material.onBeforeCompile = shader => {
    shader.uniforms.seaClock = clock
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float seaClock;').replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = position;
      {
        // The swell carries it to and fro, and a shiver runs up every blade.
        vec3 foot = (instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        float u = position.y, a = seaClock*.75 - foot.z*.055 + foot.x*.012, b = seaClock*2.3 + foot.x*.7 + foot.z*.9 - u*5.;
        transformed.xz += vec2(.10*sin(a*.7 + 1.),.34*sin(a))*u*u + vec2(cos(b),sin(b*1.13))*.045*u;
        transformed.y -= .10*u*u*abs(sin(a));
      }`)
  }
  return material
}

function fishShape() {
  const at: number[] = [], rgb: number[] = [], index: number[] = [], rings: [number, number, number][] = [[-.5, .01, .01], [-.42, .055, .035], [-.22, .11, .06], [.02, .12, .058], [.24, .07, .032], [.38, .028, .012]], round = 8
  rings.forEach(([z, h, w], k) => {
    for (let i = 0; i < round; i++) {
      const a = i / round * Math.PI * 2, s = Math.sin(a)
      at.push(Math.cos(a) * w, s * h, z)
      const v = T.MathUtils.smoothstep(s, -.3, .6); tint.setRGB(T.MathUtils.lerp(.70, .05, v), T.MathUtils.lerp(.76, .13, v), T.MathUtils.lerp(.80, .17, v)); rgb.push(tint.r, tint.g, tint.b)
      if (k) { const p = (k - 1) * round + i, n = (k - 1) * round + (i + 1) % round; index.push(p, n, p + round, n, n + round, p + round) }
    }
  })
  const tail = at.length / 3
  for (const [y, z] of [[0, .34], [.12, .52], [0, .46], [-.12, .52]]) { at.push(0, y, z); rgb.push(.10, .20, .24) }
  index.push(tail, tail + 1, tail + 2, tail, tail + 2, tail + 3)
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)).setAttribute('color', new T.Float32BufferAttribute(rgb, 3)).setIndex(index)
  fastNormals(g)
  return g
}
function fishSkin(clock: { value: number }) {
  const material = new T.MeshStandardMaterial({ name: 'Shoal', vertexColors: true, roughness: .28, metalness: .35, side: T.DoubleSide })
  material.customProgramCacheKey = () => 'sea-shoal-1'
  material.onBeforeCompile = shader => {
    shader.uniforms.seaClock = clock
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float seaClock;').replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed = position;
      { float b = seaClock*13. + float(gl_InstanceID)*1.7 - position.z*6.; transformed.x += sin(b)*.06*smoothstep(-.35,.5,position.z); }`)
  }
  return material
}

const moteVertex = /* glsl */`
  attribute vec3 lot;
  uniform float seaClock, size;
  varying float shine;
  void main() {
    // A box of drifting specks that goes along with the lens.
    vec3 box = vec3(26.,13.,26.), p = lot*box + vec3(.35*sin(seaClock*.31 + lot.y*40.),-.14*seaClock,.30*cos(seaClock*.27 + lot.x*50.));
    p = cameraPosition + mod(p - cameraPosition + box*.5,box) - box*.5;
    vec4 view = viewMatrix*vec4(p,1.);
    float d = -view.z;
    shine = smoothstep(.5,2.,d)*(1. - smoothstep(9.,13.,d))*(.4 + .6*lot.z)*step(p.y,-.15);
    gl_Position = projectionMatrix*view;
    gl_PointSize = size*(.010 + .016*lot.z*lot.z)/max(.3,d);
  }
`
const moteFragment = /* glsl */`
  uniform vec3 tone;
  varying float shine;
  void main() {
    float r = length(gl_PointCoord*2. - 1.), a = (1. - smoothstep(.2,1.,r))*shine;
    if (a < .01) discard;
    gl_FragColor = vec4(tone,1.);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb*a*.55,a*.10);
  }
`
const bubbleVertex = /* glsl */`
  attribute vec4 birth;   // where and when
  attribute vec4 way;     // how it was thrown, and its size
  uniform float seaClock, size;
  varying float life;
  void main() {
    float age = seaClock - birth.w, r = way.w;
    gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 0.; life = 0.;
    if (age < 0. || age > 4.) return;
    float rise = 1.1 + 9.*r, slow = (1. - exp(-3.2*age))/3.2;
    vec3 p = birth.xyz + way.xyz*slow + vec3(.10*sin(age*9. + birth.x*7.),rise*age,.10*cos(age*8. + birth.z*5.));
    if (p.y > -.03) return;
    vec4 view = viewMatrix*vec4(p,1.);
    gl_Position = projectionMatrix*view;
    gl_PointSize = min(90.,size*r*(1. + .35*age)*2./max(.4,-view.z));
    life = smoothstep(0.,.06,age)*(1. - smoothstep(3.,4.,age))*smoothstep(.5,1.4,-view.z);
  }
`
const bubbleFragment = /* glsl */`
  uniform vec3 tone;
  varying float life;
  void main() {
    vec2 q = gl_PointCoord*2. - 1.; q.y = -q.y;
    float r = length(q), rim = smoothstep(.55,.95,r)*(1. - smoothstep(.95,1.,r)), spark = smoothstep(.24,.05,length(q - vec2(-.35,.42)));
    float a = (rim*.75 + .14*(1. - smoothstep(.9,1.,r)) + spark)*life;
    if (a < .01) discard;
    gl_FragColor = vec4(tone*(1.1 + 1.6*spark),1.);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb*a,a*.8);
  }
`
const shaftVertex = /* glsl */`
  uniform float seaClock;
  uniform vec3 sun;   // the way the light comes down, bent by the water
  varying vec2 at;
  varying float much;
  void main() {
    // Each shaft stands in its own square of a net that lies over the sea.
    float id = float(gl_InstanceID), side = 6.;
    vec2 cell = vec2(mod(id,6.),floor(id/6.)) - 2.5, grid = floor(cameraPosition.xz/side) + cell, h = fract(sin(vec2(dot(grid,vec2(12.9898,78.233)),dot(grid,vec2(39.346,11.135))))*43758.5453);
    vec3 top = vec3((grid.x + h.x)*side,0.,(grid.y + h.y)*side), down = -sun, axis = down, eye = normalize(cameraPosition - top - down*4.), right = normalize(cross(axis,eye));
    float wide = .35 + 1.1*h.x, long_ = 9.;
    vec3 p = top + axis*(position.y*long_) + right*position.x*wide*(1. + .5*position.y);
    vec4 view = viewMatrix*vec4(p,1.);
    at = position.xy;
    float d = length(cameraPosition.xz - top.xz);
    much = (.35 + .65*sin(seaClock*(.5 + h.y) + h.x*30.)*sin(seaClock*.37 + h.y*20.))*(1. - smoothstep(10.,17.,d))*smoothstep(1.2,3.5,-view.z);
    gl_Position = projectionMatrix*view;
  }
`
const shaftFragment = /* glsl */`
  uniform vec3 tone;
  varying vec2 at;
  varying float much;
  void main() {
    float a = max(0.,much)*pow(max(0.,1. - at.x*at.x),2.)*(1. - at.y)*(1. - at.y)*smoothstep(.0,.16,at.y);
    gl_FragColor = vec4(tone*a*.20,1.);
    #include <colorspace_fragment>
    gl_FragColor.a = 0.;
  }
`

interface Shoal { x: number; y: number; z: number; yaw: number; turn: number; from: number; n: number; seed: number }
interface Fish { ox: number; oy: number; oz: number; x: number; y: number; z: number; vx: number; vz: number; yaw: number }

export class SeaUnder {
  readonly root = new T.Group()
  private readonly deep = new T.Group()
  private readonly wall: T.Mesh
  private readonly clock = { value: 0 }
  private readonly size = { value: 700 }
  private readonly shoals: Shoal[] = []
  private readonly fish: Fish[] = []
  private readonly shoal: T.InstancedMesh
  private readonly bubbles: T.Points
  private readonly birth: T.BufferAttribute
  private readonly way: T.BufferAttribute
  private next = 0
  private live = -9
  private owed = 0

  /** keep: places that stay free, as the tunnel through the skerry. */
  constructor(private readonly sea: Sea, x0: number, x1: number, keep: (x: number, z: number) => boolean) {
    this.root.name = 'Sea | under water'
    const random = lots(2027), { land } = sea, rich = activeGraphics().model === 'high' ? 1 : .45, bright = sea.light === 'day' ? 1 : sea.light === 'sunset' ? .8 : sea.light === 'rain' ? .5 : .2
    // Kelp stands in belts where the light still reaches the bottom.
    const spots: [number, number, number, number][] = []
    // Kelp grows in thickets, tall in their middle, with sand between them.
    for (let i = 0; i < 260 && spots.length < 900 * rich; i++) {
      const mx = x0 + (x1 - x0) * random(), off = 30 + 210 * random() ** 1.2, big = 1.6 + 3.4 * random(), n = Math.round((5 + big * 5) * (rich < 1 ? .5 : 1))
      if (Math.sin(mx * .031) + Math.sin(mx * .013 + 2) + Math.sin(off * .06) < -.15) continue
      for (let k = 0; k < n; k++) {
        const a = random() * 6.3, r = Math.sqrt(random()), x = mx + Math.cos(a) * r * big * 1.5, z = land.shoreline(x) - off + Math.sin(a) * r * big, y = land.height(x, z)
        if (y > -1.5 || keep(x, z)) continue
        // Never up to the surface: a boat goes over it.
        spots.push([x, y, z, Math.min(-y * .56, (1.5 + 3.2 * random()) * (1.1 - .55 * r))])
      }
    }
    const kelp = new T.InstancedMesh(kelpShape(), kelpSkin(this.clock), spots.length)
    kelp.name = 'Sea | kelp'
    spots.forEach(([x, y, z, tall], i) => { kelp.setMatrixAt(i, matrix.compose(place.set(x, y - .05, z), turn.setFromEuler(euler.set(0, random() * 6.3, 0)), size.set(1.5 + tall * .55, tall, 1.5 + tall * .55))) })
    kelp.computeBoundingSphere()
    const rocks: [number, number, number, number][] = []
    for (let i = 0; i < 150; i++) {
      const x = x0 + (x1 - x0) * random(), off = 8 + 170 * random(), z = land.shoreline(x) - off, y = land.height(x, z), r = .16 + 1.0 * random() ** 3.2
      if (keep(x, z) || off < 60 && r > .5) continue
      rocks.push([x, y, z, r])
    }
    const stones = new T.InstancedMesh(stoneShape(), stoneSkin(), rocks.length)
    stones.name = 'Sea | stones'
    rocks.forEach(([x, y, z, r], i) => { stones.setMatrixAt(i, matrix.compose(place.set(x, y + r * .12, z), turn.setFromEuler(euler.set(random() - .5, random() * 6.3, random() - .5)), size.set(r * (1.4 + random()), r * (.8 + .6 * random()), r * (1.2 + random())))); const k = .10 + .12 * random(); stones.setColorAt(i, tint.setRGB(k, k * .98, k * .92)) })
    stones.computeBoundingSphere()
    stones.receiveShadow = true
    // Starfish, in every warm colour there is.
    const star = new T.Shape(), arms = 5
    for (let i = 0; i <= arms * 8; i++) { const a = i / (arms * 8) * Math.PI * 2, r = .10 + .20 * Math.pow(.5 + .5 * Math.cos(a * arms), 1.6); if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r); else star.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
    const flat = new T.ExtrudeGeometry(star, { depth: .03, bevelSize: .025, bevelThickness: .03, bevelSegments: 2 }).rotateX(-Math.PI / 2), stars = new T.InstancedMesh(flat, new T.MeshStandardMaterial({ name: 'Starfish', roughness: .7 }), 70)
    stars.name = 'Sea | starfish'
    for (let i = 0; i < 70; i++) { const x = x0 + (x1 - x0) * random(), off = 7 + 80 * random(), z = land.shoreline(x) - off; stars.setMatrixAt(i, matrix.compose(place.set(x, land.height(x, z) + .01, z), turn.setFromEuler(euler.set(0, random() * 6.3, 0)), size.setScalar(.8 + 1.1 * random()))); stars.setColorAt(i, tint.setHSL([.02, .06, .97, .09, .78][i % 5], .78, .42 + .1 * random())) }
    stars.computeBoundingSphere()
    this.root.add(kelp, stones, stars)

    // Three shoals circle over the kelp.
    const each = Math.round(56 * rich)
    for (const [x, off] of [[x0 + (x1 - x0) * .28, 95], [x0 + (x1 - x0) * .52, 150], [x0 + (x1 - x0) * .74, 120], [x0 + (x1 - x0) * .62, 60]]) {
      const z = land.shoreline(x) - off
      this.shoals.push({ x, y: Math.max(land.height(x, z) + 1.3, -3.6), z, yaw: random() * 6, turn: 0, from: this.fish.length, n: each, seed: random() * 9 })
      for (let i = 0; i < each; i++) { const a = random() * 6.3, r = Math.sqrt(random()) * 2.6; this.fish.push({ ox: Math.cos(a) * r, oy: (random() - .5) * 1.5, oz: Math.sin(a) * r * 1.7, x, y: -3, z, vx: 0, vz: 0, yaw: 0 }) }
    }
    this.shoal = new T.InstancedMesh(fishShape(), fishSkin(this.clock), this.fish.length)
    this.shoal.name = 'Sea | shoals'
    this.shoal.frustumCulled = false
    this.shoal.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.root.add(this.shoal)

    // Only for an eye that is under water itself.
    const tone = { value: new T.Color(.52, .80, .80).multiplyScalar(bright) }, over = { transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const
    const motes = new T.BufferGeometry(), count = Math.round(900 * rich)
    motes.setAttribute('lot', new T.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3)).setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 3), 3))
    const specks = new T.Points(motes, new T.ShaderMaterial({ name: 'Sea motes', vertexShader: moteVertex, fragmentShader: moteFragment, uniforms: { seaClock: this.clock, size: this.size, tone }, ...over }))
    const beam = new T.InstancedBufferGeometry()
    beam.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)).setIndex([0, 1, 2, 1, 3, 2])
    beam.instanceCount = 36
    const sun = new T.Vector3(...(sea.light === 'day' ? [-.52, .82, .22] : sea.light === 'sunset' ? [-.44, .72, -.54] : [-.2, .95, -.3]) as [number, number, number]).normalize()
    const shafts = new T.Mesh(beam, new T.ShaderMaterial({ name: 'Sea shafts', vertexShader: shaftVertex, fragmentShader: shaftFragment, uniforms: { seaClock: this.clock, sun: { value: sun }, tone: { value: tone.value.clone().multiplyScalar(sea.light === 'day' || sea.light === 'sunset' ? 1.25 : .35) } }, ...over, side: T.DoubleSide }))
    const rising = new T.BufferGeometry(), room = 700
    this.birth = new T.BufferAttribute(new Float32Array(room * 4).fill(-99), 4).setUsage(T.DynamicDrawUsage)
    this.way = new T.BufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage)
    rising.setAttribute('birth', this.birth).setAttribute('way', this.way).setAttribute('position', new T.Float32BufferAttribute(new Float32Array(room * 3), 3))
    this.bubbles = new T.Points(rising, new T.ShaderMaterial({ name: 'Sea bubbles', vertexShader: bubbleVertex, fragmentShader: bubbleFragment, uniforms: { seaClock: this.clock, size: this.size, tone: { value: tone.value.clone().lerp(new T.Color(1, 1, 1), .5).multiplyScalar(.9) } }, ...over }))
    for (const o of [specks, shafts, this.bubbles]) { o.frustumCulled = false; o.renderOrder = -1 }
    specks.name = 'Sea | motes'; shafts.name = 'Sea | shafts'; this.bubbles.name = 'Sea | bubbles'
    // Far off there is only water, whatever stands behind it.
    this.wall = new T.Mesh(new T.CylinderGeometry(240, 240, 60, 48, 1, true).translate(0, -29.4, 0), new T.MeshBasicMaterial({ name: 'Sea wall', color: 0x000000, fog: true, toneMapped: false, side: T.BackSide }))
    this.wall.name = 'Sea | far water'
    this.wall.frustumCulled = false
    this.deep.add(this.wall, shafts, specks)
    this.deep.visible = this.bubbles.visible = false
    this.root.add(this.deep, this.bubbles)
  }

  /** Air that goes under with something: n bubbles round a place. */
  blow(x: number, y: number, z: number, n: number, spread: number, vx = 0, vy = 0, vz = 0, big = 1) {
    const { birth, way } = this, room = birth.count
    this.owed += n
    let k = 0
    while (this.owed >= 1) {
      this.owed--; k++
      const i = this.next = (this.next + 1) % room, r = () => Math.random() - .5
      birth.setXYZW(i, x + r() * spread * 2, y + r() * spread, z + r() * spread * 2, this.clock.value - Math.random() * .016)
      way.setXYZW(i, vx + r() * 2.4, vy + r() * 1.6, vz + r() * 2.4, (.012 + .055 * Math.random() ** 3) * big)
    }
    if (!k) return
    this.live = this.clock.value
    birth.needsUpdate = way.needsUpdate = true
  }

  update(dt: number, t: number, at: { x: number, y: number, z: number, vx: number, vz: number, r: number }, submerged: boolean) {
    this.clock.value = t
    this.deep.visible = submerged
    this.wall.position.set(at.x, 0, at.z)
    this.bubbles.visible = t - this.live < 4.2
    if (!(dt > 0)) return
    const { shoals, fish } = this
    let any = false
    for (const s of shoals) {
      if ((s.x - at.x) ** 2 + (s.z - at.z) ** 2 > 170 ** 2) continue
      any = true
      s.turn += dt * .22
      const cx = s.x + Math.cos(s.turn + s.seed) * 9, cz = s.z + Math.sin((s.turn + s.seed) * 1.3) * 7, heading = Math.atan2(-Math.sin(s.turn + s.seed) * 9, -Math.cos((s.turn + s.seed) * 1.3) * 9.1), sn = Math.sin(heading), c = Math.cos(heading), tight = .75 + .25 * Math.sin(t * .6 + s.seed)
      for (let i = s.from; i < s.from + s.n; i++) {
        const f = fish[i], gx = cx + (f.ox * c + f.oz * sn) * tight, gz = cz + (f.ox * sn - f.oz * c) * tight, gy = s.y + f.oy * tight + .25 * Math.sin(t * .8 + i)
        let ax = (gx - f.x) * 1.5, az = (gz - f.z) * 1.5
        // They part before whatever comes, long before it is there.
        const dx = f.x - at.x - at.vx * .25, dz = f.z - at.z - at.vz * .25, d = Math.hypot(dx, dz), shy = at.r + 5.5
        if (d < shy) { const k = (shy - d) * 26 / (d || 1); ax += dx * k; az += dz * k }
        f.vx += (ax - f.vx * 1.9) * dt * 2; f.vz += (az - f.vz * 1.9) * dt * 2
        f.x += f.vx * dt; f.z += f.vz * dt; f.y += (gy - f.y) * Math.min(1, dt * 1.4)
        const yaw = Math.hypot(f.vx, f.vz) > .15 ? Math.atan2(f.vx, -f.vz) : heading
        f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * Math.min(1, dt * 7)
        this.shoal.setMatrixAt(i, matrix.compose(place.set(f.x, Math.min(f.y, -.55), f.z), turn.setFromEuler(euler.set(0, -f.yaw, 0)), size.setScalar(.40 + .16 * ((i * 7) % 5) / 5)))
      }
    }
    this.shoal.visible = any
    if (any) this.shoal.instanceMatrix.needsUpdate = true
  }
  /** Height of the picture in pixels, for round specks of the right size. */
  view(camera: T.PerspectiveCamera, height: number) { this.size.value = height / (2 * Math.tan(camera.fov * Math.PI / 360)) }
}
export const underSea = () => aerialUniforms.aerialSea.value.w > .5

/** The bubble of air that goes down with a machine: a clear dome that pops up over the seats and away again. */
export class AirDome {
  readonly mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private size = 0
  private rate = 0
  constructor() {
    const material = new T.ShaderMaterial({
      name: 'Air dome', transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        varying vec3 n, eye, at;
        void main() { vec4 view = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); eye = normalize(-view.xyz); at = position; gl_Position = projectionMatrix*view; }`,
      fragmentShader: /* glsl */`
        varying vec3 n, eye, at;
        void main() {
          vec3 a = normalize(n);
          float f = pow(1. - abs(dot(a,normalize(eye))),2.6), spark = smoothstep(.93,.985,dot(a,normalize(vec3(-.45,.72,.53)))) + .5*smoothstep(.975,.995,dot(a,normalize(vec3(.55,.35,.76))));
          vec3 light = mix(vec3(.55,.85,.95),vec3(1.),f)*f*.8 + spark;
          // A hoop round its foot, like the seal of a diver's helmet.
          gl_FragColor = vec4(light,1.);
          #include <colorspace_fragment>
          gl_FragColor.a = f*.30 + spark*.5;
        }`,
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI * .56), material)
    this.mesh.name = 'Sea | air dome'
    this.mesh.visible = false
  }
  /** at: the middle of the machine. */
  update(dt: number, on: boolean, root: T.Object3D, wide: number, long: number, foot: number) {
    this.rate += (((on ? 1 : 0) - this.size) * (on ? 190 : 420) - this.rate * (on ? 13 : 34)) * Math.min(dt, .03)
    this.size = Math.max(0, this.size + this.rate * Math.min(dt, .03))
    this.mesh.visible = this.size > .04
    if (!this.mesh.visible) return
    const { mesh } = this
    mesh.position.set(0, foot, .1).applyQuaternion(root.quaternion).add(root.position)
    mesh.quaternion.copy(root.quaternion)
    mesh.scale.set(wide * this.size, wide * 1.12 * this.size, long * this.size)
  }
}
