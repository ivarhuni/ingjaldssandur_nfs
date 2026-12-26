import * as T from 'three'
import { fastNormals } from './fast-normals'
import { FordSplash } from './ford-splash'
import { activeGraphics } from './graphics'
import type { RoughPlan, Toy } from './rough-plan'
import type { SkyLight } from './sky'
import type { HeathToys } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'
import { toyLayers, toySkins } from './toy-skins'
import { moonlight, moonlit, snowTone } from './toy-surface'
import type { Track } from './types'

// What lies in the heath and gets a car wet: sheets of mud with old ruts in
// them, puddles in a row, brown water at the foot of a ditch, and ice in the
// winter. All of it is one draw on the ground. A wheel that goes in throws it
// up on both sides, rings run out from where it was.

const Pool = { Puddle: 0, Mud: 1, Ditch: 2, Ice: 3 } as const
type Kind = typeof Pool[keyof typeof Pool]
/** A lake of its own, in its own axes: metres ahead and to the right of its middle. */
interface Lake { kind: Kind, x: number, z: number, fx: number, fz: number, along: number, across: number, power: number, reach: number }
const rings = 8, macro = toyLayers.length - 1

const head = /* glsl */`
  uniform highp sampler2DArray toySkins;
  uniform float poolTime, poolRain, poolNight;
  uniform vec4 moonShade;
  uniform vec3 poolSnow, moonFace;
  uniform vec4 poolRings[${rings}];
  varying vec4 vPool; // how far in from the rim, 0 to 1; kind; lot; half its width
  varying vec2 vOwn;  // metres right and ahead of the middle
  varying vec3 vSpot;
  vec3 poolMacro(vec2 p) { return texture(toySkins,vec3(p,${macro}.)).rgb; }
  // How high the mud stands: clods, and the ruts of whoever came through before.
  float poolMud(vec2 p, vec2 own) {
    vec3 a = poolMacro(p*.17), b = poolMacro(p*.61 + .31), c = poolMacro(p*1.9 + .77);
    float rut = min(abs(abs(own.x + .35*sin(own.y*.31 + vPool.z*9.)) - .82),abs(abs(own.x - .7 + .5*sin(own.y*.23 + vPool.z*5.)) - .80));
    float trough = 1. - smoothstep(.10,.34,rut), shoulder = smoothstep(.22,.36,rut)*(1. - smoothstep(.36,.62,rut));
    return .52*a.b + .36*b.r + .08*c.b + .17*shoulder - .36*trough*(.6 + .6*b.g) + .035*trough*smoothstep(.35,.5,abs(fract(own.y*2.9 + own.x*.6) - .5))*c.r;
  }
  vec2 poolLean = vec2(0.);
  float poolShine = 1.;
  float poolRough = .8, poolFlat = 0.;
`
const body = /* glsl */`
  {
    int kind = int(vPool.y + .5);
    vec2 p = vSpot.xz, own = vOwn;
    vec3 a = poolMacro(p*.19 + vPool.z), b = poolMacro(p*.83 + .4);
    float edge = vPool.x + (a.r - .5)*.62 + (b.b - .5)*.30 - .14;
    float soft = max(fwidth(edge),1e-3);
    diffuseColor.a = clamp(.5 + edge/soft,0.,1.);
    // A frozen pond has no rim of its own. The wind has laid snow over it in long tongues, and where that is
    // thick the sheet is gone and the snow of the land is seen, in the land's own light.
    float drifted = 0.;
    vec2 ownX = dFdx(own), ownY = dFdy(own);
    if (kind == ${Pool.Ice}) {
      const vec2 wind = vec2(.921,.389);
      float tongue = poolMacro(vec2(dot(p,wind)*.055,dot(p,vec2(-wind.y,wind.x))*.23) + vPool.z).r;
      drifted = 1.15 - 1.82*vPool.x + 1.5*(tongue - .5) + .17*(b.b - .5);
      diffuseColor.a = 1. - smoothstep(.45,.95,drifted);
    }
    if (diffuseColor.a < .02) discard;
    float inside = smoothstep(.06,.34,edge);
    // Rings from the wheels, and from the rain.
    vec2 wave = vec2(0.);
    for (int i=0;i<${rings};i++) {
      vec4 r = poolRings[i];
      float t = poolTime - r.z;
      if (t < 0. || t > 3. || r.w <= 0.) continue;
      vec2 d = p - r.xy;
      float l = max(length(d),.05), front = l - .2 - t*2.3;
      wave += d/l*cos(front*8.)*exp(-front*front*2.2 - t*1.5)*r.w;
    }
    // A breath of wind on the water.
    wave += vec2(.92,.39)*.020*cos(dot(p,vec2(4.6,1.9)) + poolTime*2.1 + 3.*a.r) + vec2(.60,.80)*.016*cos(dot(p,vec2(4.7,6.4)) - poolTime*2.7 + 4.*a.b)
      + vec2(-.35,.94)*.012*cos(dot(p,vec2(-4.3,11.6)) + poolTime*3.6 + 3.*b.r) + vec2(.98,-.2)*.010*cos(dot(p,vec2(17.,-3.4)) - poolTime*4.4 + 3.*b.g);
    if (poolRain > 0.) for (int i=0;i<2;i++) {
      vec2 g = p*(3.1 + float(i)*1.7) + float(i)*7.3, c = floor(g), f = fract(g) - .5;
      float lot = fract(sin(dot(c,vec2(12.99,78.23)))*43758.5), t = fract(poolTime*1.3 + lot), l = length(f - (vec2(fract(lot*17.),fract(lot*31.)) - .5)*.5), front = l - t*.45;
      wave += normalize(f + 1e-3)*cos(front*50.)*exp(-front*front*500.)*(1. - t)*.35*poolRain;
    }
    vec3 rim = vec3(.082,.056,.034)*(.7 + .7*b.b), col = rim;
    poolRough = .80;
    if (kind == ${Pool.Mud}) {
      const float e = .06;
      float h = poolMud(p,own), hx = poolMud(p + vec2(e,0.),own + vec2(e*.7,0.)), hz = poolMud(p + vec2(0.,e),own + vec2(0.,e*.7));
      vec2 lean = vec2(hx - h,hz - h)/e*.15;
      float wet = smoothstep(.03,-.03,h - (.20 + .22*inside))*inside;
      // Chocolate where it is wet, paler where the crests have begun to dry.
      col = mix(vec3(.052,.031,.017),vec3(.120,.078,.045),smoothstep(.38,.72,h))*(.86 + .28*b.r);
      col = mix(rim,col,inside);
      poolRough = mix(mix(.42,.72,smoothstep(.40,.74,h)),.05,wet);
      poolShine = mix(.30,.62,wet);
      col = mix(col,vec3(.046,.030,.018),wet*.85);
      poolLean = mix(lean*(.4 + .6*inside),wave,wet);
    } else if (kind == ${Pool.Ice}) {
      // A hand's breadth of clear ice over dark water. What is pale in it lies deep and slides under the eye.
      vec3 eye = normalize(cameraPosition - vSpot);
      float deep = poolMacro((p - eye.xz/max(eye.y,.25)*.22)*.13 + vPool.z*3.).r;
      col = mix(vec3(.012,.046,.062),vec3(.050,.150,.178),smoothstep(.35,.85,deep));
      // A few long cracks from shore to shore: a white line, and beside it the wall of the crack that leans down into the ice.
      // Each is as wide as it is, never less than its share of a point of the picture, so none of them crawls.
      float crack = 0., wall = 0.;
      for (int i=0;i<5;i++) {
        float k = fract(vPool.z*7.31 + float(i)*.618), turn = 6.28318*(vPool.z + float(i)*.2764), side = k > .5 ? 1. : -1., big = i < 2 ? 1. : 0.;
        vec2 n = vec2(cos(turn),sin(turn));
        float s = dot(own,vec2(-n.y,n.x)), d = dot(own,n) - (k - .5)*1.2*vPool.w - .30*sin(s*.52 + k*40.) - .07*sin(s*1.9 + k*90.) - .02*sin(s*5.3 + k*17.);
        float px = abs(dot(n,ownX)) + abs(dot(n,ownY)) + 1e-4, w = mix(.009,.030,big)*(.8 + .45*sin(s*.8 + k*30.));
        // The small ones begin at a point of their own and run one way.
        float runs = max(big,smoothstep(-.3,.9,s*side + 1.5*k));
        crack = max(crack,runs*clamp((w - abs(d))/px + .5,0.,1.)*min(1.,2.*w/px));
        wall = max(wall,runs*mix(.35,.8,big)*smoothstep(-px,px,d*side)*exp(-max(d*side,0.)*mix(17.,7.,big))*(1. - smoothstep(.1,.5,px)));
      }
      float scour = poolMacro(vec2(dot(p,vec2(-.389,.921))*.42,dot(p,vec2(.921,.389))*.035)).g;
      col += vec3(.030,.052,.056)*smoothstep(.55,.9,scour);
      col = mix(col,vec3(.22,.40,.44),.55*wall);
      col = mix(col,vec3(.66,.80,.85),.85*crack);
      // Thin snow on it, before it is thick enough to hide it.
      float dust = .82*smoothstep(-.12,.62,drifted);
      col = mix(col,vec3(.88,.93,.98)*poolSnow,dust);
      poolRough = mix(.13 + .10*scour + .3*crack,.85,smoothstep(0.,.5,dust));
      poolShine = 1. - .7*dust;
      poolFlat = .85;
    } else {
      float peat = kind == ${Pool.Ditch} ? 1. : 0.;
      float water = smoothstep(.10,.20,edge);
      vec3 deep = mix(vec3(.050,.048,.036),vec3(.050,.031,.014),peat);
      col = mix(rim,mix(vec3(.105,.080,.052),deep,smoothstep(.12,.55,edge)),water);
      // Duckweed lies along the quiet edges of a ditch.
      float weed = peat*smoothstep(.55,.63,b.g*.6 + a.b*.4 - .22*edge)*water;
      col = mix(col,vec3(.10,.17,.028)*(.7 + .6*b.r),weed);
      poolRough = mix(mix(.62,.045,water),.6,weed);
      poolLean = wave*water;
    }
    diffuseColor.rgb = col;
  }
`

