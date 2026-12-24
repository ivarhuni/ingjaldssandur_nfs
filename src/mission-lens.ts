import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { DisplayTarget } from './multisample'
import { makeWipe, wipeSeconds, type Wipe, type WipeModel } from './mission-wipes'

// A small stage right before the lens, over the finished picture: a bale that
// rolls past, a barn door that swings shut, a wave that runs off the glass, a
// medal. The picture that was there before is kept as a still, so whatever
// happens to the world behind it, nobody sees a jump. Costs nothing asleep.

export { wipes, wipeSeconds, type Wipe } from './mission-wipes'

/** Vertical field of view of the lens the small stage is built for, and metres to its middle. */
export const theatreFov = 40, theatreAt = 4

export interface LensLight { sun: T.Vector3, key: T.Color, dome: T.Color, ground: T.Color }

const composite = () => new T.ShaderMaterial({
  name: 'Before the lens', depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
  uniforms: { drawn: { value: null } },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy,0.,1.); }',
  fragmentShader: 'uniform sampler2D drawn; varying vec2 at; void main() { gl_FragColor = texture2D(drawn,at); }',
})

export class LensTheatre {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(theatreFov, 1.6, .05, 40)
  /** Where a medal or a star is put. Its middle is the middle of the picture. */
  readonly shelf = new T.Group()
  readonly light: LensLight = { sun: new T.Vector3(.4, .7, .6), key: new T.Color(1.6, 1.5, 1.35), dome: new T.Color(.7, .8, .95), ground: new T.Color(.35, .33, .28) }
  private readonly key = new T.DirectionalLight(0xffffff, 2.4)
  private readonly fill = new T.HemisphereLight(0xffffff, 0x887766, 1.5)
  private readonly models = new Map<Wipe, WipeModel>()
  private readonly quad = new FullScreenQuad(composite())
  private target?: DisplayTarget
  private still?: T.FramebufferTexture
  private live?: T.FramebufferTexture
  private readonly size = new T.Vector2()
  private readonly ground = new T.Color()
  private kept = false
  private model?: WipeModel
  private span = 1
  private way: 1 | -1 = 1
  private seconds = 0
  /** 0 to 1 through the wipe that runs. */
  private u = 0
  private waiting = false
  /** Seconds the cover has been held for a set change that is not done. */
  private held = 0

  constructor() {
    this.scene.add(this.key, this.fill, this.shelf)
    this.key.target.position.set(0, 0, -theatreAt)
    this.scene.add(this.key.target)
    this.shelf.position.z = -theatreAt
    this.shelf.visible = false
  }

  get running() { return !!this.model }
  /** The old picture can no longer be seen. */
  get covered() { return !this.model || this.u >= this.model.covered }
  get wipe() { return this.model?.kind }
  get progress() { return this.u }

  /** Build the wipes a mission will use. Behind the loading screen, before warm(). */
  stock(kinds: readonly Wipe[]) {
    for (const kind of kinds) if (!this.models.has(kind)) {
      const model = makeWipe(kind)
      model.root.visible = false
      this.models.set(kind, model)
      this.scene.add(model.root)
    }
  }

  /** Keep what is on the canvas now. */
  keep(r: T.WebGLRenderer) {
    this.still = this.copy(r, this.still)
    this.kept = true
  }
  /** Whether a still is held, and the texture, for a before-and-after. */
  get picture() { return this.kept ? this.still : undefined }

  private copy(r: T.WebGLRenderer, into?: T.FramebufferTexture) {
    r.getDrawingBufferSize(this.size)
    if (into && (into.image.width !== this.size.x || into.image.height !== this.size.y)) { into.dispose(); into = undefined }
    if (!into) {
      into = new T.FramebufferTexture(this.size.x, this.size.y)
      into.minFilter = into.magFilter = T.LinearFilter
      into.generateMipmaps = false
    }
    r.copyFramebufferToTexture(into)
    return into
  }

