import * as T from 'three'
import { AtlasCell, atlasSize, bakeItemAtlas, bakeRamp, itemAtlasSteps, fireCells, rampRows, rampWidth, smokeCells, unit } from './item-atlas'
import { heatColors, ItemPalette, worldWords } from './item-core'
import { blastBudget, type BlastBudget } from './particle-detail'
import { tr } from './i18n'
import { advance, drain, type Steps } from './steps'
import { prizeFragments } from './prize-fragments'

// The items effects kit (decision §2.7, §5.4). World coordinates in, so a
// circuit and the arena call the same thing. Fixed pools, nothing created
// after construction and nothing allocated per frame: every particle is a
// pure function of its blast's seed and age, so pause freezes the kit and
// a rewound clock clears it. No lights: brightness comes from additive
// sprites and the High glow pass.

export type BlastSize = 'S' | 'M' | 'L'
export type BlastPalette = 'circuit' | 'arena'
// The ground the blast throws up round its ring.
export const enum BlastSurface { Dust, Spray, Snow }

// Layer timings in seconds (§2.7).
export const blastTime = {
  flash:.05, flashFade:.03, fire:.7, smokeStart:.15, smoke:2.2, surface:.5, sparks:.5, stars:1.2,
  ring:.35, light:.25, debris:2, scorch:8, scorchFade:2, word:.6, smashLight:.2,
} as const
// Fill-rate guards (§2.7).
export const blastGuard = {nearFade:[1.2, 6.5], tallFade:[.35, .55], flashArea:.12, wordHeight:.09, groundLight:8,
  flashesPerSecond:3, wordReach:60, wordsOnScreen:2, rewind:.25} as const
export const blastCap = {slots:32, domes:8, words:6, scorches:16, rings:8} as const
const lScale = 1.5
// A launch's word holds a little longer than a blast's: it moves with the car.
const shoutTime = .62
// One bake per seed for the process: a retry or a second mode reuses it.
const gameSeed = 624
const bakes = new Map<number, Uint8Array>()
let baking:Steps<Uint8Array>|undefined
const baked = (seed:number) => {
  let data = bakes.get(seed)
  if(!data) {
    data = seed===gameSeed && baking ? drain(baking) : bakeItemAtlas(seed)
    bakes.set(seed, data)
  }
  return data
}
/** Bake ahead in idle time, a few rows at a time. True once the atlas waits. */
export function prepareItemAtlas(budgetMs:number) {
  if(bakes.has(gameSeed)) return true
  const step = advance(baking ??= itemAtlasSteps(gameSeed), budgetMs)
  if(!step.done) return false
  bakes.set(gameSeed, step.value)
  baking = undefined
  return true
}
// An S pop is six sprites and no debris.
export const popSprites = 6

// What one blast draws, from the tier's M-boom counts.
export interface BlastLayers {
  flash:number; fire:number; smoke:number; surface:number; sparks:number; stars:number; confetti:number
  dome:number; debris:number; ring:number; light:number; scorch:number; word:number
}
export function blastLayers(size:BlastSize|'smash', quiet:boolean, budget:BlastBudget, water = false):BlastLayers {
  const none:BlastLayers = {flash:0, fire:0, smoke:0, surface:0, sparks:0, stars:0, confetti:0, dome:0, debris:0,
    ring:0, light:0, scorch:0, word:0}
  if(size==='smash') {
    // A cog shatters into brass teeth and confetti chips (debris) with a
    // short ground light (§2.4).
    const share = budget.debris / 24
    return {...none, debris:Math.round(42 * share), stars:Math.round(6 * share), light:1}
  }
  if(size==='S') return {...none, stars:popSprites - 2, smoke:quiet ? 0 : 1, confetti:quiet ? 1 : 0, light:1, flash:0, ring:0,
    sparks:1}
  const m = size==='L' ? lScale : 1
  const n = (v:number) => Math.round(v * m)
  // Near people or animals: a star and confetti burst, no fire, soot,
  // debris or scorch (§2.6).
  if(quiet) return {...none, stars:n(budget.stars), confetti:n(budget.sparks), ring:1, light:1, word:1}
  return {flash:1, fire:n(budget.fire), smoke:n(budget.smoke), surface:n(budget.surface), sparks:n(budget.sparks),
    stars:n(budget.stars), confetti:0, dome:budget.dome, debris:n(budget.debris), ring:1, light:1, scorch:water ? 0 : 1,
    word:1}
}

interface Blast {
  id:number; size:BlastSize|'smash'; kind:string; x:number; y:number; z:number; radius:number; palette:0|1
  quiet:boolean; age0:number; start:number; flash:boolean; surface:BlastSurface; water:boolean; color:number
  nx:number; ny:number; nz:number
  // One bit per seat whose own car the blast is on: no word in that view.
  mute:number; seed:number; live:boolean; layers:BlastLayers
  // The flames of the shot behind it, and a word of its own (see shout).
  heat:number; word:number
}
const blank = ():Blast => ({id:-1, size:'M', kind:'', x:0, y:0, z:0, radius:4, palette:0, quiet:false, age0:0, start:0,
  flash:false, surface:BlastSurface.Dust, water:false, color:0, nx:0, ny:1, nz:0, mute:0, seed:0, live:false,
  layers:blastLayers('S', false, blastBudget('low')), heat:0, word:-1})
const wordOnly:BlastLayers = {flash:0, fire:0, smoke:0, surface:0, sparks:0, stars:0, confetti:0, dome:0, debris:0,
  ring:0, light:0, scorch:0, word:1}

