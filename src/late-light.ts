import * as T from 'three'
import { activeGraphics } from './graphics'
import { halves } from './light-formats'

// Sparks and air, smoke and fire: things that fly on their own. The world's
// picture is gathered along the way the road runs past the lens while the
// shutter is open. A spark has a way of its own, which its shader draws already,
// and the road's would smear it into a bar. So High draws these once the world
// is resolved and picture.ts lays them over the exposure, before the glow.
//
// Small lights are added at full size. Smoke covers what is behind it, is soft
// by nature and fills a lot of the picture, so it is drawn at half size, where
// it also knows how far away the world is and thins out before it touches it.
//
// Without a depth texture both are drawn with the world, like everything else.

export type LateKind = 'light' | 'smoke'
const layer = 3
const all = new Map<T.Mesh, LateKind>()
let apart = false, world: T.Scene | undefined, warming = false

/** Shared by every such material. */
export const lateUniforms = {
  relief: { value: null as T.Texture | null }, distances: { value: null as T.Texture | null },
  divide: { value: new T.Vector4() }, apart: { value: false }, own: { value: new T.Vector4() },
  /** The drawn world itself, and what places a pixel in this lens's view. */
  world: { value: null as T.Texture | null }, lateBox: { value: new T.Vector4() }, lateSlope: { value: new T.Vector4() }, lateDepths: { value: new T.Vector2() },
  /** The last finished frame, out of focus: what a drop on the lens has in it. */
  blurred: { value: null as T.Texture | null },
}
const divided = /* glsl */`
  uniform vec4 divide; // the line between two lenses, and which side of it is ours
  uniform bool apart;
`
export const lateGLSL = /* glsl */`
  uniform highp sampler2D relief;
  ${divided}
  // Behind something, or in the other lens's half.
  bool hidden() {
    if (!apart) return false;
    if ((dot(gl_FragCoord.xy,divide.xy) + divide.z)*divide.w < 0.) return true;
    return gl_FragCoord.z > texelFetch(relief,ivec2(gl_FragCoord.xy),0).r;
  }
`
/** Where the world lies behind a pixel of the target, as the lens sees it. */
export const placeGLSL = /* glsl */`
  uniform vec4 lateBox, lateSlope;
  uniform vec2 lateDepths;
  float metres(float d) { return 1./((1. - d)*lateDepths.x + lateDepths.y); }
  vec3 placed(vec2 pixel, float away) { return vec3(((pixel - lateBox.xy)/lateBox.zw*2. - 1.)*lateSlope.xy + lateSlope.zw,-1.)*away; }
`
export const smokeGLSL = /* glsl */`
  uniform highp sampler2D distances; // of the world, at half size, in metres
  uniform vec4 own; // our own car: its middle in this picture, one over its size, and how far away it is
  ${divided}
  // How much of a ball of smoke, so many metres away and so big, is clear of
  // the ground and the cars it touches. Whoever drives keeps their own car in
  // sight: what drifts between it and the lens opens up in front of it.
  float room(float away, float radius) {
    if (!apart) return 1.;
    if ((dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) return 0.;
    float wall = texelFetch(distances,ivec2(gl_FragCoord.xy),0).r;
    float before = own.w > 0. ? (1. - smoothstep(-.4,1.8,away - own.w))*(1. - smoothstep(.55,1.55,length((gl_FragCoord.xy - own.xy)*own.z))) : 0.;
    return smoothstep(-.30,.62,(wall - away)/radius)*(1. - .74*before);
  }
  // Light and cover, in whichever picture this is drawn into.
  #define LAY_SMOKE(light,cover) gl_FragColor = vec4(light,1.); gl_FragColor = linearToOutputTexel(gl_FragColor); gl_FragColor = vec4(gl_FragColor.rgb*(cover),cover);
`

const flat = { transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.CustomBlending } as const
/** Light added to light. The share of fill light in the buffer's alpha stays as it is. */
export const addedLight = { ...flat, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
} as const satisfies Partial<T.ShaderMaterialParameters>
/** Smoke over what is behind it. Its light arrives already multiplied by its cover. */
export const laidSmoke = { ...flat, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
} as const satisfies Partial<T.ShaderMaterialParameters>

// What lies over what. No two share a place, so the picture never depends on
// which of them was made first: a valley that is driven again is older than
// everything the new race brings along.
const places = ['course light', 'show dust', 'show paper', 'glow', 'fog', 'dust', 'splash', 'wave splash', 'threads', 'blast smoke', 'item smoke', 'toy smoke', 'line shade', 'fire shade', 'motes', 'way threads', 'way sparks', 'burning lines', 'flames', 'nitro cone', 'nitro streaks', 'firework stars', 'knock flashes', 'tyre sparks', 'crash sparks', 'ford drops', 'wave drops', 'blast sparks', 'fireworks', 'rain', 'lens spray', 'sea lens'] as const
export type LatePlace = typeof places[number]

