import * as T from 'three'
import { coatTile } from './coat-tile'
import { fastNormals } from './fast-normals'
import { gpuJob } from './gpu-jobs'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from './late-light'
import { ringUpload } from './ring-upload'
import { sprayTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// Water under pressure and what it throws about: the jet itself, which bends when the
// lance swings because every part of it left at its own moment; the white burst where it
// hits; mist that hangs and shows a rainbow when the sun stands behind the lens; and
// flakes of whatever came off, that fly, fall and lie. Everything is written once and
// the graphics card works out where it is now, so a pause holds it still.

const over = { transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor } as const
const lay = /* glsl */`
  gl_FragColor = linearToOutputTexel(vec4(max(light,0.),1.)); gl_FragColor = vec4(gl_FragColor.rgb*cover,cover);
`
/** Sun, sky and the colours of a rainbow, for anything wet. */
export const bowGLSL = /* glsl */`
  // One drop sends each colour back at its own angle to the sun: violet 40.6, red 42.4 degrees. Drawn twice as wide as it is.
  vec3 bow(vec3 ray, vec3 sun) {
    float a = degrees(acos(clamp(dot(ray,-sun),-1.,1.)));
    float t = (a - 38.6)/5.4, u = (55.6 - a)/6.4;
    vec3 one = clamp(vec3(1.35 - 3.2*abs(t - .86),1.2 - 3.4*abs(t - .50),1.25 - 3.4*abs(t - .16)),0.,1.) + vec3(.35,0.,.5)*smoothstep(.22,.0,abs(t - .02));
    vec3 two = clamp(vec3(1.2 - 3.2*abs(u - .84),1.1 - 3.4*abs(u - .5),1.1 - 3.4*abs(u - .18)),0.,1.);
    return one + .28*two + .07*smoothstep(39.5,36.,a);
  }
`

const past = 20
/** One jet. set() every frame, on or off. */
export class Jet {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly from = Array.from({ length: past }, () => new T.Vector4())
  private readonly go = Array.from({ length: past }, () => new T.Vector4())
  private last = -1
  constructor(clock: T.IUniform<number>) {
    const g = new T.BufferGeometry(), at: number[] = [], index: number[] = [], rows = 56
    for (const layer of [0, 1]) for (let i = 0; i <= rows; i++) for (const s of [-1, 1]) {
      at.push(s, i / rows, layer)
      const n = at.length / 3 - 1
      if (i && s > 0) index.push(n - 3, n - 2, n - 1, n - 2, n, n - 1)
    }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    g.setIndex(index)
    const material = new T.ShaderMaterial({ name: 'Water jet', ...over, uniforms: { ...volumeSky, clock, coatTile: { value: coatTile.map }, from: { value: this.from }, go: { value: this.go }, flight: { value: 0 }, wide: { value: new T.Vector2(.01, .1) }, foamy: { value: 0 } },
      vertexShader: /* glsl */`
        uniform float clock, flight;
        uniform vec2 wide;
        uniform vec4 from[${past}], go[${past}];
        varying vec2 at;
        varying float born, power, layer, away;
        varying vec3 seen;
        void main() {
          float age = position.y*flight, when = clock - age;
          vec4 a = from[0], b = go[0];
          for (int i = 1; i < ${past}; i++) if (from[i - 1].w > when) { float k = clamp((when - from[i].w)/max(1e-4,from[i - 1].w - from[i].w),0.,1.); a = mix(from[i],from[i - 1],k); b = mix(go[i],go[i - 1],k); }
          vec3 v = b.xyz + vec3(0.,-9.81*age,0.), p = a.xyz + b.xyz*age - vec3(0.,4.905*age*age,0.);
          vec3 side = normalize(cross(v,cameraPosition - p));
          float w = mix(wide.x,wide.y,position.y)*mix(1.,2.3,position.z);
          p += side*position.x*w;
          at = position.xy; born = when; power = b.w; layer = position.z;
          vec4 view = viewMatrix*vec4(p,1.);
          away = -view.z; seen = p;
          gl_Position = projectionMatrix*view;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D coatTile;
        uniform vec3 volumeSun, volumeKey, volumeDome;
        uniform float foamy;
        varying vec2 at;
        varying float born, power, layer, away;
        varying vec3 seen;
        ${bowGLSL}
        void main() {
          if (power <= .01) discard;
          float edge = 1. - at.x*at.x, u = at.y;
          float a = texture2D(coatTile,vec2(at.x*.21 + .3,born*2.7)).b, b = texture2D(coatTile,vec2(at.x*.55 + .7,born*7.3)).b, beads = texture2D(coatTile,vec2(at.x*.9,born*11.)).g;
          // A rod of glass at the nozzle, threads further out, drops at the end.
          float torn = mix(-.25,.52,sqrt(u)), body = smoothstep(torn,torn + .30,.55*a + .45*b + .15*edge), drops = smoothstep(.62,.85,beads)*u;
          float cover = (layer < .5 ? edge*(body*.92 + drops*.5) : edge*edge*edge*.20*(.4 + a)*smoothstep(0.,.25,u))*power;
          cover = clamp(cover*mix(1.,1.35,foamy),0.,.96)*smoothstep(.25,.8,away);
          if (cover < .004) discard;
          vec3 ray = normalize(seen - cameraPosition);
          float through = pow(max(0.,dot(ray,volumeSun)),6.), glint = smoothstep(.62,.9,b)*edge;
          vec3 light = volumeDome*(1.05 + .3*a) + volumeKey*(.24 + .55*glint + 1.4*through) + bow(ray,volumeSun)*volumeKey*.35*layer;
          light = mix(light,volumeDome*1.2 + volumeKey*.75,foamy);
          ${lay}
        }` })
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Water jet'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }
  /** eye and way in the world, metres a second, metres to where it ends, half widths at the nozzle and at the end. */
  set(clock: number, eye: T.Vector3, way: T.Vector3, speed: number, length: number, near: number, end: number, power: number, foamy = 0) {
    const { from, go } = this, u = this.mesh.material.uniforms
    if (clock !== this.last) {
      if (this.last >= 0 && clock > this.last) for (let i = past - 1; i > 0; i--) { from[i].copy(from[i - 1]); go[i].copy(go[i - 1]) }
      this.last = clock
    }
    from[0].set(eye.x, eye.y, eye.z, clock)
    go[0].set(way.x * speed, way.y * speed, way.z * speed, power)
    u.flight.value = length / speed
    u.wide.value.set(near, end)
    u.foamy.value = foamy
    this.mesh.visible = go.some(g => g.w > .01)
  }
}

const heaps = 700, flakes = 1400, drops = 1600
function ring(rows: number, names: readonly string[]) {
  const stride = 4 * names.length, data = new Float32Array(rows * stride), buffer = new T.InstancedInterleavedBuffer(data, stride)
  buffer.setUsage(T.DynamicDrawUsage)
  const upload = ringUpload(buffer, rows), geometry = new T.InstancedBufferGeometry()
  names.forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, 4 * i)))
  geometry.instanceCount = 0
  let next = 0, dirty = 0
  return { geometry, put(...row: number[]) { data.set(row, next * stride); next = (next + 1) % rows; dirty++; geometry.instanceCount = Math.max(geometry.instanceCount, next || rows) }, flush() { upload(next, Math.min(dirty, rows)); dirty = 0 } }
}
const quad = (g: T.BufferGeometry) => { g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]) }