const enum Mode { Puff, Glow, Streak, Flash, Word, Flat }
const ease = (u:number) => u <= 0 ? 0 : u >= 1 ? 1 : 1 - (1 - u) * (1 - u)
const smooth = (a:number, b:number, v:number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const hex = (value:string) => parseInt(value.slice(1), 16)
// sRGB hex to the linear values the shader outputs before its colour-space step.
const linear = (v:number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
const rgb = (h:number, out:Float32Array, at:number, scale = 1) => {
  out[at] = linear((h >> 16 & 255) / 255) * scale
  out[at + 1] = linear((h >> 8 & 255) / 255) * scale
  out[at + 2] = linear((h & 255) / 255) * scale
}
const ink = 0x14101a
const smokeTint = [0xb2a99f, 0x9d958e] as const
const surfaceTint = [0xb8a383, 0xdbeeff, 0xf6f8ff] as const
const debrisTint:Record<string, readonly number[]> = {
  bale:[0xe8c766, 0xc9a040, 0x8a8278], straw:[0xe8c766, 0xc9a040, 0x8a8278],
  tyre:[0x2b2a2e, 0x8a8278, 0xa69a86], parcel:[0xf3e9d2, 0xff4c25, 0x5de8ee], gravel:[0x8a8278, 0xa69a86, 0x6f6a63],
}
const brass = 0xd9a441

// Comic words, drawn once at load in the profile language: four to a row of
// the sheet. The words of a launch follow the blasts', in their flame's colour.
export const blastWords = () => [worldWords.boom(), worldWords.kaboom(), worldWords.pop(), tr('YIPPEE!', 'JIBBÍ!'),
  worldWords.slide(), tr('GOLD!','GULL!'), tr('SUPER!','OFUR!'), tr('AIR!','FLUG!')]
const firstLaunchWord = 4
const wordColor = (i:number) => i===firstLaunchWord+3 ? '#ffffff' : i>=firstLaunchWord ? '#'+heatColors[i-firstLaunchWord+1].toString(16).padStart(6, '0') :
  i===3 ? '#5DE8EE' : '#FFD84A'
const wordFor = (b:Blast) => b.word>=0 ? b.word : b.quiet ? 3 : b.size==='L' ? 1 : b.size==='S' ? 2 : 0
// The sheet's rows run down the canvas and up the texture.
const wordCell = (word:number) => 12 - 4 * Math.floor(word / 4) + word % 4

function wordAtlas() {
  if(typeof document==='undefined') {
    const t = new T.DataTexture(new Uint8Array(4), 1, 1)
    t.needsUpdate = true
    return t
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const g = canvas.getContext('2d')
  if(g) {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    blastWords().forEach((word, i) => {
      const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 64 + 33
      let size = 46
      g.font = `italic 900 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`
      const width = g.measureText(word).width
      if(width > 236) size = Math.floor(size * 236 / width)
      g.font = `italic 900 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`
      g.lineWidth = 9
      g.strokeStyle = '#14101a'
      g.strokeText(word, x, y)
      g.fillStyle = wordColor(i)
      g.fillText(word, x, y)
    })
  }
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  return t
}

// A ground layer's corner: the quad's (x, y) map to axes a and n × a of
// the surface, so a × (n × a) = n and its front face looks along the normal.
export const flatQuad = `vec3 n=length(shape.yzw)>1e-4?normalize(shape.yzw):vec3(0.,1.,0.);
      vec3 a=normalize(abs(n.z)<.9?cross(n,vec3(0.,0.,1.)):cross(n,vec3(1.,0.,0.)));
      view=modelViewMatrix*vec4(spot.xyz+(a*r.x+cross(n,a)*r.y)*size,1.);`
/** The same corner on the CPU, for the tests. */
export function flatCorner(spot:T.Vector3, normal:T.Vector3, size:number, x:number, y:number) {
  const n = normal.lengthSq() > 1e-8 ? normal.clone().normalize() : new T.Vector3(0, 1, 0)
  const a = new T.Vector3().crossVectors(n, Math.abs(n.z) < .9 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0)).normalize()
  const b = new T.Vector3().crossVectors(n, a)
  return spot.clone().addScaledVector(a, x * size).addScaledVector(b, y * size)
}

const vertexShader = /* glsl */`
  attribute vec4 spot, look, tone, shape;
  varying vec2 vUv;
  varying vec4 vLook, vTone;
  varying float vMode, vFade;
  void main(){
    vec4 view=modelViewMatrix*vec4(spot.xyz,1.);
    float size=spot.w, depth=max(-view.z,.01), mode=shape.x;
    float px=projectionMatrix[0][0], py=projectionMatrix[1][1];
    vec2 q=position.xy;
    // Fill-rate guards (§2.7): fade near the lens and when tall on screen.
    float fade=smoothstep(${blastGuard.nearFade[0].toFixed(2)},${blastGuard.nearFade[1].toFixed(2)},depth);
    if(mode>2.5 && mode<3.5){
      size=min(size,2.*depth*sqrt(${blastGuard.flashArea.toFixed(2)}/(px*py)));
      fade=1.;
    }else if(mode>3.5 && mode<4.5){
      size=min(size,${blastGuard.wordHeight.toFixed(2)}*2.*depth/py);
    }else if(mode<4.5){
      fade*=1.-smoothstep(${blastGuard.tallFade[0].toFixed(2)},${blastGuard.tallFade[1].toFixed(2)},size*py/(2.*depth));
    }
    float c=cos(look.w),s=sin(look.w);
    vec2 r=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
    if(mode>1.5 && mode<2.5){
      // A streak's long axis follows its flight on screen.
      vec3 d=mat3(modelViewMatrix)*shape.yzw;
      vec2 a=length(d.xy)>1e-4?normalize(d.xy):vec2(0.,1.);
      view.xy+=vec2(-a.y,a.x)*q.x*size+a*q.y*length(shape.yzw);
      r=q;
    }else if(mode>4.5){
      // Ground layers lie in the road surface (normal in shape.yzw) and
      // face up it: the quad's +z side maps to the normal, so it is a front face.
      ${flatQuad}
    }else if(mode>3.5){
      view.xy+=vec2(q.x*4.,q.y)*size;
      r=q;
    }else view.xy+=r*size;
    gl_Position=projectionMatrix*view;
    float cell=look.x;
    vUv=(vec2(mod(cell,4.),floor(cell/4.))+q*.98+.5)/4.;
    vLook=look;
    vTone=tone;
    vMode=mode;
    vFade=fade;
  }`

const fragmentShader = /* glsl */`
  uniform sampler2D atlas, ramp;
  uniform float inkRim;
  varying vec2 vUv;
  varying vec4 vLook, vTone;
  varying float vMode, vFade;
  void main(){
    vec4 t=texture2D(atlas,vUv);
    float cut=vLook.y, opacity=vLook.z*vFade;
    if(vMode>3.5 && vMode<4.5){
      gl_FragColor=vec4(t.rgb,t.a*opacity);
      #include <colorspace_fragment>
      return;
    }
    float aa=fwidth(t.r)*.75+.008;
    // A zero cut draws the soft field as it is: glows, rings, the ground light.
    float cover=cut>0.?smoothstep(cut-aa,cut+aa,t.r):t.r;
    vec3 c=vTone.rgb;
    if(vMode<.5){
      if(vTone.w>=0.){
        // Fire in hard bands, white at the core to char at the rim.
        float row=step(1.5,vTone.w);
        float heat=clamp(t.b*(vTone.w-2.*row),0.,.999);
        // Char only at the very rim of a dying puff.
        float band=min(4.,floor((1.-heat)*4.4));
        c=texture2D(ramp,vec2((band+.5)/${rampWidth.toFixed(1)},(row+.5)/${rampRows.length.toFixed(1)})).rgb;
      }else{
        // Two-tone smoke with an ink line at the dissolving outline.
        c*=mix(.7,1.,step(.52,t.g));
        c=mix(c,vec3(${[ink >> 16 & 255, ink >> 8 & 255, ink & 255].map(v => (v / 255).toFixed(3)).join(',')}),
          inkRim*step(-1.5,vTone.w)*(1.-smoothstep(cut+.035,cut+.09,t.r)));
      }
    }else if(vMode>2.5 && vMode<3.5){
      cover=sqrt(t.r);
    }
    gl_FragColor=vec4(c,cover*opacity);
    #include <colorspace_fragment>
  }`

function spriteMaterial(atlas:T.Texture, ramp:T.Texture, additive:boolean, ink:boolean) {
  return new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas}, ramp:{value:ramp}, inkRim:{value:ink ? 1 : 0}},
    vertexShader, fragmentShader, transparent:true, depthWrite:false, toneMapped:false,
    blending:additive ? T.AdditiveBlending : T.NormalBlending,
  })
}

