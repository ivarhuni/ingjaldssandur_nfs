import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { drain, type Steps } from './steps'
import { blockShader, blockSize, chartShader, chartSize, marchShader, mirrorSpread, shadeShader } from './cloudscape-field'

// Real clouds, marched through their volume and lit by the sun of the hour. A
// whole sky is far too much for one frame, so it is made a tile at a time: one
// picture of the dome is on show, the next one fades in over it, and a third is
// being drawn. Every picture keeps how far off each cloud is, so between two of
// them the clouds go on drifting, and pass overhead as the car drives under
// them. Changing weather is a change of numbers: the next picture has it.

/** What the clouds of an hour are like. Lengths are metres. */
export type CloudMood = Readonly<{
  base: number, depth: number
  /** How much of the sky they fill, 0 to 1. */
  cover: number
  /** Light lost per metre inside. */
  thick: number
  /** 0: heaps with flat feet. 1: a closed, ragged rain deck. */
  ragged: number
  /** How deep the edges are carved. */
  carved: number
  /** How far the tops lean with the wind. */
  lean: number
  /** Rain below the thickest of it, 0 for none, and how bright it is. */
  rain: number, rainLight: number
}>
/** The light on them, in the units of the picture: 1 is a white wall in the sun. */
export type CloudLight = { sun: T.Vector3, sunlight: T.Color, dome: T.Color, bounce: T.Color }

const period = 4, tileW = 256, tileH = 128
/** Metres up or down for which a picture can still be drawn into another. Beyond it its clouds would tear. */
const climb = 80
const vertexShader = 'void main(){gl_Position=vec4(position,1.);}'

const quad = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new FullScreenQuad(new T.ShaderMaterial({
  glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
}))

/** The noise and the map of the weather are the same for every sky, so they are made once for a card. */
class Ground {
  readonly block = new T.WebGL3DRenderTarget(blockSize, blockSize, blockSize, { depthBuffer: false, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping })
  readonly chart = new T.WebGLRenderTarget(chartSize, chartSize, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping })
  private for?: T.WebGLRenderer
  constructor() {
    this.block.texture.name = 'Cloud noise'
    this.chart.texture.name = 'Weather map'
  }
  make(r: T.WebGLRenderer) {
    if (this.for === r) return
    this.for = r
    const block = quad(blockShader, { slice: { value: 0 } }), chart = quad(chartShader, {})
    aside(r, () => {
      for (let z = 0; z < blockSize; z++) {
        (block.material as T.ShaderMaterial).uniforms.slice.value = z + .5
        // Its smaller copies, once all of it is there: a cloud far away has no use for wool.
        this.block.texture.generateMipmaps = z === blockSize - 1
        r.setRenderTarget(this.block, z)
        block.render(r)
      }
      r.setRenderTarget(this.chart)
      chart.render(r)
    })
    for (const q of [block, chart]) { q.material.dispose(); q.dispose() }
  }
}
export const cloudGround = new Ground()

/** Draws into targets of its own and leaves the renderer as it was, also in the middle of a frame of two lenses. */
export function aside(r: T.WebGLRenderer, draw: () => void) {
  const target = r.getRenderTarget(), clear = r.autoClear, { shadowMap, info } = r, live = shadowMap.autoUpdate, needs = shadowMap.needsUpdate, reset = info.autoReset
  r.autoClear = shadowMap.autoUpdate = shadowMap.needsUpdate = info.autoReset = false
  try { draw() } finally {
    r.setRenderTarget(target)
    r.autoClear = clear
    shadowMap.autoUpdate = live
    shadowMap.needsUpdate = needs
    info.autoReset = reset
  }
}

/** sunk: metres it is shown lower than it was made, for a lens that has jumped down from there. */
type Plate = { target: T.WebGLRenderTarget, eye: T.Vector3, age: number, sunk: number }