  /** Start one. still: the old picture was kept and shows until it is covered. way: 1 left to right. */
  begin(kind: Wipe, { still = false, seconds = wipeSeconds[kind], way = 1 as 1 | -1 } = {}) {
    this.stock([kind])
    if (this.model) this.model.root.visible = false
    this.model = this.models.get(kind)!
    this.model.root.visible = true
    this.span = Math.max(.3, seconds)
    this.way = way
    this.kept = this.kept && still
    this.u = 0
    this.held = 0
    this.waiting = false
  }
  /** Hold the picture covered, while true. */
  wait(on: boolean) { this.waiting = on }
  end() {
    if (this.model) this.model.root.visible = false
    this.model = undefined
    this.kept = false
  }

  update(dt: number) {
    this.seconds += dt
    const { model } = this
    if (!model) return
    const next = this.u + dt / this.span, stop = model.hold
    if (this.waiting && next >= stop) {
      this.u = Math.max(this.u, stop)
      this.held += dt
      return
    }
    this.u = next
    if (this.u >= 1) this.end()
  }

  /** The light of the valley, turned into the lens's own frame. */
  private shine(view: T.Camera, world?: T.Scene) {
    const { light, key, fill } = this
    const lamp = world?.children.find((o): o is T.DirectionalLight => o instanceof T.DirectionalLight)
    const dome = world?.children.find((o): o is T.HemisphereLight => o instanceof T.HemisphereLight)
    if (lamp) {
      light.sun.copy(lamp.position).sub(lamp.target.position).normalize().transformDirection(view.matrixWorldInverse)
      light.key.copy(lamp.color)
    }
    if (dome) { light.dome.copy(dome.color); light.ground.copy(dome.groundColor) }
    // Whatever stands before the lens gets its light from the side of the sun, but always from in front.
    key.position.set(light.sun.x * 6, Math.max(2.2, light.sun.y * 6), Math.max(2.5, light.sun.z * 6)).add(key.target.position)
    key.color.copy(light.key).lerp(white, .25)
    fill.color.copy(light.dome).lerp(white, .35)
    fill.groundColor.copy(light.ground).lerp(white, .1)
  }

  /** Over the finished picture, with the canvas bound. */
  render(r: T.WebGLRenderer, view: T.PerspectiveCamera, world?: T.Scene) {
    const { model, shelf } = this
    if (!model && !shelf.visible) return
    this.shine(view, world)
    const { camera, scene } = this
    r.getDrawingBufferSize(this.size)
    if (camera.aspect !== this.size.x / this.size.y) {
      camera.aspect = this.size.x / Math.max(1, this.size.y)
      camera.updateProjectionMatrix()
    }
    scene.environment = world?.environment ?? null
    scene.environmentIntensity = .9
    const clear = r.autoClear, tone = r.toneMapping, bound = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate, alpha = r.getClearAlpha()
    r.getClearColor(this.ground)
    r.autoClear = false
    r.shadowMap.autoUpdate = false
    try {
      r.setRenderTarget(null)
      if (model) {
        if (model.refracts) this.live = this.copy(r, this.live)
        model.pose({ u: this.u, seconds: this.seconds, held: this.held, way: this.way, aspect: camera.aspect, size: this.size, light: this.light,
          still: this.kept ? this.still : undefined, live: this.live })
        model.under?.render(r)
      }
      if (model?.solid || shelf.visible) {
        const target = this.sheet(r)
        // Behind the loading screen one pixel is enough: a target has a scissor of its own, not the canvas's.
        target.scissor.set(0, 0, this.warming ? 1 : target.width, this.warming ? 1 : target.height)
        target.scissorTest = this.warming
        r.toneMapping = T.NeutralToneMapping
        r.setRenderTarget(target)
        r.setClearColor(0x000000, 0)
        r.clear()
        r.render(scene, camera)
        r.setRenderTarget(null)
        r.toneMapping = tone;
        (this.quad.material as T.ShaderMaterial).uniforms.drawn.value = target.texture
        this.quad.render(r)
      }
      model?.over?.render(r)
    } finally {
      r.setRenderTarget(bound)
      r.toneMapping = tone
      r.autoClear = clear
      r.setClearColor(this.ground, alpha)
      r.shadowMap.autoUpdate = shadows
    }
  }
  private sheet(r: T.WebGLRenderer) {
    const { x, y } = this.size
    if (this.target && this.target.width === x && this.target.height === y) return this.target
    this.target?.dispose()
    const target = this.target = new DisplayTarget(x, y, { samples: Math.min(4, r.capabilities.maxSamples), colorSpace: r.outputColorSpace as T.ColorSpace,
      // Named, so that the resolved picture has the format of its samples: otherwise the copy fails without a word.
      type: T.UnsignedByteType, format: T.RGBAFormat, internalFormat: 'RGBA8' })
    target.texture.name = 'Before the lens'
    return target
  }

