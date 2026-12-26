import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { clearGround } from '../../meadow-clear'

// The home field: grey and yellow after the winter, and green two seconds after something has come down on it.
// One small map of the field says for every half metre how far its grass has come up. The ground, the blades and
// the flowers all read that one map, so nothing is ever painted twice and nothing fades.

/** The field in metres of the valley. The lens stands north of it (small z), where the sun is. */
export const plot = { x0: 60, x1: 136, z0: 0, z1: 44 } as const
/** Where the lens stands among the flowers at the end. */
export const seen = { x: 78, z: .4 } as const
/** Metres of the same worn ground round it, where the tractor turns. */
export const verge = { x: 7, z: 5 } as const
/** The farm's own cart track cuts the corner towards the house. The field keeps off it: nothing of it where .72 x + .69 z is below off. */
const lane = { x: .72, z: .69, off: 51.2 } as const
const cell = .5
const west = plot.x0 - verge.x - 2, north = plot.z0 - verge.z - 2, nx = (plot.x1 - plot.x0 + 2 * verge.x + 4) / cell, nz = (plot.z1 - plot.z0 + 2 * verge.z + 4) / cell
/** Seconds from the landing until the first blade shows, and until it stands. */
export const wait = 2
const rise = .85
/** The sun stands low in the north here. Straw and grass stand up and catch it; a flat sheet would not, so its light comes from this side. */
const low = { x: -.24, y: .62, z: -.62 } as const
type Ground = (x: number, z: number) => number
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }

const noiseGLSL = /* glsl */`
  float mokaHash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float mokaNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(mokaHash(i),mokaHash(i + vec2(1.,0.)),f.x),mix(mokaHash(i + vec2(0.,1.)),mokaHash(i + 1.),f.x),f.y); }
`
const mapGLSL = /* glsl */`
  uniform sampler2D mokaMap;
  const vec2 mokaFrom = vec2(${west.toFixed(1)},${north.toFixed(1)}), mokaSize = vec2(${(nx * cell).toFixed(1)},${(nz * cell).toFixed(1)});
  // x how far the grass has come up, y how brown, z where the blue key was held, w where a lump of the red one came down.
  vec4 mokaAll(vec2 at) { return textureLod(mokaMap,(at - mokaFrom)/mokaSize,0.); }
  vec2 mokaAt(vec2 at) { return mokaAll(at).xy; }
  // The beds wind and fray, and here and there they are open: a meadow, no flag.
  vec4 mokaStray(vec2 at, vec2 lot) { vec2 off = fract(lot*vec2(17.3,23.9)) - .5; vec4 g = mokaAll(at + off*(3.4 + 4.4*step(.82,fract(lot.x*41.))) + vec2(0.,3.1*sin(at.x*.125 + at.y*.07 + 1.) + 1.2*sin(at.x*.33 - at.y*.11))); g.z *= 1. - smoothstep(.58,.70,mokaNoise(at*vec2(.13,.19) + 5.) + .20*(lot.y - .5)); return g; }
  // Metres from the way the tractor went: along the three lanes and round the two bends.
  float mokaWay(vec2 at) { return at.x < ${(plot.x0 - 1).toFixed(1)} ? abs(distance(at,vec2(${(plot.x0 - 1).toFixed(1)},14.67)) - 7.33) : at.x > ${(plot.x1 + 1).toFixed(1)} ? abs(distance(at,vec2(${(plot.x1 + 1).toFixed(1)},29.33)) - 7.33) : abs(mod(at.y,14.667) - 7.333); }
  // The wave in which all the flowers open: where it began, and how far it has run.
  uniform vec3 mokaBloom;
  float mokaOpen(vec2 at) { return mokaBloom.z - distance(at,mokaBloom.xy); }
  // Metres outside the worn ground, its corners cut round.
  float mokaRim(vec2 at) { float lane = ${lane.off.toFixed(1)} - dot(at,vec2(${lane.x},${lane.z})); vec2 away = abs(at - vec2(${((plot.x0 + plot.x1) / 2).toFixed(1)},${((plot.z0 + plot.z1) / 2).toFixed(1)})) - vec2(${((plot.x1 - plot.x0) / 2 + verge.x - 9).toFixed(1)},${((plot.z1 - plot.z0) / 2 + verge.z - 9).toFixed(1)}); return max(length(max(away,0.)) + min(max(away.x,away.y),0.) - 9.,lane); }
`
/** How tall a blade stands when its grass has come this far (0 to 1): up at once, a little too far, back, still. */
const springGLSL = /* glsl */`
  float mokaUp(float p) { return p < .40 ? 1.18*sin(p/.40*1.5707963) : p < .68 ? mix(1.18,.93,smoothstep(.40,.68,p)) : mix(.93,1.,smoothstep(.68,1.,p)); }
`