export class Cloudscape {
  /** What the sky's own shader reads. Shared by reference: they never change place. */
  readonly seen: {
    cloudA: T.IUniform<T.Texture | null>, cloudB: T.IUniform<T.Texture | null>, awayA: T.IUniform<T.Texture | null>, awayB: T.IUniform<T.Texture | null>
    /** From the lens of now to the lens and the clouds of a picture. */
    moveA: T.IUniform<T.Vector3>, moveB: T.IUniform<T.Vector3>
    /** 0: all of the first picture. 1: all of the second. */
    turn: T.IUniform<number>
    /** 0 until there is anything to see. */
    clouded: T.IUniform<number>
    domeSize: T.IUniform<number>, block: T.IUniform<T.Texture>
  }
  /** What the ground reads of them (cloud-deck.ts). */
  readonly cast: { shade: T.IUniform<T.Texture>, drift: T.IUniform<T.Vector3> }
  private readonly plates: Plate[] = []
  private readonly shade: T.WebGLRenderTarget
  private readonly field: Record<'block' | 'chart' | 'deck' | 'mood' | 'drift', T.IUniform>
  private readonly march: FullScreenQuad
  private readonly shadow: FullScreenQuad
  private readonly now: { eye: T.IUniform<T.Vector3>, sun: T.IUniform<T.Vector3>, sunlight: T.IUniform<T.Color>, dome: T.IUniform<T.Color>, bounce: T.IUniform<T.Color>, fall: T.IUniform<T.Vector4> }
  private readonly key = { value: new T.Vector3(0, 1, 0) }
  private readonly tiles: [number, number][] = []
  private renderer?: T.WebGLRenderer
  private started = 0
  private done = 0
  private readonly last = new T.Vector3()
  /** The place of the clouds and of the lens differ by this after a jump of the lens: the sky never jumps with it. */
  private readonly offset = new T.Vector3()
  private readonly at = new T.Vector3()
  private shadowRow = 0
  private wanted?: CloudMood
  /** The light a picture was begun with: all its tiles agree. */
  private readonly lit: CloudLight = { sun: new T.Vector3(), sunlight: new T.Color(), dome: new T.Color(), bounce: new T.Color() }
  /** Whether there is something to show. */
  ready = false

  constructor(public mood: CloudMood, readonly light: CloudLight, key: T.Vector3, readonly wind: T.Vector2, readonly size = 2048, readonly shadeSize = 2048) {
    this.key.value.copy(key)
    this.field = { block: { value: cloudGround.block.texture }, chart: { value: cloudGround.chart.texture }, deck: { value: new T.Vector4() }, mood: { value: new T.Vector4() }, drift: { value: new T.Vector3() } }
    this.now = { eye: { value: new T.Vector3() }, sun: { value: new T.Vector3(0, 1, 0) }, sunlight: { value: new T.Color() }, dome: { value: new T.Color() }, bounce: { value: new T.Color() }, fall: { value: new T.Vector4() } }
    this.march = quad(marchShader, { ...this.field, ...this.now, size: { value: size } })
    this.shadow = quad(shadeShader, { ...this.field, key: this.key, size: { value: shadeSize } })
    this.shade = new T.WebGLRenderTarget(shadeSize, shadeSize, { depthBuffer: false, format: T.RedFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping })
    this.shade.texture.name = 'Shadows of the clouds'
    this.seen = { cloudA: { value: null }, cloudB: { value: null }, awayA: { value: null }, awayB: { value: null }, moveA: { value: new T.Vector3() }, moveB: { value: new T.Vector3() },
      turn: { value: 0 }, clouded: { value: 0 }, domeSize: { value: size }, block: this.field.block }
    this.cast = { shade: { value: this.shade.texture }, drift: { value: new T.Vector3() } }
    // Only the round of the mirror ball is ever looked at.
    const middle = size / 2, round = middle * mirrorSpread + 8
    for (let y = 0; y < size; y += tileH) for (let x = 0; x < size; x += tileW) {
      const nx = Math.max(x, Math.min(middle, x + tileW)) - middle, ny = Math.max(y, Math.min(middle, y + tileH)) - middle
      if (nx * nx + ny * ny < round * round) this.tiles.push([x, y])
    }
  }