function lakeOf(toy: Toy, winter: boolean): Kind | undefined {
  switch (toy.kind) {
    case 'mud': return winter ? Pool.Ice : Pool.Mud
    case 'puddle': return winter ? Pool.Ice : Pool.Puddle
    case 'ditch': return winter ? Pool.Ice : Pool.Ditch
    case 'pond': return Pool.Ice
  }
}
const around = 44, hoops = [0, .3, .55, .74, .88, 1]

export class HeathWater {
  readonly mesh?: T.Mesh
  /** A lid a metre above every sheet: where it is, no grass grows (stage.ts gives it to the meadow). Never drawn. */
  readonly bare?: T.Mesh
  readonly splash?: FordSplash
  readonly mire?: FordSplash
  private readonly lakes: Lake[] = []
  private readonly ringData = Array.from({ length: rings }, () => new T.Vector4(0, 0, -9, 0))
  private next = 0
  private readonly since = new Float32Array(16)
  private readonly at = new T.Vector3()
  private readonly ahead = new T.Vector3()
  private readonly right = new T.Vector3()

  constructor(track: Track, plan: RoughPlan, light: SkyLight, winter: boolean, readonly clock: { value: number }, ground: (x: number, z: number) => number) {
    const P: number[] = [], pool: number[] = [], own: number[] = [], index: number[] = [], lid: number[] = [], lidIndex: number[] = []
    for (const toy of plan.toys) {
      const kind = lakeOf(toy, winter)
      if (kind === undefined) continue
      const { position: p, forward: f, right: r } = track.at(toy.s), flat = Math.hypot(f.x, f.z), c = Math.cos(toy.yaw), n = Math.sin(toy.yaw)
      const x = p.x + r.x * toy.x, z = p.z + r.z * toy.x, fx = f.x / flat * c + r.x * n, fz = f.z / flat * c + r.z * n, lot = (Math.sin(toy.id * 41.3) * 9137.1 % 1 + 1) % 1
      const ditch = toy.kind === 'ditch', along = ditch ? .95 : toy.length / 2, across = ditch ? toy.width / 2 - 1.5 : toy.width / 2
      this.lakes.push({ kind, x, z, fx, fz, along, across, power: kind === Pool.Mud ? 1.5 : ditch ? 1.4 : 1.15, reach: Math.hypot(along, across) + 2.5 })
      const put = (u: number, v: number, deep: number, h: number) => {
        const X = x + fx * u - fz * v, Z = z + fz * u + fx * v
        // In a ditch the water stands level from side to side.
        const Y = ditch ? ground(x - fz * v, z + fx * v) + .34 : ground(X, Z) + h
        P.push(X, Y, Z); pool.push(deep, kind, lot, across); own.push(v, u)
        return Y
      }
      const first = P.length / 3, over = lid.length / 3
      if (ditch) {
        const rows = Math.ceil(across / .7)
        for (let j = -rows; j <= rows; j++) for (const [i, u] of [-1, -.45, 0, .45, 1].entries()) {
          const v = across * j / rows, end = Math.min(1, (1 - Math.abs(j) / rows) * across / 1.6)
          const Y = put(u * along, v, Math.min(end, (1 - Math.abs(u)) * 1.35), 0)
          lid.push(P[P.length - 3], Y + 1.15, P[P.length - 1])
          if (j > -rows && i) { const b = P.length / 3 - 1, a = b - 5; index.push(a - 1, b - 1, a, a, b - 1, b); lidIndex.push(a - 1 - first + over, b - 1 - first + over, a - first + over, a - first + over, b - 1 - first + over, b - first + over) }
        }
        continue
      }
      for (const [j, k] of hoops.entries()) for (let i = 0; i < around; i++) {
        const a = i / around * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), e = kind === Pool.Mud ? 3 : 2.3
        const q = k * (Math.abs(ca) ** e + Math.abs(sa) ** e) ** (-1 / e) * (1 + .06 * Math.sin(2 * a + lot * 9) + .05 * Math.sin(5 * a + lot * 31) + .03 * Math.sin(9 * a + lot * 57)) * 1.06
        const deep = Math.min(1, (1 - k) * Math.min(along, across) / 1.15)
        // The snow over the rim of a pond has no step: the ice comes up from the ground there.
        const Y = put(ca * q * along, sa * q * across, deep, kind === Pool.Ice ? .055 * deep : .055)
        lid.push(x + (P[P.length - 3] - x) * .93, Y + 1.05, z + (P[P.length - 1] - z) * .93)
        if (j) {
          const b = first + j * around + i, b1 = first + j * around + (i + 1) % around, t = b - around, t1 = b1 - around
          for (const [q0, q1, q2] of [[t, b, t1], [t1, b, b1]]) { index.push(q0, q2, q1); lidIndex.push(q0 - first + over, q2 - first + over, q1 - first + over) }
        }
      }
    }
    if (!this.lakes.length) return
    const g = new T.BufferGeometry(), position = new T.Float32BufferAttribute(P, 3)
    // Whichever way round it was laid, it faces the sky.
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]], ax = P[3 * b] - P[3 * a], az = P[3 * b + 2] - P[3 * a + 2], bx = P[3 * c] - P[3 * a], bz = P[3 * c + 2] - P[3 * a + 2]
      if (az * bx - ax * bz < 0) { index[i + 1] = c; index[i + 2] = b; const t = lidIndex[i + 1]; lidIndex[i + 1] = lidIndex[i + 2]; lidIndex[i + 2] = t }
    }
    g.setAttribute('position', position)
    g.setAttribute('pool', new T.Float32BufferAttribute(pool, 4))
    g.setAttribute('own', new T.Float32BufferAttribute(own, 2))
    g.setIndex(index)
    fastNormals(g)
    const paint = new T.MeshStandardMaterial({ name: 'Heath · water and mud', alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 })
    const uniforms = { toySkins: toySkins.map, poolTime: clock, poolRain: { value: light === 'rain' ? 1 : 0 }, poolNight: { value: light === 'aurora' && winter ? 1 : 0 }, poolRings: { value: this.ringData }, poolSnow: { value: new T.Color(...snowTone(light)) }, ...moonlight() }
    paint.customProgramCacheKey = () => 'heath-water'
    paint.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      const swap = (s: string, anchor: string, text: string) => { const next = s.replace(anchor, () => text); if (next === s) throw Error('Three has moved ' + anchor); return next }
      shader.vertexShader = 'attribute vec4 pool; attribute vec2 own; varying vec4 vPool; varying vec2 vOwn; varying vec3 vSpot;\n'
        + swap(shader.vertexShader, '#include <project_vertex>', '#include <project_vertex>\n  vPool = pool; vOwn = own; vSpot = (modelMatrix * vec4(transformed,1.)).xyz;')
      let s = head + shader.fragmentShader
      s = swap(s, '#include <map_fragment>', body)
      s = swap(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = poolRough;')
      s = swap(s, '#include <aomap_fragment>', `reflectedLight.indirectSpecular *= poolShine;\n${moonlit('poolNight')}`)
      s = swap(s, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal,viewMatrix[1].xyz,poolFlat) - mat3(viewMatrix)*vec3(poolLean.x,0.,poolLean.y));')
      shader.fragmentShader = s
    }
    const mesh = this.mesh = new T.Mesh(g, paint)
    mesh.name = 'Heath · water and mud'
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    const over = new T.BufferGeometry()
    over.setAttribute('position', new T.Float32BufferAttribute(lid, 3))
    over.setIndex(lidIndex)
    const bare = this.bare = new T.Mesh(over, new T.MeshBasicMaterial({ side: T.DoubleSide }))
    bare.name = 'Heath · no grass here'
    bare.visible = false
    if (!winter && activeGraphics().shader === 'high') {
      const shine = light === 'day' ? 1 : light === 'sunset' ? .9 : light === 'rain' ? .6 : .22
      const clear = new T.Color(light === 'day' ? 0xe3f3f4 : light === 'sunset' ? 0xffe5ce : light === 'rain' ? 0xc3dfe8 : 0x93c9ed), brown = new T.Color(.105, .060, .031)
      if (this.lakes.some(l => l.kind !== Pool.Mud)) this.splash = new FordSplash(clock, clear, shine, 'Wave')
      if (this.lakes.some(l => l.kind === Pool.Mud)) {
        const mire = this.mire = new FordSplash(clock, brown, shine, 'Wave')
        ;((mire.root.children[0] as T.Mesh).material as T.ShaderMaterial).uniforms.froth.value.copy(brown).multiplyScalar(1.15)
      }
    }
  }

  addTo(root: T.Object3D) { for (const o of [this.mesh, this.splash?.root, this.mire?.root]) if (o) root.add(o) }

  private deep(l: Lake, x: number, z: number) {
    const dx = x - l.x, dz = z - l.z, u = (dx * l.fx + dz * l.fz) / l.along, v = (dz * l.fx - dx * l.fz) / l.across
    return u * u * u * u + v * v * v * v < 1
  }

  /** Every wheel that is in it throws its own. */
  update(h: HeathToys, dt: number) {
    if (!this.mesh) return
    if (dt > 0) for (let i = 0; i < h.vehicles.length && i < 16; i++) {
      const c = h.cars[i], speed = Math.hypot(c.vx, c.vz)
      this.since[i] += dt
      if (speed < 2) continue
      for (const l of this.lakes) {
        const dx = c.x - l.x, dz = c.z - l.z
        if (dx * dx + dz * dz > l.reach * l.reach) continue
        let wet = 0
        for (let k = 0; k < 4; k++) {
          const side = k % 2 ? 1 : -1, front = k < 2, a = (front ? 1 : -1) * c.long * .62, b = side * c.wide * .88
          const x = c.x + c.fx * a - c.fz * b, z = c.z + c.fz * a + c.fx * b
          if (!this.deep(l, x, z)) { (l.kind === Pool.Mud ? this.mire : this.splash)?.leave(4 * i + k); continue }
          const floor = h.ground(x, z)
          if (c.y - floor > .55) continue
          wet++
          this.at.set(x, floor + .10, z); this.ahead.set(c.fx, 0, c.fz); this.right.set(-c.fz, 0, c.fx)
          ;(l.kind === Pool.Mud ? this.mire : this.splash)?.wheel(4 * i + k, this.at, this.ahead, this.right, side, speed, 0, dt, l.power, front, i < 2 ? 1 : .5)
          this.throw(h, l.kind, x, floor, z, c.vx, c.vz, -c.fz * side, c.fx * side, speed, dt)
        }
        if (wet && l.kind !== Pool.Ice && this.since[i] > .09) {
          this.since[i] = 0
          this.ringData[this.next].set(c.x + c.fx * c.long, c.z + c.fz * c.long, this.clock.value, .22 + Math.min(.4, speed * .012))
          this.next = (this.next + 1) % rings
        }
      }
    }
    this.splash?.flush()
    this.mire?.flush()
  }

  // Clods and drops for every quality, and what hangs in the air.
  private throw(h: HeathToys, kind: Kind, x: number, y: number, z: number, vx: number, vz: number, ox: number, oz: number, speed: number, dt: number) {
    const force = Math.min(1, speed / 38), many = (h.low ? 26 : 62) * dt * force, high = this.splash || this.mire
    for (let n = many + roll(); n >= 1; n--) {
      const out = (1.5 + 6.5 * roll()) * force, up = (1.6 + 6 * roll()) * force, go = .25 + .45 * roll()
      if (kind === Pool.Mud) h.flecks.add(Fleck.Clod, x, y + .1, z, vx * go + ox * out, up, vz * go + oz * out, .02 + .055 * roll() * roll(), 1.6 + 1.4 * roll(), y, .085, .053, .030)
      else if (kind === Pool.Ice) h.flecks.add(Fleck.Snow, x, y + .05, z, vx * go * 1.2 + ox * out * .7, up * .5, vz * go * 1.2 + oz * out * .7, .01 + .02 * roll(), .7 + .6 * roll(), y, .74, .86, .95)
      else h.flecks.add(Fleck.Drop, x, y + .1, z, vx * go + ox * out, up, vz * go + oz * out, .008 + .024 * roll() * roll(), 1.1 + .5 * roll(), y, .52, .58, .58)
    }
    if (high && kind !== Pool.Ice) return
    for (let n = (h.low ? 5 : 11) * dt * force + roll(); n >= 1; n--) {
      const out = (1.5 + 3 * roll()) * force, go = .2 + .3 * roll(), tone = kind === Pool.Mud ? [.13, .085, .05] : kind === Pool.Ice ? [.78, .86, .93] : [.62, .68, .68]
      h.clouds.add(x + spread() * .2, y + .2, z + spread() * .2, vx * go + ox * out, (kind === Pool.Ice ? .8 : 2.4) * force, vz * go + oz * out, .5 + .5 * roll(), kind === Pool.Ice ? .3 : .55, .6 + .5 * roll(), tone[0], tone[1], tone[2])
    }
  }

  reset() {
    for (const r of this.ringData) r.set(0, 0, -9, 0)
    this.next = 0
    this.since.fill(0)
    this.splash?.reset()
    this.mire?.reset()
  }
}