  /** A photographer's room for polished things: a warm dark, two long soft lamps, a cold one from behind. Metal is what it mirrors. */
  private studio?: T.WebGLRenderTarget
  private polish(r: T.WebGLRenderer) {
    if (!this.studio) {
      const room = new T.Scene(), made: { dispose(): void }[] = [], lamp = (colour: number, power: number, x: number, y: number, z: number, w: number, h: number) => {
        const g = new T.PlaneGeometry(w, h), m = new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide, fog: false, toneMapped: false }), mesh = new T.Mesh(g, m)
        mesh.position.set(x, y, z)
        mesh.lookAt(0, 0, 0)
        room.add(mesh)
        made.push(g, m)
      }
      const shell = new T.SphereGeometry(12, 24, 16), wall = new T.ShaderMaterial({ side: T.BackSide, toneMapped: false, vertexShader: 'varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec3 p; void main() { gl_FragColor = vec4(mix(vec3(.10,.055,.03),vec3(.42,.50,.62),smoothstep(-.15,.95,p.y)) + vec3(.75,.55,.32)*exp(-abs(p.y + .05)*9.)*.5,1.); }' })
      room.add(new T.Mesh(shell, wall))
      made.push(shell, wall)
      lamp(0xfff4e0, 13, -4, 5.5, 5, 6, 1.5)
      lamp(0xfff0d8, 9, 6, 2.2, 5, 1.3, 6)
      lamp(0xbfe0ff, 8, 0, 3, -8, 9, 1.6)
      lamp(0xffd9a0, 5, -7, -1.5, 2, 1.2, 5)
      const maker = new T.PMREMGenerator(r)
      this.studio = maker.fromScene(room, .015, .1, 30, { size: 128 })
      maker.dispose()
      for (const x of made) x.dispose()
    }
    const { texture } = this.studio
    this.shelf.traverse(o => { if (o instanceof T.Mesh) for (const m of [o.material].flat()) if (m instanceof T.MeshStandardMaterial) m.envMap = texture })
  }

  private warming = false
  /** Draw everything once where nobody sees it, so that no wipe links a program while people play. */
  warm(r: T.WebGLRenderer, view: T.PerspectiveCamera, world?: T.Scene) {
    const box = r.getScissor(new T.Vector4()), testing = r.getScissorTest(), shown = this.shelf.visible, hidden: T.Object3D[] = []
    this.polish(r)
    r.setScissorTest(true)
    r.setScissor(0, 0, 1, 1)
    this.shelf.visible = true
    this.shelf.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true } })
    this.warming = true
    try {
      this.keep(r)
      this.render(r, view, world)
      for (const model of this.models.values()) {
        this.model = model
        model.root.visible = true
        this.kept = true
        this.u = .3
        this.render(r, view, world)
        this.u = .7
        this.render(r, view, world)
        model.root.visible = false
      }
    } finally {
      this.warming = false
      this.model = undefined
      this.kept = false
      this.u = 0
      this.shelf.visible = shown
      for (const o of hidden) o.visible = false
      r.setScissor(box)
      r.setScissorTest(testing)
    }
  }

  dispose() {
    this.end()
    for (const model of this.models.values()) model.dispose()
    this.models.clear()
    this.quad.material.dispose()
    this.quad.dispose()
    this.target?.dispose()
    this.still?.dispose()
    this.live?.dispose()
    this.studio?.dispose()
    this.key.dispose()
    this.fill.dispose()
  }
}
const white = new T.Color(1, 1, 1)