  private drift(age: number, out: T.Vector3) { return out.set(-this.wind.x * age, 0, -this.wind.y * age) }
  private aimField(age: number) {
    const m = this.mood
    this.field.deck.value.set(m.base, m.depth, m.cover, m.thick)
    this.field.mood.value.set(m.ragged, m.carved, m.lean, 0)
    this.drift(age, this.field.drift.value)
  }

  private open() {
    while (this.plates.length < 3) {
      const target = new T.WebGLRenderTarget(this.size, this.size, { count: 2, type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter })
      target.textures[0].name = 'Clouds of the dome'
      const [, away] = target.textures
      away.name = 'How far the clouds are'
      away.format = T.RedFormat
      this.plates.push({ target, eye: new T.Vector3(), age: 0, sunk: 0 })
    }
  }

  /** Makes the first two pictures whole, behind the loading screen, for a lens at eye. */
  prepare(r: T.WebGLRenderer, eye: T.Vector3, age: number) { drain(this.prepareSteps(r, eye, age)) }
  /** The same a few tiles at a time, for a menu that is on the screen. */
  *prepareSteps(r: T.WebGLRenderer, lens: T.Vector3, age: number): Steps<void> {
    const eye = lens.clone()
    this.renderer = r
    cloudGround.make(r)
    yield
    this.open()
    aside(r, () => {
      for (const target of [this.shade, ...this.plates.map(plate => plate.target)]) {
        target.scissorTest = false
        r.setRenderTarget(target)
        r.clear(true, false, false)
      }
      this.offset.setScalar(0)
      this.last.copy(eye)
      // A lens that turns out to stand far from here has jumped, as after any cut: it never looks past the edge of these pictures.
      this.was.copy(eye)
      this.shadowRow = 0
      this.castShadow(r, this.shadeSize)
    })
    for (const [i, plate] of this.plates.slice(0, 2).entries()) {
      yield
      this.begin(plate, eye, age + i * period)
      for (let k = 0; k < this.tiles.length; k += 16) {
        aside(r, () => { for (let j = k; j < Math.min(k + 16, this.tiles.length); j++) this.tile(r, plate, j) })
        yield
      }
    }
    this.started = age
    this.next(eye)
    this.show()
    this.place(eye, age)
    this.ready = true
    this.seen.clouded.value = 1
  }

  private begin(plate: Plate, eye: T.Vector3, age: number) {
    plate.eye.copy(eye)
    plate.age = age
    plate.sunk = 0
    this.done = 0
    if (this.wanted) this.mood = this.wanted
    this.wanted = undefined
    for (const key of ['sun', 'sunlight', 'dome', 'bounce'] as const) this.lit[key].copy(this.light[key] as T.Color & T.Vector3)
  }
  private next(eye: T.Vector3) {
    // Where the lens will about be when this one is on show.
    this.begin(this.plates[2], this.at.copy(eye).sub(this.last).setY(0).clampLength(0, 260).multiplyScalar(1.4).add(eye), this.started + 2 * period)
    this.last.copy(eye)
  }
  private tile(r: T.WebGLRenderer, plate: Plate, k: number) {
    const [x, y] = this.tiles[k], { target } = plate, { lit: light, now, mood } = this
    this.aimField(plate.age)
    now.eye.value.copy(plate.eye)
    now.sun.value.copy(light.sun)
    now.sunlight.value.copy(light.sunlight)
    now.dome.value.copy(light.dome)
    now.bounce.value.copy(light.bounce)
    now.fall.value.set(mood.rain, .55, .22, mood.rainLight)
    target.scissorTest = true
    target.scissor.set(x, y, tileW, tileH)
    for (const t of target.textures) t.generateMipmaps = k === this.tiles.length - 1
    r.setRenderTarget(target)
    this.march.render(r)
  }
  private castShadow(r: T.WebGLRenderer, rows: number) {
    if (this.shadowRow >= this.shadeSize) return
    this.aimField(0)
    this.shade.scissorTest = true
    this.shade.scissor.set(0, this.shadowRow, this.shadeSize, rows)
    this.shadowRow += rows
    r.setRenderTarget(this.shade)
    this.shadow.render(r)
  }