/** Draw this mesh after the world. Its material needs lateUniforms and the GLSL of its kind. It leaves with its geometry. */
export function drawLate(mesh: T.Mesh, kind: LateKind, place: LatePlace) {
  all.set(mesh, kind)
  mesh.renderOrder = 3 + places.indexOf(place) / places.length
  mesh.layers.set(apart ? layer : 0)
  mesh.geometry.addEventListener('dispose', () => all.delete(mesh))
}

// Two drivers side by side each leave out and sort for themselves, and both
// pictures are drawn at the end. So a list written for one lens is a mesh of its
// own, and the other never sees it. Without an entry both do.
const seats = new WeakMap<T.Mesh, 0 | 1>()
export function onlyFor(mesh: T.Mesh, seat: 0 | 1) { seats.set(mesh, seat) }
/** A picture of its own that a mesh makes for a lens just before it is laid: smaller, or in several steps. box is that lens's part of the target. */
export type LateWork = (renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, box: T.Vector4, seat: 0 | 1) => void
const works = new WeakMap<T.Mesh, LateWork>()
export function drawFirst(mesh: T.Mesh, work: LateWork) { works.set(mesh, work) }
/** Whether the frame being drawn takes these after both of its lenses have been set up. */
export const drawnLate = () => apart

/** Which world the frame about to be drawn shows, and whether it can take them afterwards. Until it can, they belong to that world. */
export function lateDrawing(on: boolean, scene: T.Scene) {
  world = scene
  expectLate(on)
}
/** Whether a picture with the settings of now takes them afterwards. The settings can be those of a valley that is still being built, behind another picture. */
export const laidOver = () => halves && activeGraphics().shader === 'high'
/** What the next pictures will do, for whatever is linked before the first of them. */
export function expectLate(on: boolean) {
  if (on === apart) return
  apart = on
  for (const mesh of all.keys()) mesh.layers.set(on ? layer : 0)
}

/** What of a tree is drawn with the world itself, for Three to link. The rest gets its programs from linkLate. */
export function withTheWorld(root: T.Object3D, late = apart) {
  if (!late) return root
  return Object.create(root, { traverse: { value: (see: (o: T.Object3D) => void) => root.traverse(o => { if (!all.has(o as T.Mesh)) see(o) }) } }) as T.Object3D
}
/** Link what of a tree is laid over the world, for the picture it goes into: one without lamps, fog or a curve of the display. */
export function linkLate(r: T.WebGLRenderer, camera: T.Camera, root: T.Object3D, late = apart) {
  if (!late) return
  const list = new T.Scene(), before = r.getRenderTarget()
  root.traverse(o => { if (all.has(o as T.Mesh)) list.children.push(o) })
  if (!list.children.length) return
  r.setRenderTarget(plain)
  try { r.compile(list, camera) } finally { r.setRenderTarget(before) }
}
const plain = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })

// The valleys of other courses wait in the background, some of them in mid splash.
function shown(mesh: T.Mesh) {
  for (let o: T.Object3D | null = mesh; o; o = o.parent) {
    if (!o.visible && !warming) return false
    if (o === world) return true
  }
  return false
}

/** The clipped draw behind the loading screen (warm-scene.ts): everything here is drawn once, shown or not, so every program links before the race. */
export function warmLate<A>(draw: () => A) {
  const before = warming
  warming = true
  try { return draw() } finally { warming = before }
}

/** How fast each lens moves, by the clock of what it looks at. A cut to another place counts as standing still. */
export class LensSpeed {
  private readonly eyes = new WeakMap<T.Camera, { at: T.Vector3, speed: T.Vector3, seconds: number }>()
  of(camera: T.Camera, now: number) {
    const e = camera.matrixWorld.elements
    let eye = this.eyes.get(camera)
    if (!eye) this.eyes.set(camera, eye = { at: new T.Vector3(e[12], e[13], e[14]), speed: new T.Vector3(), seconds: now })
    const dt = now - eye.seconds
    if (dt) {
      eye.speed.set(e[12], e[13], e[14]).sub(eye.at)
      if (dt < 0 || dt > .25 || eye.speed.length() > 160 * dt) eye.speed.setScalar(0)
      else eye.speed.divideScalar(dt)
      eye.at.set(e[12], e[13], e[14])
      eye.seconds = now
    }
    return eye.speed
  }
}
/** Seconds the shutter is open for what flies past the lens. */
export const shutter = 1 / 40