export class Growth {
  readonly root = new T.Group()
  /** Seconds this field has lived. */
  now = 0
  private readonly map: T.DataTexture
  private readonly bytes = new Uint8Array(nx * nz * 4)
  /** When the grass of a cell begins to come up. */
  private readonly begins = new Float32Array(nx * nz).fill(Infinity)
  private readonly live: Int32Array
  private lives = 0
  private readonly mine = new Uint8Array(nx * nz)
  /** Cells of the field proper, and how many of them something has come down on. */
  private cells = 0
  private wet = 0
  /** How many cells began to grow since somebody last asked. */
  private fresh = 0
  private readonly wind = new T.Uniform(0)
  private readonly bloom_ = new T.Uniform(new T.Vector3(0, 0, -99))
  private opens = 0
  private readonly chunks: { mesh: T.InstancedMesh, x: number, z: number, all: number }[] = []
  private readonly flowers: T.InstancedMesh
  /** All the flowers. Until they open, one of them is drawn, below the ground. */
  private readonly all: number
  private readonly undo: () => void
  private readonly paints: T.Material[] = []

  constructor(private readonly ground: Ground, rich: 0 | 1 | 2) {
    this.root.name = 'Moka · home field'
    this.live = new Int32Array(nx * nz)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = west + (i + .5) * cell, z = north + (j + .5) * cell
      const own = x > plot.x0 && x < plot.x1 && z > plot.z0 && z < plot.z1 && lane.x * x + lane.z * z > lane.off + 1.5
      this.mine[j * nx + i] = own ? 2 : this.edge(x, z) < 0 ? 1 : 0
      if (own) this.cells++
    }
    this.map = new T.DataTexture(this.bytes, nx, nz, T.RGBAFormat, T.UnsignedByteType)
    this.map.name = 'Moka · what has grown'
    this.map.magFilter = this.map.minFilter = T.LinearFilter
    this.map.needsUpdate = true
    this.sheet()
    this.blades([3.2, 6.5, 11][rich])
    this.flowers = this.buds([2200, 4200, 7200][rich])
    this.all = this.flowers.count
    this.undo = clearGround({ x: (plot.x0 + plot.x1) / 2, z: (plot.z0 + plot.z1) / 2, long: plot.x1 - plot.x0 + 2 * verge.x - 3, wide: plot.z1 - plot.z0 + 2 * verge.z - 3, left: 0, edge: 2.4 })
  }
  /** Metres outside the worn ground (below 0: on it), with its corners cut round and its rim uneven. */
  private edge(x: number, z: number) {
    const dx = Math.abs(x - (plot.x0 + plot.x1) / 2) - (plot.x1 - plot.x0) / 2 - verge.x + 9, dz = Math.abs(z - (plot.z0 + plot.z1) / 2) - (plot.z1 - plot.z0) / 2 - verge.z + 9
    return Math.max(Math.hypot(Math.max(0, dx), Math.max(0, dz)) + Math.min(0, Math.max(dx, dz)) - 9, lane.off - lane.x * x - lane.z * z) + .6 * Math.sin(x * .8 + 2 * Math.sin(z * .5)) + .6 * Math.sin(z * .9 + 1.7 * Math.sin(x * .6))
  }
  private dress<M extends T.Material>(m: M, name: string, vertex: (s: string) => string, fragment?: (s: string) => string) {
    m.name = name
    m.customProgramCacheKey = () => name
    m.onBeforeCompile = s => {
      s.uniforms.mokaMap = { value: this.map }; s.uniforms.mokaWind = this.wind; s.uniforms.mokaBloom = this.bloom_
      s.vertexShader = noiseGLSL + mapGLSL + springGLSL + 'uniform float mokaWind;\n' + vertex(s.vertexShader)
      if (fragment) s.fragmentShader = noiseGLSL + mapGLSL + fragment(s.fragmentShader)
    }
    this.paints.push(m)
    return m
  }
  /** Every blade and petal takes its light from the low sun, however it was turned when it was planted. */
  private sunny(m: T.Material) {
    const before = m.onBeforeCompile
    m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix*(objectNormal*.35 + vec3(' + low.x + ',' + low.y + ',' + low.z + ')));') }
  }
  // ---------- the ground
  private sheet() {
    const w = plot.x1 - plot.x0 + 2 * verge.x, d = plot.z1 - plot.z0 + 2 * verge.z, g = new T.PlaneGeometry(w, d, Math.round(w / 1.25), Math.round(d / 1.25)).rotateX(-Math.PI / 2).translate((plot.x0 + plot.x1) / 2, 0, (plot.z0 + plot.z1) / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, this.ground(p.getX(i), p.getZ(i)) + .07)
    fastNormals(g)
    const paint = this.dress(new T.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'Moka · field',
      s => 'varying vec2 vField;\n' + s.replace('#include <begin_vertex>', '#include <begin_vertex>\nvField = position.xz;'),
      s => 'varying vec2 vField;\n' + s.replace('#include <color_fragment>', /* glsl */`
        {
          vec2 at = vField;
          float big = mokaNoise(at*.23), mid = mokaNoise(at*1.1 + 7.), fine = mokaNoise(at*5.3 + 3.), grit = mokaNoise(at*17.);
          float rim = mokaRim(at) - 1.3 + 4.2*mokaNoise(at*.115 + 9.) + 1.6*mid + 1.7*fine + 1.5*grit;
          // It thins out into the meadow: patch, crumb, nothing.
          if (rim > 0.) discard;
          // What has come up has no steps at its edge.
          vec4 g = mokaAll(at + 1.3*(vec2(mid,mokaNoise(at*1.1 + 41.)) - .5));
          float up = smoothstep(.06,.30,g.r + .16*(fine - .5)*step(.004,g.r)), wet = smoothstep(.30,.62,g.g + .5*(fine - .5)*step(.004,g.g));
          vec3 dead = mix(vec3(.270,.235,.140),vec3(.430,.380,.225),smoothstep(.25,.75,big*.55 + mid*.45));
          dead *= .74 + .30*fine + .24*grit;
          vec3 muck = mix(vec3(.060,.030,.011),vec3(.125,.066,.023),fine*.6 + grit*.4);
          vec3 green = mix(vec3(.066,.142,.024),vec3(.150,.255,.042),smoothstep(.22,.78,big*.5 + mid*.2 + .3*mokaNoise(at*.075 + 3.))) * (.76 + .26*mid + .18*fine);
          // Two dark tracks where the wheels went, and a drier shoulder here and there: from high up one sees that somebody has been here.
          green *= 1. - .36*(1. - smoothstep(.16,.42,abs(mokaWay(at + .5*(mid - .5)) - .82)))*smoothstep(.15,.5,big + .2*fine);
          green = mix(green,vec3(.205,.245,.060)*(.7 + .5*fine),.55*smoothstep(.60,.82,mokaNoise(at*.17 + 23.)*.7 + mid*.3) + .5*smoothstep(-5.,0.,rim));
          // From high up a flower is smaller than a dot of the picture: the ground carries them there.
          vec2 c = at*1.75, cell = floor(c), lot = vec2(mokaHash(cell),mokaHash(cell + 31.7)), off = fract(c) - .5 - (lot - .5)*.42;
          // Each flower asks a place of its own whether it is a drawn one: the edges fray, and single ones stand outside.
          vec4 drawn = mokaStray(at,lot);
          float here = smoothstep(0.,4.,mokaOpen(at))*(1. - smoothstep(.12,.5,g.g)*step(.98,g.r)), red = smoothstep(.35,.6,drawn.w), blue = smoothstep(.35,.6,drawn.z)*(1. - red), much = max(red*.86,blue*.76), petal = 1. - smoothstep(.36 + .26*much,.44 + .26*much,length(off));
          vec3 bloom = mix(lot.y > .5 ? vec3(.95,.86,.70) : vec3(.95,.60,.03),mix(vec3(.170,.120,.880),vec3(.330,.260,.960),lot.y*lot.y),blue); bloom = mix(bloom,mix(vec3(.720,.030,.018),vec3(.960,.150,.060),lot.y*lot.y),red);
          green = mix(green,bloom,here*petal*step(lot.x,max(much,.10))*mix(.04,1.,smoothstep(9.,34.,distance(cameraPosition,vec3(at.x,38.,at.y)))));
          diffuseColor.rgb = mix(mix(dead,muck,wet),green,up);
        }`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        { float a = mokaNoise(vField*3.1), b = mokaNoise(vField*3.1 + 19.); normal = normalize((viewMatrix*vec4(${low.x} + .5*(a - .5),${low.y},${low.z} + .5*(b - .5),0.)).xyz); }`))
    const mesh = new T.Mesh(g, paint)
    mesh.name = 'Moka · field'; mesh.receiveShadow = true; mesh.renderOrder = -1
    this.root.add(mesh)
  }
  // ---------- the blades
  private blades(perMetre: number) {
    const at: number[] = [], index: number[] = [], tone: number[] = [], normal: number[] = [], many = 9
    for (let k = 0; k < many; k++) {
      const a = k * 2.399, r = .05 + .16 * Math.sqrt((k + .5) / many), x = Math.cos(a) * r, z = Math.sin(a) * r, turn = a + 1.2, cx = Math.cos(turn), cz = Math.sin(turn), h = .72 + .34 * hash(k, 3), w = .017 + .008 * hash(k, 5), lean = .12 + .20 * hash(k, 7), n = at.length / 3
      for (const [s, v] of [[-1, 0], [1, 0], [-.82, .5], [.82, .5], [0, 1]] as const) {
        at.push(x + cx * s * w + Math.cos(a) * lean * v * v, h * v, z + cz * s * w + Math.sin(a) * lean * v * v)
        tone.push(v, hash(k, 11), 0); normal.push(Math.cos(a), .4, Math.sin(a))
      }
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); g.setIndex(index)
    const paint = this.dress(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'Moka · blades', s => s.replace('#include <color_vertex>', '').replace('#include <begin_vertex>', /* glsl */`
      vec3 root = instanceMatrix[3].xyz;
      vec4 g = mokaAll(root.xz);
      float lot = mokaHash(root.xz), p = clamp((g.r - .10*lot)/.90,0.,1.), live = smoothstep(.0,.10,p), run = mokaOpen(root.xz), up = mokaUp(p)*(1. + .55*exp(-pow((run - 1.5)/2.6,2.))), v = color.r;
      float tall = mix((.10 + .15*lot*lot)*(1. - .85*g.g),up*(.35 + .14*mokaNoise(root.xz*.7))*(1. - .84*g.g*smoothstep(.92,1.,p)),live);
      vec3 transformed = position;
      transformed.y *= tall;
      transformed.xz *= mix(.95,1.05 + .35*up,live);
      vec2 blow = vec2(sin(mokaWind*1.7 + root.x*.42 + root.z*.23),cos(mokaWind*1.3 + root.x*.19 - root.z*.37));
      transformed.xz += v*v*(blow*.055*live + vec2(.10,.05)*(1. - live));
      vec3 dry = mix(vec3(.300,.255,.140),vec3(.640,.560,.340),v)*(.72 + .5*color.g);
      dry = mix(dry,vec3(.085,.044,.016),smoothstep(.25,.6,g.g));
      vec3 lush = mix(mix(vec3(.040,.112,.014),vec3(.064,.155,.020),mokaNoise(root.xz*.23)),mix(vec3(.180,.345,.050),vec3(.295,.450,.080),color.g),v*v*.55 + v*.45);
      vec4 drawn = mokaStray(root.xz,vec2(lot,mokaHash(root.zx)));
      float red = smoothstep(.4,.6,drawn.w), blue = smoothstep(.4,.6,drawn.z)*(1. - red), here = smoothstep(0.,3.,run)*(1. - smoothstep(.12,.4,g.g))*smoothstep(.45,.8,v)*step(mokaHash(root.zx + color.g),max(red*.9,blue*.78)*smoothstep(9.,30.,distance(cameraPosition,root)));
      lush = mix(lush,mix(vec3(.200,.150,.920),vec3(.880,.060,.030),red),here);
      // At the rim last year's grass still stands, and hides where one ground becomes the other.
      float rim = smoothstep(-2.6,-.4,mokaRim(root.xz));
      transformed.y *= mix(1.,.24/max(.05,tall)*(1. + .6*lot),rim*(1. - live));
      dry = mix(dry,mix(vec3(.120,.130,.030),vec3(.420,.400,.120),v),rim*.8);
      vColor = vec3(mix(dry,lush,live));`), s => s.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;'))
    this.sunny(paint)
    paint.vertexColors = true
    const w = plot.x1 - plot.x0 + 2 * verge.x, d = plot.z1 - plot.z0 + 2 * verge.z, ax = 10, az = 6, sx = w / ax, sz = d / az, m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), s = new T.Vector3(), v = new T.Vector3(), each = Math.round(sx * sz * perMetre)
    for (let i = 0; i < ax; i++) for (let j = 0; j < az; j++) {
      const x0 = plot.x0 - verge.x + i * sx, z0 = plot.z0 - verge.z + j * sz, mesh = new T.InstancedMesh(g, paint, each)
      let n = 0
      for (let k = 0; k < each; k++) {
        const x = x0 + sx * hash(k + .5, i * 17 + j * 5.3), z = z0 + sz * hash(k * 1.7 + 3.1, j * 13 + i * 7.7)
        if (this.edge(x, z) > -.3) continue
        const size = .86 + .4 * hash(x, z)
        mesh.setMatrixAt(n++, m.compose(v.set(x, this.ground(x, z) + .05, z), q.setFromAxisAngle(up, 6.283 * hash(z, x)), s.set(size, size, size)))
      }
      mesh.count = n
      mesh.name = 'Moka · blades'
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      mesh.boundingSphere!.radius += .8
      this.chunks.push({ mesh, x: x0 + sx / 2, z: z0 + sz / 2, all: n })
      this.root.add(mesh)
    }
  }
  // ---------- buttercups, mayweed, cranesbill
  private buds(many: number) {
    const at: number[] = [], tone: number[] = [], normal: number[] = [], index: number[] = [], petals = 6
    // A stem, and a dished head of six round petals about a dark or golden middle.
    const push = (x: number, y: number, z: number, t: number, ny = 1) => { at.push(x, y, z); tone.push(t, y > .5 ? 1 : 0, 0); normal.push(x * 2, ny, z * 2); return at.length / 3 - 1 }
    const a = push(-.012, 0, 0, 0), b = push(.012, 0, 0, 0), c = push(0, 1, 0, 0)
    index.push(a, b, c)
    const mid = push(0, 1.012, 0, 1)
    for (let k = 0; k < petals; k++) {
      const u = k / petals * 6.2832, d = Math.PI / petals, r = .092, y = 1.035
      const l = push(Math.cos(u - d) * r * .62, 1.01, Math.sin(u - d) * r * .62, 1), l2 = push(Math.cos(u - d * .55) * r, y, Math.sin(u - d * .55) * r, 1), r2 = push(Math.cos(u + d * .55) * r, y, Math.sin(u + d * .55) * r, 1), e = push(Math.cos(u + d) * r * .62, 1.01, Math.sin(u + d) * r * .62, 1)
      index.push(mid, l2, l, mid, r2, l2, mid, e, r2)
      const h = .040, i1 = push(Math.cos(u - d) * h, 1.05, Math.sin(u - d) * h, .5), i2 = push(Math.cos(u + d) * h, 1.05, Math.sin(u + d) * h, .5), top = push(0, 1.065, 0, .5)
      index.push(top, i2, i1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); g.setIndex(index)
    const paint = this.dress(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'Moka · flowers', s => s.replace('#include <color_vertex>', '').replace('#include <begin_vertex>', /* glsl */`
      vec3 root = instanceMatrix[3].xyz;
      vec4 g = mokaAll(root.xz);
      float lot = mokaHash(root.zx), red, blue; { vec4 drawn = mokaStray(root.xz,vec2(lot,mokaHash(root.xz*1.3))); red = step(.5,drawn.w); blue = step(.5,drawn.z)*(1. - red); } float shown = max(max(red,blue),step(lot,mix(.36,.17,smoothstep(7.,15.,distance(root.xz,vec2(${seen.x.toFixed(1)},${seen.z.toFixed(1)}))))))*(1. - step(.35,g.g)*step(.99,g.r));
      float p = clamp((mokaOpen(root.xz) - 3.*mokaHash(root.xz*1.7))/6.,0.,1.)*shown, pop = p < .6 ? 1.28*sin(p/.6*1.5707963) : mix(1.28,1.,smoothstep(.6,1.,p));
      vec3 transformed = position;
      transformed.xz *= pop; transformed.y *= smoothstep(0.,.25,p)*(.40 + .16*lot);
      if (p <= 0.) transformed = vec3(0.,-.4,0.);
      vec2 blow = vec2(sin(mokaWind*1.7 + root.x*.42 + root.z*.23),cos(mokaWind*1.3 + root.x*.19 - root.z*.37));
      transformed.xz += color.g*blow*.05;
      vec3 own = mix(mix(instanceColor,mix(vec3(.200,.150,.980),vec3(.420,.340,1.080),lot),blue),mix(vec3(.780,.035,.018),vec3(1.000,.190,.070),lot),red);
      vec3 head = color.r > .8 ? own : mix(mix(vec3(1.,.62,.02),vec3(.95,.85,.55),blue),vec3(.05,.02,.02),red);
      vColor = mix(mix(vec3(.10,.27,.03),vec3(.20,.42,.07),color.g),head,step(.3,color.r));`), s => s.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;'))
    this.sunny(paint)
    const mesh = new T.InstancedMesh(g, paint, many), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), v = new T.Vector3()
    const colours = ['#ffd21f', '#fff8ec'].map(c => new T.Color(c))
    let n = 0
    for (let k = 0; n < many && k < many * 6; k++) {
      // Four in ten stand where the lens comes down among them at the end.
      const near = k % 5 < 2, r = 3 + 17 * hash(k, 1.3), a = .35 + 2.45 * hash(k, 9.1), x = near ? seen.x + Math.cos(a) * r : plot.x0 - 6 + (plot.x1 - plot.x0 + 12) * hash(k, 1.3), z = near ? seen.z + Math.sin(a) * r : plot.z0 - 3 + (plot.z1 - plot.z0 + 6) * hash(k, 9.1)
      if (this.edge(x, z) > -1.5) continue
      const size = .85 + .6 * hash(k, 2.2)
      mesh.setMatrixAt(n, m.compose(v.set(x, this.ground(x, z) + .05, z), q.setFromEuler(e.set(-.16 + .3 * (hash(k, 7.7) - .5), 6.28 * hash(k, 8.8), .3 * (hash(k, 5.5) - .5))), s.set(size, size, size)))
      mesh.setColorAt(n++, colours[+(hash(k, 4.4) > .5)])
    }
    mesh.count = n
    mesh.name = 'Moka · flowers'
    mesh.frustumCulled = false
    this.root.add(mesh)
    return mesh
  }

  // ---------- what comes down on it
  /** Somebody has drawn something in this field that will bloom. */
  marked = false
  /** Something round has come down here: brown at once, green after two seconds, from its middle outwards. mark: 1 the blue key was held, 2 it is a lump of the red one; both are only seen when the flowers open. */
  splash(x: number, z: number, radius: number, after = wait, mark: 0 | 1 | 2 = 0) {
    const i0 = Math.max(0, Math.floor((x - radius - west) / cell)), i1 = Math.min(nx - 1, Math.floor((x + radius - west) / cell)), j0 = Math.max(0, Math.floor((z - radius - north) / cell)), j1 = Math.min(nz - 1, Math.floor((z + radius - north) / cell))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = j * nx + i, far = Math.hypot(west + (i + .5) * cell - x, north + (j + .5) * cell - z)
      if (far > radius || !this.mine[at]) continue
      if (mark) { this.bytes[at * 4 + 1 + mark] = 255; this.marked = true }
      if (this.begins[at] < Infinity) continue
      this.sow(at, this.now + after + .34 * far)
      this.bytes[at * 4 + 1] = 255
    }
    this.map.needsUpdate = true
  }
  private sow(at: number, when: number) {
    this.begins[at] = when
    this.live[this.lives++] = at
    if (this.mine[at] === 2) this.wet++
  }
  private readonly taken = new Uint8Array(nx * nz)
  /** Something is on its way to here: nobody else need aim at it. */
  claim(x: number, z: number, radius: number) {
    for (let j = Math.max(0, Math.floor((z - radius - north) / cell)); j <= Math.min(nz - 1, Math.floor((z + radius - north) / cell)); j++) for (let i = Math.max(0, Math.floor((x - radius - west) / cell)); i <= Math.min(nx - 1, Math.floor((x + radius - west) / cell)); i++) if (Math.hypot(west + (i + .5) * cell - x, north + (j + .5) * cell - z) <= radius) this.taken[j * nx + i] = 1
  }
  /** A bare place near this one that nothing is flying to, or this one itself. */
  bare(x: number, z: number, reach: number, out: { x: number, z: number }) {
    const ci = Math.floor((x - west) / cell), cj = Math.floor((z - north) / cell), n = Math.ceil(reach / cell)
    let best = Infinity
    out.x = x; out.z = z
    for (let j = Math.max(0, cj - n); j <= Math.min(nz - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(nx - 1, ci + n); i++) {
      const at = j * nx + i
      if (this.mine[at] !== 2 || this.taken[at] || this.begins[at] < Infinity) continue
      const d = (i - ci) ** 2 + (j - cj) ** 2
      if (d < best && d <= n * n) { best = d; out.x = west + (i + .5) * cell; out.z = north + (j + .5) * cell }
    }
    return best < Infinity
  }
  /** Whether this is on the field at all, its worn rim and all. */
  on(x: number, z: number) { const i = Math.floor((x - west) / cell), j = Math.floor((z - north) / cell); return i >= 0 && j >= 0 && i < nx && j < nz && this.mine[j * nx + i] > 0 }
  /** Whatever is still bare comes up in one wave from here, so many metres a second as far as one can watch it, and quickly beyond that. */
  wave(x: number, z: number, speed: number, watched = Infinity) {
    for (let at = 0; at < this.begins.length; at++) if (this.mine[at] && this.begins[at] === Infinity) { const far = Math.hypot(west + (at % nx + .5) * cell - x, north + (Math.floor(at / nx) + .5) * cell - z); this.sow(at, this.now + Math.min(far, watched) / speed + Math.max(0, far - watched) / 26) }
  }
  /** A sheep has been at the grass here: short, in a round place about this one. amount 0 to 1. */
  graze(x: number, z: number, radius: number, amount: number) {
    for (let j = Math.max(0, Math.floor((z - radius - north) / cell)); j <= Math.min(nz - 1, Math.floor((z + radius - north) / cell)); j++) for (let i = Math.max(0, Math.floor((x - radius - west) / cell)); i <= Math.min(nx - 1, Math.floor((x + radius - west) / cell)); i++) {
      const at = (j * nx + i) * 4, far = Math.hypot(west + (i + .5) * cell - x, north + (j + .5) * cell - z)
      if (this.bytes[at] === 255 && far < radius) this.bytes[at + 1] = Math.max(this.bytes[at + 1], Math.round(255 * clamp(amount) * clamp((radius - far) / .8)))
    }
    this.map.needsUpdate = true
  }
  /** All the flowers open, in one wave from here, so many metres a second. */
  bloom(x: number, z: number, speed: number) { this.bloom_.value.set(x, z, 0); this.opens = speed }
  /** What the two have drawn stands there already. */
  bloomed() { this.bloom_.value.set(plot.x0, plot.z0, 999); this.opens = 0 }
  /** How many cells have the mark of the blue key, and of the red one. */
  get drawn() { let blue = 0, red = 0; for (let at = 0; at < this.begins.length; at++) { if (this.bytes[at * 4 + 2]) blue++; if (this.bytes[at * 4 + 3]) red++ } return { blue, red } }
  /** How much of the field something has come down on, 0 to 1. */
  get share() { return this.wet / this.cells }
  /** All that was sown stands. */
  get still() { return !this.lives }
  /** How much came up since the last time somebody asked: 1 is about one throw. */
  heard() { const n = this.fresh / 40; this.fresh = 0; return n }
  /** How far the grass is at a place, 0 to 1. */
  at(x: number, z: number) { const i = Math.floor((x - west) / cell), j = Math.floor((z - north) / cell); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : this.bytes[(j * nx + i) * 4] / 255 }
  set(all: boolean) {
    this.lives = 0; this.fresh = 0; this.taken.fill(0); this.bytes.fill(0); this.marked = false; this.opens = 0; this.bloom_.value.set(0, 0, -99); this.wet = all ? this.cells : 0
    for (let at = 0; at < this.begins.length; at++) { const on = all && this.mine[at] > 0; this.begins[at] = on ? -1 : Infinity; this.bytes[at * 4] = on ? 255 : 0; this.bytes[at * 4 + 1] = 0 }
    this.map.needsUpdate = true
  }
  update(dt: number, eye?: T.Vector3) {
    this.now += dt
    this.wind.value = this.now % 628.3185
    this.flowers.count = this.bloom_.value.z > -50 ? this.all : 1
    if (this.opens) { this.bloom_.value.z += this.opens * dt; if (this.bloom_.value.z > 260) { this.bloom_.value.z = 999; this.opens = 0 } }
    if (this.lives && dt > 0) {
      let n = 0
      for (let k = 0; k < this.lives; k++) {
        const at = this.live[k], p = (this.now - this.begins[at]) / rise
        if (p > 0) {
          if (!this.bytes[at * 4]) this.fresh++
          this.bytes[at * 4] = Math.max(1, Math.round(255 * clamp(p)))
          this.bytes[at * 4 + 1] = Math.min(this.bytes[at * 4 + 1], Math.round(255 * clamp(1 - p * 3)))
        }
        if (p < 1) this.live[n++] = at
      }
      this.lives = n
      this.map.needsUpdate = true
    }
    // Far away the ground is green by itself, and a third of the blades is enough.
    if (eye) for (const c of this.chunks) { const far = Math.hypot(eye.x - c.x, (eye.y - 39) * 1.3, eye.z - c.z); c.mesh.count = Math.max(1, Math.round(c.all * clamp(1.24 - far / 52, far > 95 ? .10 : .26, 1))) }
  }
  dispose() {
    this.undo()
    this.root.removeFromParent()
    this.root.traverse(o => { const m = o as T.InstancedMesh; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose() })
    for (const p of this.paints) p.dispose()
    this.map.dispose()
  }
}