  /** New weather. It comes in with the next picture. */
  change(mood: CloudMood) { this.wanted = mood }
  /** New weather, at once, with every picture drawn again. */
  become(mood: CloudMood) {
    this.wanted = undefined
    this.mood = mood
  }

  private show() {
    const [a, b] = this.plates, { seen } = this
    seen.cloudA.value = a.target.textures[0]
    seen.awayA.value = a.target.textures[1]
    seen.cloudB.value = b.target.textures[0]
    seen.awayB.value = b.target.textures[1]
  }

  /** Once a frame, with the time of the sky. Draws a little of the next picture. */
  tick(eye: T.Vector3, age: number) {
    const r = this.renderer
    if (!r || !this.ready) return
    this.notice(eye)
    // Whoever begins on the shore under a road that starts on the mountain: the picture for the wrong height is not finished but begun anew.
    if (Math.abs(eye.y - this.plates[2].eye.y) > climb) { this.last.copy(eye).add(this.offset); this.next(this.last.clone()) }
    const plan = Math.ceil(Math.min(1, (age - this.started) / period * 1.06) * this.tiles.length)
    if (this.done < plan || this.shadowRow < this.shadeSize) aside(r, () => {
      // Never more than a few at once, however long the last frame took.
      for (let k = 0; k < 6 && this.done < plan; k++) this.tile(r, this.plates[2], this.done++)
      this.castShadow(r, 32)
    })
    if (age - this.started >= period && this.done >= this.tiles.length) {
      this.plates.push(this.plates.shift()!)
      this.started = Math.max(this.started + period, age - period * .5)
      this.show()
      this.next(this.at.copy(eye).add(this.offset).clone())
    }
  }

  private readonly was = new T.Vector3(NaN)
  // A cut, a restart: the lens is somewhere else, and nobody has seen the clouds travel there. Known before the next
  // picture is begun, or that one would be made for a place kilometres from the clouds it follows.
  private notice(eye: T.Vector3) {
    if (Number.isNaN(this.was.x)) this.was.copy(eye)
    if (this.was.distanceToSquared(eye) > 250 ** 2) {
      this.offset.add(this.was).sub(eye).setY(0)
      // A picture made far above or below keeps its shape until the next one is there.
      for (const plate of this.plates) plate.sunk = Math.abs(plate.eye.y - eye.y) > climb ? plate.eye.y - eye.y : 0
    }
    this.was.copy(eye)
  }
  /** Where this lens looks from. Called for every lens before it draws. */
  place(eye: T.Vector3, age: number) {
    const [a, b] = this.plates, { seen } = this
    this.drift(age, this.cast.drift.value)
    if (!b) return
    this.notice(eye)
    for (const [plate, move] of [[a, seen.moveA], [b, seen.moveB]] as const) {
      move.value.copy(eye).add(this.offset).sub(plate.eye)
      move.value.x -= this.wind.x * (age - plate.age)
      move.value.z -= this.wind.y * (age - plate.age)
      move.value.y = T.MathUtils.clamp(move.value.y + plate.sunk, -climb, climb)
      move.value.clampLength(0, 1600)
    }
    seen.turn.value = Math.min(1, Math.max(0, (age - a.age) / Math.max(.001, b.age - a.age)))
  }

  /** The next start begins with the sky of the first one. */
  rewind() { this.ready = false; this.was.setX(NaN) }

  dispose() {
    this.ready = false
    for (const { target } of this.plates.splice(0)) target.dispose()
    this.shade.dispose()
    for (const q of [this.march, this.shadow]) { q.material.dispose(); q.dispose() }
  }
}