const box = new T.Vector4()
type Lens = { camera: T.PerspectiveCamera, x: number, y: number, w: number, h: number, seat?: 0 | 1, moving?: { own: T.Vector4 } }

export class LateLight {
  // A scene that owns nothing: it lists what the world's own graph has placed.
  private readonly list = new T.Scene()
  private readonly drawn: T.Mesh[] = []
  private readonly before = new T.Color()

  /** share is how much of the picture's size the target has. */
  constructor(readonly kind: LateKind, readonly target: T.WebGLRenderTarget, private readonly share: 1 | .5,
    private readonly relief: T.Texture, private readonly distances: T.Texture, private readonly world?: T.Texture) {
    this.list.matrixWorldAutoUpdate = false
  }

  /** Draw what there is, lens by lens. False when there is nothing, and then the target is left alone. */
  draw(r: T.WebGLRenderer, lenses: readonly Lens[], divide: { x: number, y: number, z: number }) {
    const { list, target, share, drawn } = this, { children } = list
    drawn.length = 0
    for (const [mesh, kind] of all) {
      if (kind !== this.kind || !shown(mesh)) continue
      // A second seat can still have live lights when only the first
      // lens draws. Leave the whole target untouched if nothing draws.
      // The loading screen still needs to link every sleeping program.
      if (!warming) {
        if ((mesh.geometry as T.InstancedBufferGeometry).instanceCount === 0 && !works.has(mesh)) continue
        const seat = seats.get(mesh)
        if (seat !== undefined && !lenses.some((lens, i) => (lens.seat ?? i) === seat)) continue
      }
      drawn.push(mesh)
    }
    if (!drawn.length) return false
    const asleep = warming ? drawn.map(mesh => ({ mesh, visible: mesh.visible, geometry: mesh.geometry as T.InstancedBufferGeometry })).map(o => ({ ...o, count: o.geometry.instanceCount })) : []
    for (const { mesh, geometry, count } of asleep) {
      mesh.visible = true
      if (count === 0) geometry.instanceCount = 1
    }
    r.getClearColor(this.before)
    const alpha = r.getClearAlpha()
    target.scissorTest = false
    r.setRenderTarget(target)
    r.setClearColor(0, 0)
    r.clear(true, false, false)
    r.setClearColor(this.before, alpha)
    lateUniforms.relief.value = this.relief
    lateUniforms.distances.value = this.distances
    lateUniforms.world.value = this.world ?? null
    lateUniforms.apart.value = true
    try {
      lenses.forEach((lens, i) => {
        const { camera, x, y, w, h, moving, seat = i } = lens
        children.length = 0
        for (const mesh of drawn) if ((seats.get(mesh) ?? seat) === seat) children.push(mesh)
        if (!children.length) return
        target.viewport.set(x, y, w, h).multiplyScalar(share).floor()
        target.scissor.copy(target.viewport)
        target.scissorTest = lenses.length > 1
        r.setRenderTarget(target)
        lateUniforms.divide.value.set(divide.x, divide.y, divide.z, lenses.length > 1 ? i ? 1 : -1 : 0)
        const { own: { value: own } } = lateUniforms, e = camera.projectionMatrix.elements, car = moving?.own
        if (car?.w) own.set((x + w * (.5 - .5 * (e[0] * car.x / car.z + e[8]))) * share, (y + h * (.5 - .5 * (e[5] * car.y / car.z + e[9]))) * share,
          -car.z / (car.w * e[5] * .5 * h * share), -car.z)
        else own.set(0, 0, 0, 0)
        lateUniforms.lateBox.value.copy(target.viewport)
        lateUniforms.lateSlope.value.set(1 / e[0], 1 / e[5], e[8] / e[0], e[9] / e[5])
        lateUniforms.lateDepths.value.set(1 / camera.near - 1 / camera.far, 1 / camera.far)
        let away = false
        for (const mesh of children) {
          const work = works.get(mesh as T.Mesh)
          if (work) { work(r, camera, box.copy(target.viewport), seat as 0 | 1); away = true }
        }
        if (away) r.setRenderTarget(target)
        camera.layers.enable(layer)
        try { r.render(list, camera) } finally { camera.layers.disable(layer) }
      })
    } finally {
      for (const { mesh, visible, geometry, count } of asleep) {
        mesh.visible = visible
        geometry.instanceCount = count
      }
      children.length = drawn.length = 0
      lateUniforms.apart.value = false
      lateUniforms.relief.value = lateUniforms.distances.value = lateUniforms.world.value = null
    }
    return true
  }
}