function domeMaterial() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending, side:T.FrontSide,
    vertexShader:/* glsl */`
      varying vec3 n, eye, tint;
      void main(){
        tint=instanceColor;
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);
        eye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 n, eye, tint;
      void main(){
        float rim=pow(1.-clamp(dot(normalize(n),normalize(eye)),0.,1.),2.4);
        gl_FragColor=vec4(tint*rim,rim);
        #include <colorspace_fragment>
      }`,
  })
}

// One pool of camera-facing quads. Attributes are written from slot zero
// each frame; the instance count hides the rest.
class SpritePool {
  readonly geometry = new T.InstancedBufferGeometry()
  readonly mesh:T.Mesh
  readonly spot:Float32Array
  readonly look:Float32Array
  readonly tone:Float32Array
  readonly shape:Float32Array
  // Staging for the depth sort.
  private readonly stage:Float32Array
  private readonly keys:Float64Array
  private readonly attributes:T.InstancedBufferAttribute[] = []
  count = 0
  constructor(name:string, readonly capacity:number, material:T.Material, private readonly sorted:boolean) {
    const quad = new T.PlaneGeometry(1, 1)
    this.geometry.index = quad.index
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    this.geometry.setAttribute('uv', quad.getAttribute('uv'))
    const make = (key:string) => {
      const array = new Float32Array(capacity * 4)
      const attribute = new T.InstancedBufferAttribute(array, 4).setUsage(T.DynamicDrawUsage)
      this.geometry.setAttribute(key, attribute)
      this.attributes.push(attribute)
      return array
    }
    this.spot = make('spot')
    this.look = make('look')
    this.tone = make('tone')
    this.shape = make('shape')
    this.stage = new Float32Array(capacity * 16)
    this.keys = new Float64Array(capacity)
    this.geometry.instanceCount = 0
    this.mesh = new T.Mesh(this.geometry, material)
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  get full() { return this.count >= this.capacity }
  add(x:number, y:number, z:number, size:number, cell:number, cut:number, opacity:number, spin:number,
    color:number, heat:number, mode:Mode, dx = 0, dy = 0, dz = 0, brightness = 1) {
    if(this.count >= this.capacity || !(opacity > .002) || !(size > 0)) return false
    const s = this.stage, o = this.count * 16
    s[o] = x; s[o + 1] = y; s[o + 2] = z; s[o + 3] = size
    s[o + 4] = cell; s[o + 5] = cut; s[o + 6] = opacity; s[o + 7] = spin
    rgb(color, s, o + 8, brightness); s[o + 11] = heat
    s[o + 12] = mode; s[o + 13] = dx; s[o + 14] = dy; s[o + 15] = dz
    this.count++
    return true
  }
  // Back to front from the lens position of the last draw.
  flush(eye:T.Vector3|undefined) {
    const n = this.count, s = this.stage, keys = this.keys
    for(let i = 0; i < n; i++) {
      const o = i * 16
      const d = eye ? (s[o] - eye.x) ** 2 + (s[o + 1] - eye.y) ** 2 + (s[o + 2] - eye.z) ** 2 : 0
      // Farthest first; the index breaks ties and carries the slot.
      keys[i] = this.sorted ? -Math.min(1e6, Math.floor(d * 8)) * 1024 + i : i
    }
    if(this.sorted) shellSort(keys, n)
    for(let k = 0; k < n; k++) {
      const i = this.sorted ? ((keys[k] % 1024) + 1024) % 1024 : k
      const o = i * 16, p = k * 4
      for(let j = 0; j < 4; j++) {
        this.spot[p + j] = s[o + j]
        this.look[p + j] = s[o + 4 + j]
        this.tone[p + j] = s[o + 8 + j]
        this.shape[p + j] = s[o + 12 + j]
      }
    }
    this.geometry.instanceCount = n
    this.mesh.visible = n > 0
    if(n) for(const a of this.attributes) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n * 4)
      a.needsUpdate = true
    }
  }
  // Read back an instance for the cover counter and the tests.
  at(i:number) {
    const p = i * 4
    return {x:this.spot[p], y:this.spot[p + 1], z:this.spot[p + 2], size:this.spot[p + 3], cell:this.look[p],
      opacity:this.look[p + 2], mode:this.shape[p] as Mode, length:Math.hypot(this.shape[p + 1], this.shape[p + 2], this.shape[p + 3]),
      heat:this.tone[p + 3]}
  }
  prime() {
    this.spot.fill(0, 0, 4)
    this.spot[1] = -9999
    this.geometry.instanceCount = 1
    this.mesh.visible = true
  }
}