export class Water {
  readonly root = new T.Group()
  readonly clock = { value: 0 }
  private readonly white = ring(heaps, ['birth', 'motion', 'shape'])
  private readonly bits = ring(flakes, ['birth', 'motion', 'shape', 'tint'])
  private readonly beads = ring(drops, ['birth', 'motion'])
  private readonly free: () => void
  private readonly materials: T.Material[]
  private state = 1
  private readonly c = new T.Color()
  constructor(private readonly ground: (x: number, z: number) => number, jets = 1) {
    this.root.name = 'Water'
    this.jets = Array.from({ length: jets }, () => new Jet(this.clock))
    for (const j of this.jets) this.root.add(j.mesh)
    quad(this.white.geometry); quad(this.beads.geometry)
    const puff = new T.ShaderMaterial({ name: 'White water', ...laidSmoke, uniforms: { ...lateUniforms, ...volumeSky, clock: this.clock, water: { value: volumes.spray.texture } },
      vertexShader: /* glsl */`
        uniform float clock;
        attribute vec4 birth, motion, shape; // size, cover, how fine, a lot
        varying vec2 at;
        varying float away, big, which, torn, thick, fine, up_;
        varying vec3 seen;
        void main() {
          float age = clock - birth.w, f = age/max(.001,motion.w);
          if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
          fine = shape.z;
          float drag = mix(1.6,2.6,fine), fall = mix(9.81,.35,fine), left = exp(-drag*age), run = (1. - left)/drag;
          vec3 p = birth.xyz + motion.xyz*run, v = motion.xyz*left;
          p.y -= .5*fall*age*age; v.y -= fall*age;
          p.xz += vec2(-.8,-.35)*(age - run)*fine;
          float radius = shape.x*(.45 + 1.5*(1. - exp(-4.*age)) + .8*age*fine);
          vec4 view = viewMatrix*vec4(p,1.);
          vec2 flight = (mat3(viewMatrix)*v).xy;
          float speed = length(flight), tilt = (fract(shape.w*.37) - .5)*mix(.5,6.,fine), c = cos(tilt), s = sin(tilt);
          vec2 up = speed > .01 ? flight/speed : vec2(0.,1.);
          up = vec2(c*up.x - s*up.y,s*up.x + c*up.y);
          view.xy += (vec2(up.y,-up.x)*position.x + up*position.y)*radius;
          away = -view.z; big = radius; torn = f; which = floor(fract(shape.w*.731)*8.);
          thick = shape.y*smoothstep(0.,.05,age)*(1. - f*f)*smoothstep(.5,1.8,away);
          at = position.xy*.5 + .5;
          up_ = (up*position.y + vec2(up.y,-up.x)*position.x).y;
          seen = p;
          gl_Position = projectionMatrix*view;
        }`,
      fragmentShader: /* glsl */`
        ${volumeGLSL}
        ${smokeGLSL}
        uniform sampler2D water;
        uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
        varying vec2 at;
        varying float away, big, which, torn, thick, fine, up_;
        varying vec3 seen;
        ${bowGLSL}
        void main() {
          vec4 w = texture2D(water,volumeTile(at,which,vec2(${sprayTiles.cols.toFixed(1)},${sprayTiles.rows.toFixed(1)})));
          float hold = smoothstep(torn*.95 - .24,torn*.95 + .10,w.a), strands = w.r*hold*(1. - fine), beads = w.g*(1. - .8*fine);
          float cover = 1. - exp(-(strands*2.1 + beads*1.5 + w.b*mix(.5,1.1,fine)*(1. - .45*torn))*thick);
          cover *= room(away,big);
          if (cover < .003) discard;
          vec3 ray = normalize(seen - cameraPosition);
          float through = pow(max(0.,dot(ray,volumeSun)),5.), lobe = smoothstep(-1.1,1.15,.8*up_ + 1.1*(max(strands,beads) - .3));
          vec3 light = volumeKey*(mix(.20,.66,lobe) + 1.2*through) + volumeDome*mix(.7,1.1,lobe) + volumeGround*.2;
          // A breath of colour, never a coloured cloud.
          light += bow(ray,volumeSun)*volumeKey*mix(.03,.13,fine*fine);
          LAY_SMOKE(light,cover)
        }` })
    const mist = new T.Mesh(this.white.geometry, puff)
    drawLate(mist, 'smoke', 'splash')
    const bead = new T.ShaderMaterial({ name: 'Drops', ...over, uniforms: { ...volumeSky, clock: this.clock },
      vertexShader: /* glsl */`
        uniform float clock;
        attribute vec4 birth, motion;
        varying vec2 at;
        varying float left;
        void main() {
          float age = clock - birth.w, size = fract(motion.w)*.03, life = floor(motion.w)*.05;
          if (age < 0. || age >= life) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float k = 1.1, e = exp(-k*age), run = (1. - e)/k;
          vec3 v = vec3(motion.x*e,(motion.y + 9.81/k)*e - 9.81/k,motion.z*e), p = birth.xyz + vec3(motion.x*run,(motion.y + 9.81/k)*run - 9.81/k*age,motion.z*run);
          vec4 view = viewMatrix*vec4(p,1.);
          vec2 way = (mat3(viewMatrix)*v).xy;
          float speed = length(way);
          way = speed > .01 ? way/speed : vec2(0.,1.);
          float thin = max(size,-view.z*.00055);
          view.xy += vec2(way.y,-way.x)*position.x*thin + way*position.y*(thin + min(speed*.004,thin));
          at = position.xy; left = min(1.,size/thin*1.2)*(1. - smoothstep(.7,1.,age/life));
          gl_Position = projectionMatrix*view;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 volumeKey, volumeDome;
        varying vec2 at;
        varying float left;
        void main() {
          float d = dot(at,at);
          if (d > 1.) discard;
          float cover = (1. - d*d)*.72*left;
          vec3 light = volumeDome*(.7 + .7*at.y) + volumeKey*(.25 + 2.6*smoothstep(.35,.0,length(at - vec2(-.25,.35))));
          ${lay}
        }` })
    const beadMesh = new T.Mesh(this.beads.geometry, bead)
    beadMesh.renderOrder = 3
    // A torn chip, a little hollow.
    const chip = new T.IcosahedronGeometry(1, 0), p = chip.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .5 * Math.abs(Math.sin(x * 7.1 + y * 3.7 + z * 11.3)); p.setXYZ(i, x * k, y * k * .34 + x * x * .22, z * k) }
    fastNormals(chip)
    this.bits.geometry.setAttribute('position', p); this.bits.geometry.setAttribute('normal', chip.attributes.normal)
    const flake = new T.ShaderMaterial({ name: 'Flakes', toneMapped: false, uniforms: { ...volumeSky, clock: this.clock },
      vertexShader: /* glsl */`
        uniform float clock;
        uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
        attribute vec4 birth, motion, shape, tint; // size, when it lands, a lot, how it lies
        varying vec3 lit;
        mat3 turn(vec3 a, float r) { float c = cos(r), s = sin(r), t = 1. - c; return mat3(t*a.x*a.x + c,t*a.x*a.y + s*a.z,t*a.x*a.z - s*a.y,t*a.x*a.y - s*a.z,t*a.y*a.y + c,t*a.y*a.z + s*a.x,t*a.x*a.z + s*a.y,t*a.y*a.z - s*a.x,t*a.z*a.z + c); }
        void main() {
          float age = clock - birth.w;
          if (age < 0. || age >= motion.w) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float fly = min(age,shape.y), down = age - fly, lot = shape.z;
          vec3 q = birth.xyz + motion.xyz*fly - vec3(0.,4.905*fly*fly,0.);
          float slide = 1. - exp(-9.*down), hop = down > 0. ? max(0.,.9*down - 4.9*down*down) : 0.;
          q.xz += motion.xz*.10*slide; q.y += hop;
          vec3 axis = normalize(vec3(sin(lot*31.),.35,cos(lot*17.)));
          mat3 spin = turn(axis,lot*6. + (6. + 9.*lot)*(fly + .15*slide)*(1. - smoothstep(0.,.25,down)) );
          float size = shape.x*smoothstep(motion.w,motion.w - .4,age);
          vec3 local = position, n = normal;
          vec3 a = mix(spin*local,vec3(local.x,local.y,local.z),smoothstep(0.,.25,down));
          n = normalize(mix(spin*n,n,smoothstep(0.,.25,down)));
          float sun = max(0.,dot(n,volumeSun));
          lit = tint.rgb*(volumeKey*sun + mix(volumeGround,volumeDome,.5 + .5*n.y));
          gl_Position = projectionMatrix*viewMatrix*vec4(q + a*size,1.);
        }`,
      fragmentShader: 'varying vec3 lit; void main() { gl_FragColor = linearToOutputTexel(vec4(lit,1.)); }' })
    const flakeMesh = new T.Mesh(this.bits.geometry, flake)
    this.materials = [puff, bead, flake]
    for (const [mesh, name] of [[mist, 'White water'], [beadMesh, 'Drops'], [flakeMesh, 'Flakes']] as const) { mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; this.root.add(mesh) }
    this.free = gpuJob(r => { coatTile.bake(r); volumes.bake(r) })
  }
  readonly jets: Jet[]
  private random() { return ((this.state = Math.imul(this.state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296 }
  /** A torn heap of white water; fine 1 is mist that hangs. */
  heap(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, cover: number, fine: number) {
    this.white.put(x, y, z, this.clock.value, vx, vy, vz, life, size, cover, fine, this.random() * 100)
  }
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) {
    this.beads.put(x, y, z, this.clock.value, vx, vy, vz, Math.max(1, Math.round(life / .05)) + Math.min(.99, size / .03))
  }
  /** Something that came off, so large (half its width in metres), of a colour. It lands on the ground, or on floor. */
  flake(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, colour: T.Color | number, stay = 5, floor?: number) {
    const c = typeof colour === 'number' ? this.c.setHex(colour) : colour, down = (h: number) => (vy + Math.sqrt(Math.max(0, vy * vy + 19.62 * Math.max(0, y - h)))) / 9.81
    let t = down(floor ?? this.ground(x, z))
    if (floor === undefined) t = down(this.ground(x + vx * t, z + vz * t) + size * .3)
    this.bits.put(x, y, z, this.clock.value, vx, vy, vz, t + stay, size, t, this.random(), 0, c.r, c.g, c.b, 1)
  }
  /** Where a jet hits: point and slope of the surface, the way it came, how hard (0 to 1), and seconds. */
  burst(at: T.Vector3, n: T.Vector3, way: T.Vector3, power: number, wide: number, dt: number) {
    const r = () => this.random(), r1 = () => r() * 2 - 1, d = way.x * n.x + way.y * n.y + way.z * n.z
    // Along the wall away from where it came, and back.
    const ox = way.x - 2 * d * n.x, oy = way.y - 2 * d * n.y, oz = way.z - 2 * d * n.z
    this.owed += dt * power
    for (; this.owed > 1 / 60; this.owed -= 1 / 60) {
      const s = 2.2 + 3.4 * r(), a = r1() * .9, b = r1() * .9, c = r1() * .9
      this.heap(at.x + n.x * .05 + a * wide, at.y + n.y * .05 + b * wide, at.z + n.z * .05 + c * wide, (ox * .55 + n.x * .5 + a * .9) * s, (oy * .45 + n.y * .5 + b * .8 + .15) * s, (oz * .55 + n.z * .5 + c * .9) * s, .26 + .20 * r(), .09 + wide * .36 + .07 * r(), .36, .12)
      for (let i = 0; i < 6; i++) {
        const q = 1.6 + 5.5 * r() * r(), u = r1(), v = r1(), w = r1()
        this.drop(at.x + n.x * .03 + u * wide * .6, at.y + n.y * .03 + v * wide * .6, at.z + n.z * .03 + w * wide * .6, (ox * .4 + n.x * .7 + u) * q, (oy * .4 + n.y * .6 + v + .3) * q, (oz * .4 + n.z * .7 + w) * q, .35 + .6 * r(), .004 + .010 * r() * r())
      }
      if (r() < .12) this.heap(at.x + n.x * .3, at.y + n.y * .3 + .1, at.z + n.z * .3, n.x * 1.1 + r1() * .5, .5 + .5 * r(), n.z * 1.1 + r1() * .5, .9 + .7 * r(), .26 + .26 * r(), .08, 1)
    }
  }
  private owed = 0
  update(dt: number) {
    this.clock.value += dt
    this.white.flush(); this.beads.flush(); this.bits.flush()
  }
  dispose() {
    this.free()
    for (const m of this.materials) m.dispose()
    for (const g of [this.white, this.bits, this.beads]) g.geometry.dispose()
    for (const j of this.jets) { j.mesh.geometry.dispose(); j.mesh.material.dispose() }
  }
}