function shellSort(a:Float64Array, n:number) {
  for(let gap = n >> 1; gap > 0; gap >>= 1) {
    for(let i = gap; i < n; i++) {
      const v = a[i]
      let j = i
      for(; j >= gap && a[j - gap] > v; j -= gap) a[j] = a[j - gap]
      a[j] = v
    }
  }
}

export class ItemBlasts {
  readonly root = new T.Group()
  readonly alpha:SpritePool
  readonly additive:SpritePool
  readonly words:SpritePool
  readonly debris:T.InstancedMesh
  readonly domes:T.InstancedMesh
  private readonly slots:Blast[] = Array.from({length:blastCap.slots}, blank)
  private readonly flashes = new Float64Array(8).fill(-Infinity)
  private flashCursor = 0
  private clock = 0
  private eye?:T.Vector3
  // The lens each seat's view was last drawn with, for its sort, cull and word reach.
  private readonly lenses = [new T.Vector3(), new T.Vector3()]
  private readonly seen = [false, false]
  private seat = 0
  private readonly matrix = new T.Matrix4()
  private readonly position = new T.Vector3()
  private readonly scale = new T.Vector3()
  private readonly turn = new T.Quaternion()
  private readonly euler = new T.Euler()
  private readonly bank = new T.Quaternion()
  private readonly settle = new T.Quaternion()
  private readonly up = new T.Vector3(0,1,0)
  private readonly ground = new T.Vector3()
  private readonly color = new T.Color()
  private readonly additiveTint:number[][]
  private readonly sparkTint:number[][]
  private readonly confettiTint:number[][]
  private motion = true
  /** What the last update drew, by layer, for the tests and the bench. */
  readonly drawn:BlastLayers = {flash:0, fire:0, smoke:0, surface:0, sparks:0, stars:0, confetti:0, dome:0, debris:0,
    ring:0, light:0, scorch:0, word:0}
  /** Flash cards started, for the flash-rate test. */
  flashCount = 0

  constructor(readonly budget:BlastBudget = blastBudget(), seed = gameSeed) {
    this.root.name = 'Item blasts'
    const atlas = new T.DataTexture(baked(seed), atlasSize, atlasSize)
    atlas.magFilter = atlas.minFilter = T.LinearFilter
    atlas.generateMipmaps = false
    atlas.needsUpdate = true
    const ramp = new T.DataTexture(bakeRamp(), rampWidth, rampRows.length)
    ramp.colorSpace = T.SRGBColorSpace
    ramp.needsUpdate = true
    this.alpha = new SpritePool('Blast fire, smoke and dust', budget.alpha, spriteMaterial(atlas, ramp, false, budget.ink), true)
    this.additive = new SpritePool('Blast flashes, sparks and stars', budget.additive, spriteMaterial(atlas, ramp, true, false), false)
    const wordMaterial = spriteMaterial(wordAtlas(), ramp, false, false)
    this.words = new SpritePool('Blast words', blastCap.words, wordMaterial, false)
    this.alpha.mesh.renderOrder = 4
    this.additive.mesh.renderOrder = 5
    this.words.mesh.renderOrder = 6
    this.debris = prizeFragments(budget.debrisPool)
    this.debris.name = 'Blast debris'
    this.domes = new T.InstancedMesh(new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial(), blastCap.domes)
    this.domes.name = 'Blast domes'
    for(const mesh of [this.debris, this.domes]) {
      mesh.setColorAt(0, this.color.set(0))
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.visible = false
    }
    // The lens that drew this seat's view orders its next sort.
    this.alpha.mesh.onBeforeRender = (_r, _s, camera) => {
      this.lenses[this.seat].setFromMatrixPosition(camera.matrixWorld)
      this.seen[this.seat] = true
    }
    this.root.add(this.alpha.mesh, this.additive.mesh, this.words.mesh, this.debris, this.domes)
    this.root.visible = false
    const tints = (row:readonly string[]) => row.map(hex)
    this.additiveTint = [tints(ItemPalette.circuit.additive), tints(ItemPalette.arena.additive)]
    this.sparkTint = [tints(ItemPalette.circuit.sparks), tints(ItemPalette.arena.sparks)]
    this.confettiTint = [tints(ItemPalette.circuit.confetti), tints(ItemPalette.arena.confetti)]
  }

  /** The race clock the kit last drew at. */
  get time() { return this.clock }

  /**
   * Start a blast. `age` is the event's age: the blast began at the next
   * update's clock minus it. A known id is ignored, so a caller may pass the
   * same event every frame.
   */
  blast(id:number, size:BlastSize, kind:string, x:number, y:number, z:number, radius:number, palette:BlastPalette,
    quiet:boolean, age:number, surface = BlastSurface.Dust, water = false, normal?:T.Vector3Like) {
    return this.open(id, size, kind, x, y, z, radius, palette, quiet, age, surface, water, 0, 0, normal)
  }

  /** A merged split picture (one view, two audiences): a word shows unless both seats mute it. */
  merged = false

  /** Record a seat's lens for its next sort when that seat's pass draws nothing. */
  lens(seat:number, camera:T.Camera) {
    this.lenses[seat].setFromMatrixPosition(camera.matrixWorld)
    this.seen[seat] = true
  }

  /** Where this seat's camera stood when it last drew, once it has. */
  lensOf(seat:number):T.Vector3|undefined { return this.seen[seat] ? this.lenses[seat] : undefined }

  /** The blast is on this seat's own car: that view draws no word over it. */
  hideWord(id:number, seat:number) {
    for(const b of this.slots) if(b.live && b.id===id && b.size!=='smash') b.mute |= 1 << seat
  }

  /** A collected cog shatters into teeth and confetti in its lane colour. */
  smash(id:number, x:number, y:number, z:number, color:number, age:number, normal?:T.Vector3Like) {
    return this.open(id, 'smash', 'cog', x, y, z, 1, 'circuit', false, age, BlastSurface.Dust, false, 3, color, normal)
  }

  private open(id:number, size:BlastSize|'smash', kind:string, x:number, y:number, z:number, radius:number,
    palette:BlastPalette, quiet:boolean, age:number, surface:BlastSurface, water:boolean, mute:number, color:number,
    normal?:T.Vector3Like, word = -1) {
    let slot:Blast|undefined, oldest:Blast|undefined
    for(const b of this.slots) {
      if(b.live && b.id===id && b.size===size) return false
      if(!b.live) slot ??= b
      else if(!oldest || this.started(b) < this.started(oldest)) oldest = b
    }
    slot ??= oldest!
    Object.assign(slot, {id, size, kind, x, y, z, radius, palette:palette==='arena' ? 1 : 0, quiet, age0:Math.max(0, age),
      start:NaN, flash:false, surface, water, mute, color, nx:normal?.x ?? 0, ny:normal?.y ?? 1, nz:normal?.z ?? 0, seed:(id * 2654435761 >>> 0) ^ (size==='smash' ? 0x5a5a : 0),
      live:true, heat:0, word})
    slot.layers = word<0 ? blastLayers(size, quiet, this.budget, water) : wordOnly
    return true
  }

  /** A hot shot's blast rings and sparks in the colour of its flames. */
  hot(id:number, heat:number) {
    for(const b of this.slots) if(b.live && b.id===id && b.size!=='smash') b.heat = heat
  }

  /**
   * A launch's word with no blast, by its flames. It rides with the car that
   * fired: call it every frame with the place it has now.
   */
  shout(id:number, heat:number, x:number, y:number, z:number, metres:number, age:number) {
    const word = Math.min(blastWords().length - 1, firstLaunchWord + heat - 1)
    this.open(id, 'S', 'word', x, y, z, metres, 'circuit', false, age, BlastSurface.Dust, false, 0, 0, undefined, word)
    for(const b of this.slots) if(b.live && b.id===id && b.word>=0) { b.x = x; b.y = y; b.z = z }
  }

  private started(b:Blast) { return Number.isNaN(b.start) ? this.clock - b.age0 : b.start }

  /** Live blasts (for the tests and the bench). */
  get live() { return this.slots.reduce((n, b) => n + (b.live ? 1 : 0), 0) }
  /** Seconds since each live blast began, by id. */
  ages() { return this.slots.filter(b => b.live).map(b => ({id:b.id, age:this.clock - this.started(b), flash:b.flash})) }

  reset() {
    for(const b of this.slots) b.live = false
    this.flashes.fill(-Infinity)
    this.clock = 0
    this.flashCount = 0
    for(const pool of [this.alpha, this.additive, this.words]) { pool.count = 0; pool.flush(undefined) }
    this.debris.count = this.domes.count = 0
    this.debris.visible = this.domes.visible = false
    this.root.visible = false
  }

  /** Draw one hidden instance of every pool so each program links behind the loading screen. */
  prime() {
    this.root.visible = true
    for(const pool of [this.alpha, this.additive, this.words]) pool.prime()
    this.matrix.makeTranslation(0, -9999, 0)
    for(const mesh of [this.debris, this.domes]) {
      mesh.setMatrixAt(0, this.matrix)
      mesh.count = 1
      mesh.visible = true
    }
  }

  // At most three flash cards start in any one second (WCAG 2.3.1).
  private allowFlash(start:number) {
    let recent = 0
    for(const t of this.flashes) if(t > start - 1 && t <= start + 1e-9) recent++
    if(recent >= blastGuard.flashesPerSecond) return false
    this.flashes[this.flashCursor] = start
    this.flashCursor = (this.flashCursor + 1) % this.flashes.length
    this.flashCount++
    return true
  }

  /**
   * Draw the kit for one view. A split-screen caller updates it before each
   * seat's view with one shared clock. A clock more than a quarter second
   * back is a retry and clears the kit; a smaller step back keeps the time.
   */
  update(clock:number, camera:T.Camera|undefined, motion:boolean, seat = 0) {
    if(clock < this.clock - blastGuard.rewind) this.reset()
    this.clock = Math.max(this.clock, clock)
    clock = this.clock
    this.motion = motion
    this.seat = seat
    if(camera) {
      this.lenses[seat].setFromMatrixPosition(camera.matrixWorld)
      this.seen[seat] = true
    }
    this.eye = this.seen[seat] ? this.lenses[seat] : undefined
    // Resolve new blasts in start order so the flash guard is fair.
    for(;;) {
      let next:Blast|undefined
      for(const b of this.slots) if(b.live && Number.isNaN(b.start) && (!next || b.age0 > next.age0)) next = b
      if(!next) break
      next.start = clock - next.age0
      next.flash = next.layers.flash > 0 && this.allowFlash(next.start)
    }
    for(const b of this.slots) if(b.live && clock - b.start > this.lifetime(b)) b.live = false
    this.alpha.count = this.additive.count = this.words.count = 0
    this.debris.count = this.domes.count = 0
    for(const key in this.drawn) this.drawn[key as keyof BlastLayers] = 0
    // Fill order sets who keeps a slot when a pool is full: flashes, fire,
    // sparks and stars first; smoke last, newest first, so old smoke goes.
    for(const b of this.slots) if(b.live) this.drawFlash(b)
    for(const b of this.slots) if(b.live) this.drawFire(b)
    for(const b of this.slots) if(b.live) this.drawSparks(b)
    for(const b of this.slots) if(b.live) this.drawSurface(b)
    for(const b of this.slots) if(b.live) this.drawGround(b)
    this.drawWords()
    for(let pass = 0; pass < this.slots.length; pass++) {
      // Newest first.
      let next:Blast|undefined
      for(const b of this.slots) if(b.live && !this.smoked.has(b) && (!next || b.start > next.start)) next = b
      if(!next) break
      this.smoked.add(next)
      this.drawSmoke(next)
    }
    this.smoked.clear()
    this.alpha.flush(this.eye)
    this.additive.flush(this.eye)
    this.words.flush(this.eye)
    this.root.visible = this.alpha.mesh.visible || this.additive.mesh.visible || this.words.mesh.visible ||
      this.debris.count > 0 || this.domes.count > 0
    for(const mesh of [this.debris, this.domes]) {
      mesh.visible = mesh.count > 0
      if(mesh.count) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor!.clearUpdateRanges()
        mesh.instanceColor!.addUpdateRange(0, mesh.count * 3)
        mesh.instanceColor!.needsUpdate = true
      }
    }
  }
  private readonly smoked = new Set<Blast>()

  private lifetime(b:Blast) {
    if(b.layers.scorch) return blastTime.scorch
    if(b.size==='smash') return blastTime.debris
    return b.layers.debris ? blastTime.debris : b.layers.smoke ? blastTime.smoke : blastTime.stars
  }

  private r(b:Blast, layer:number, i:number, k:number) { return unit(b.seed, layer * 97 + i, k) }

  private drawFlash(b:Blast) {
    const a = this.clock - b.start
    if(b.flash && a < blastTime.flash + blastTime.flashFade) {
      const fade = a < blastTime.flash ? 1 : 1 - (a - blastTime.flash) / blastTime.flashFade
      if(this.additive.add(b.x, b.y + 1.6, b.z, b.radius * 3.2, AtlasCell.Glow, 0, fade * (this.motion ? 1 : .5), 0,
        0xffffff, -1, Mode.Flash)) this.drawn.flash++
    }
    // Ground ring and the light stamp, in the additive pool.
    const tint = this.additiveTint[b.palette], rim = b.heat ? heatColors[b.heat] : tint[1 % tint.length]
    if(b.layers.ring && a < blastTime.ring) {
      const u = a / blastTime.ring
      if(this.drawn.ring < blastCap.rings && this.additive.add(b.x + b.nx * .06, b.y + b.ny * .06, b.z + b.nz * .06,
        b.radius * (.35 + 1.05 * ease(u)), AtlasCell.Ring, 0, .9 * (1 - u), 0,
        rim, -1, Mode.Flat, b.nx, b.ny, b.nz)) this.drawn.ring++
    }
    const lightTime = b.size==='smash' ? blastTime.smashLight : blastTime.light
    if(b.layers.light && a < lightTime) {
      const u = a / lightTime
      const reach = Math.min(blastGuard.groundLight, b.size==='smash' ? 4 : b.size==='S' ? 3 : b.radius * 2)
      // A cog shatters in the air: its light lies on the road below it.
      const lift = b.size==='smash' ? 1.25 : -.05
      if(this.additive.add(b.x - b.nx * lift, b.y - b.ny * lift, b.z - b.nz * lift, reach * (.8 + .2 * u), AtlasCell.Glow, 0,
        .75 * (1 - u), 0, b.size==='smash' ? b.color : tint[tint.length > 3 ? 3 : 0], -1, Mode.Flat, b.nx, b.ny, b.nz)) this.drawn.light++
    }
    // A fresnel dome swells over the core.
    if(b.layers.dome && a < blastTime.ring && this.domes.count < this.domes.instanceMatrix.count) {
      const u = a / blastTime.ring
      const s = b.radius * (.35 + .8 * ease(u))
      this.matrix.compose(this.position.set(b.x, b.y, b.z), this.turn.identity(), this.scale.set(s, s * .8, s))
      this.domes.setMatrixAt(this.domes.count, this.matrix)
      this.domes.setColorAt(this.domes.count, this.color.setHex(rim).multiplyScalar((b.heat ? 1 : .6) * (1 - u) ** 2))
      this.domes.count++
      this.drawn.dome++
    }
    // Scorch: dark and flat, fading over the last two seconds.
    if(b.layers.scorch && a > .1 && a < blastTime.scorch) {
      const fade = 1 - smooth(blastTime.scorch - blastTime.scorchFade, blastTime.scorch, a)
      const size = Math.min(4, Math.max(2, b.radius * .7))
      if(this.drawn.scorch < blastCap.scorches && this.alpha.add(b.x + b.nx * .07, b.y + b.ny * .07, b.z + b.nz * .07, size,
        AtlasCell.Scorch, .25, .82 * fade * smooth(.1, .35, a), this.r(b, 9, 0, 0) * 6.28,
        0x1d1714, -1, Mode.Flat, b.nx, b.ny, b.nz)) this.drawn.scorch++
    }
  }

  private drawFire(b:Blast) {
    const a = this.clock - b.start, R = b.radius, n = b.layers.fire
    for(let i = 0; i < n; i++) {
      const life = blastTime.fire * (.75 + .25 * this.r(b, 1, i, 0))
      if(a >= life) continue
      const u = a / life
      const theta = 6.283 * (i / n + .3 * this.r(b, 1, i, 1)), lift = .25 + .9 * this.r(b, 1, i, 2)
      const reach = R * .6 * ease(u) * (.55 + .6 * this.r(b, 1, i, 3))
      const x = b.x + Math.cos(theta) * Math.cos(lift) * reach
      const z = b.z + Math.sin(theta) * Math.cos(lift) * reach
      const y = b.y + .7 + Math.sin(lift) * reach + (.4 + 2.4 * u) * R / 4
      const size = R * (.55 + .3 * this.r(b, 1, i, 4)) * (.55 + .75 * Math.sqrt(u))
      const heat = (1.25 - .85 * u) + (b.palette ? 2 : 0)
      if(this.alpha.add(x, y, z, size, fireCells[i % 4], .05 + .8 * u ** 2.2, 1, 6.283 * this.r(b, 1, i, 5) + u * .8,
        0xffffff, heat, Mode.Puff)) this.drawn.fire++
    }
  }

  private drawSurface(b:Blast) {
    const a = this.clock - b.start, R = b.radius
    // Surface puffs round the ring: dust, ford spray or snow.
    const m = b.layers.surface
    for(let i = 0; i < m; i++) {
      if(a >= blastTime.surface) break
      const u = a / blastTime.surface
      const theta = 6.283 * (i + .5 * this.r(b, 2, i, 0)) / m
      const ring = R * (.5 + .5 * ease(u))
      if(this.alpha.add(b.x + Math.cos(theta) * ring, b.y + .35 + .5 * u, b.z + Math.sin(theta) * ring,
        R / 4 * (.7 + .8 * u) * (.8 + .4 * this.r(b, 2, i, 1)), smokeCells[i % 4], .14 + .7 * u, .9,
        6.283 * this.r(b, 2, i, 2), surfaceTint[b.surface], -2, Mode.Puff)) this.drawn.surface++
    }
  }

  private drawSmoke(b:Blast) {
    const a = this.clock - b.start, R = b.radius, n = b.layers.smoke
    for(let i = 0; i < n; i++) {
      const start = b.size==='S' ? 0 : blastTime.smokeStart + .25 * this.r(b, 3, i, 0)
      const end = b.size==='S' ? .7 : blastTime.smoke
      if(a < start || a >= end) continue
      const u = (a - start) / (end - start)
      const theta = 6.283 * (i / n + .4 * this.r(b, 3, i, 1)), out = R * .5 * (.4 + .6 * this.r(b, 3, i, 2))
      const spread = ease(Math.min(1, u * 2.5))
      const x = b.x + Math.cos(theta) * out * spread
      const z = b.z + Math.sin(theta) * out * spread
      // Rises at 1.5 m/s and grows threefold.
      const y = b.y + .9 + 1.5 * (a - start) + .4 * this.r(b, 3, i, 3)
      const size = R * (.38 + .16 * this.r(b, 3, i, 4)) * (1 + 2 * u) * (b.size==='S' ? .4 : 1)
      if(!this.alpha.add(x, y, z, size, smokeCells[i % 4], .1 + .78 * u ** 1.4, 1, 6.283 * this.r(b, 3, i, 5) + .3 * u,
        smokeTint[i % 2], -1, Mode.Puff)) return
      this.drawn.smoke++
    }
  }

  private drawSparks(b:Blast) {
    const a = this.clock - b.start, R = b.radius, tint = this.sparkTint[b.palette]
    for(let i = 0; i < b.layers.sparks; i++) {
      const life = blastTime.sparks * (.6 + .4 * this.r(b, 4, i, 0))
      if(a >= life) continue
      const u = a / life
      const theta = 6.283 * this.r(b, 4, i, 1), lift = .15 + .75 * this.r(b, 4, i, 2)
      const speed = (b.size==='S' ? 6 : 14 + 10 * this.r(b, 4, i, 3)) * R / 4
      const vx = Math.cos(theta) * Math.cos(lift) * speed, vz = Math.sin(theta) * Math.cos(lift) * speed
      const vy = Math.sin(lift) * speed - 18 * a
      const x = b.x + vx * a, z = b.z + vz * a
      const y = Math.max(b.y + .05, b.y + .4 + Math.sin(lift) * speed * a - 9 * a * a)
      const length = (.35 + .7 * (1 - u)) * R / 4
      const k = length / Math.max(1e-3, Math.hypot(vx, vy, vz))
      if(this.additive.add(x, y, z, .07 * R / 4, AtlasCell.Streak, .04, 1 - u * u, 0, b.heat && i % 2 ? heatColors[b.heat] : tint[i % tint.length], -1, Mode.Streak,
        vx * k, vy * k, vz * k)) this.drawn.sparks++
    }
    // Stars and embers drift on a lighter gravity.
    const stars = this.additiveTint[b.palette], confetti = this.confettiTint[b.palette]
    const count = b.layers.stars + b.layers.confetti
    for(let i = 0; i < count; i++) {
      const confettiChip = i >= b.layers.stars
      const life = blastTime.stars * (.7 + .3 * this.r(b, 5, i, 0))
      if(a >= life) continue
      const u = a / life
      const theta = 6.283 * this.r(b, 5, i, 1), lift = .35 + .9 * this.r(b, 5, i, 2)
      const speed = (b.size==='S' ? 3.5 : 4 + 5 * this.r(b, 5, i, 3)) * Math.max(.6, R / 4)
      const t = a, gravity = confettiChip ? 3 : 5
      const x = b.x + Math.cos(theta) * Math.cos(lift) * speed * t
      const z = b.z + Math.sin(theta) * Math.cos(lift) * speed * t
      const y = Math.max(b.y + .1, b.y + .8 + Math.sin(lift) * speed * t - .5 * gravity * t * t)
      const twinkle = .7 + .3 * Math.sin(30 * a + i * 2.1)
      const ember = !confettiChip && i % 3===2
      const color = confettiChip ? confetti[i % confetti.length] : b.size==='smash' ? b.color :
        b.heat && i % 2 ? heatColors[b.heat] : stars[i % stars.length]
      if(this.additive.add(x, y, z, confettiChip ? .2 : ember ? .16 : .38 * (1 - .4 * u), confettiChip ? AtlasCell.Chip
        : ember ? AtlasCell.Glow : AtlasCell.Star, .05, (1 - u) * twinkle, 6.283 * this.r(b, 5, i, 4) + 4 * a,
      color, -1, Mode.Glow)) this.drawn[confettiChip ? 'confetti' : 'stars']++
    }
  }

  // Debris: one bounce, then rest; never car parts.
  private drawGround(b:Blast) {
    const a = this.clock - b.start
    const n = this.motion ? b.layers.debris : Math.ceil(b.layers.debris / 2)
    const tint = b.size==='smash' ? undefined : debrisTint[b.kind] ?? debrisTint.gravel
    const confetti = this.confettiTint[b.palette]
    const teeth = Math.round(n * 12 / 42)
    if (!n || a >= blastTime.debris) return
    const smash = b.size==='smash'
    const normal = this.ground.set(b.nx,b.ny,b.nz).normalize()
    if (normal.lengthSq()===0) normal.copy(this.up)
    this.bank.setFromUnitVectors(this.up,normal)
    for(let i = 0; i < n; i++) {
      if(this.debris.count >= this.debris.instanceMatrix.count) return
      const theta = 6.283 * this.r(b, 6, i, 0)
      const foil = smash && i >= teeth
      const speed = (smash ? 2.7 : 2.5) + 2.5 * this.r(b, 6, i, 1)
      const horizontal = speed * (smash ? 1 : Math.max(.7, b.radius / 4))
      const up = (smash ? 3 : 5) + (smash ? 3 : 4) * this.r(b, 6, i, 2)
      // The pickup centre is already 1.3 m above the road. Solve flight
      // relative to that road plane, then translate the origin only once.
      const g = foil ? 12 : 16, start = smash ? 1.3 : .4
      const impact = Math.sqrt(up*up+2*g*start)
      const t1 = (up+impact)/g, bounce = impact * (foil ? .105 : .3)
      const t2 = 2*bounce/g, s = Math.min(t2, Math.max(0,a-t1))
      const t = Math.min(a,t1), drag = foil ? 1.31 : .28
      const y = a < t1 ? start + up*t - .5*g*t*t : s*(bounce-.5*g*s)
      const travel = Math.min(6, horizontal * (-Math.expm1(-drag*t)/drag + .32*s))
      const flutter = foil ? .18*Math.sin(17*t+i)*smooth(0,.32,t) : 0
      const x = Math.cos(theta), z = Math.sin(theta)
      this.position.set(x*travel-z*flutter, y-(smash ? start : 0), z*travel+x*flutter)
        .applyQuaternion(this.bank)
      this.position.x += b.x
      this.position.y += b.y
      this.position.z += b.z
      // Shrink on approach instead of popping off at the near guard.
      const view = this.eye ? smooth(2.5,6.2,this.eye.distanceTo(this.position)) : 1
      const radius = (foil ? .048 : smash ? .078 : .085) + (smash ? .036 : .086)*this.r(b,6,i,3)
      const size = radius * view * (1 - smooth(blastTime.debris - .3, blastTime.debris, a))
      if(size <= .002) continue
      this.scale.set(size*(foil ? .64 : 1),size*(foil ? .21 : 1),size*(smash ? 1.24 : .92))
      // Freeze the start of the settling arc at impact. A moving start
      // could change the shortest quaternion path midway through a bounce.
      const spin = t*(6+8*this.r(b,6,i,4))
      this.turn.setFromEuler(this.euler.set(spin, spin*.7+i, spin*.3+flutter))
      this.settle.setFromAxisAngle(this.up,theta+1.7)
      const rest = smooth(0,t2,s)
      this.turn.slerp(this.settle,rest).premultiply(this.bank)
      this.position.addScaledVector(normal, (.42*this.scale.y+.006)*smooth(0,.08,a))
      this.matrix.compose(this.position,this.turn,this.scale)
      this.debris.setMatrixAt(this.debris.count, this.matrix)
      const color = b.size==='smash' ? (i < teeth ? brass : b.color) : i % 4===3 ? confetti[i % confetti.length] : tint![i % tint!.length]
      this.debris.setColorAt(this.debris.count++, this.color.setHex(color))
      this.drawn.debris++
    }
  }

  // Comic words: at most two, within 60 m, never over the player's own car.
  private drawWords() {
    let shown = 0
    for(let pass = 0; pass < 2; pass++) {
      let next:Blast|undefined
      for(const b of this.slots) {
        if(!b.live || !b.layers.word || (this.merged ? b.mute===3 : b.mute >> this.seat & 1)) continue
        const a = this.clock - b.start
        if(a >= (b.word<0 ? blastTime.word : shoutTime) || this.wordShown.has(b)) continue
        if(this.eye && this.eye.distanceToSquared(this.position.set(b.x, b.y, b.z)) > blastGuard.wordReach ** 2) continue
        if(!next || b.start > next.start) next = b
      }
      if(!next) break
      this.wordShown.add(next)
      const a = this.clock - next.start, pop = a < .12 ? 1.2 * ease(a / .12) : 1.2 - .2 * smooth(.12, .22, a)
      const rides = next.word>=0, last = rides ? shoutTime : blastTime.word
      if(this.words.add(next.x, next.y + (rides ? .5 * a : next.radius * .7 + 1.6), next.z, next.radius * .32 * pop,
        wordCell(wordFor(next)), 0, 1 - smooth(last - .15, last, a), 0, 0xffffff, -1, Mode.Word)) this.drawn.word++
      if(++shown >= blastGuard.wordsOnScreen) break
    }
    this.wordShown.clear()
  }
  private readonly wordShown = new Set<Blast>()

  /**
   * The acceptance counter of §2.7: projected sprite area times opacity,
   * in screens, with the shader's fades and clamps.
   */
  cover(camera:T.PerspectiveCamera) {
    camera.updateMatrixWorld()
    const view = camera.matrixWorldInverse, p = camera.projectionMatrix.elements
    const px = p[0], py = p[5]
    let sum = 0
    const v = this.position
    for(const pool of [this.alpha, this.additive, this.words]) {
      for(let i = 0; i < pool.geometry.instanceCount; i++) {
        const s = pool.at(i)
        v.set(s.x, s.y, s.z).applyMatrix4(view)
        const depth = -v.z
        if(depth <= .05) continue
        let size = s.size, fade = smooth(blastGuard.nearFade[0], blastGuard.nearFade[1], depth)
        if(s.mode===Mode.Flash) { size = Math.min(size, 2 * depth * Math.sqrt(blastGuard.flashArea / (px * py))); fade = 1 }
        else if(s.mode===Mode.Word) size = Math.min(size, blastGuard.wordHeight * 2 * depth / py)
        else fade *= 1 - smooth(blastGuard.tallFade[0], blastGuard.tallFade[1], size * py / (2 * depth))
        const w = s.mode===Mode.Streak ? s.size * 2 : s.mode===Mode.Word ? size * 4 : size
        const h = s.mode===Mode.Streak ? s.length * 2 : size
        // A quad of w by h metres at this depth, as a share of the screen.
        const area = w * h * px * py / (4 * depth * depth)
        sum += Math.min(1, area) * s.opacity * fade
      }
    }
    return sum
  }
}
