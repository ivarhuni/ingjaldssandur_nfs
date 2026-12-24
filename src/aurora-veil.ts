import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { across, deep, flowShader, flowSize, floors, gatherShader, halveShader, lean, mapShader, tall, taps, weights } from './aurora-field'
import { AuroraMood } from './aurora-mood'
import { aside } from './cloudscape'

// Draws the aurora: a flow that carries the curtains (some steps a second), the
// map of their footprints, and the picture the sky, the sea and the paint read.
// The picture is cut in eight sectors of the compass. Those somebody looks at
// are new in every frame, the rest take turns.

const vertexShader = 'void main(){gl_Position=vec4(position,1.);}'
const quad = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new FullScreenQuad(new T.ShaderMaterial({
  glslVersion: T.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
}))
const picture = (width: number, height: number, name: string, round = false) => {
  const t = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: round ? T.RepeatWrapping : T.ClampToEdgeWrapping })
  t.texture.name = name
  return t
}
/** Chance in four colours, the same for every sky. */
function dice() {
  const data = new Uint8Array(256 * 256 * 4)
  let s = 0x2f6e2b1
  for (let i = 0; i < data.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; data[i] = s >>> 24 }
  const t = new T.DataTexture(data, 256, 256)
  t.name = 'Chance'
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

const beatOfFlow = 1 / 15, home = 8
export const sectors = 8
/** The most sectors one frame draws. */
const most = 5

export class AuroraVeil {
  private readonly flows = [picture(flowSize, flowSize, 'Flow of the aurora'), picture(flowSize, flowSize, 'Flow of the aurora, later')]
  private readonly map = picture(across, deep, 'Where the aurora stands', true)
  private readonly halves = floors.map(rows => picture(across, rows, 'Where the aurora stands, ' + rows, true))
  private readonly sky = picture(across, tall, 'Aurora', true)
  /** What the sky reads, by veilAt(direction). */
  readonly seen: T.IUniform<T.Texture> = { value: this.sky.texture }
  private readonly dice = dice()
  private readonly was: T.IUniform<T.Texture> = { value: this.flows[1].texture }
  private readonly flow: FullScreenQuad
  private readonly stand: FullScreenQuad
  private readonly halve: readonly FullScreenQuad[]
  private readonly gather: FullScreenQuad
  private readonly passes: readonly (readonly [T.WebGLRenderTarget, FullScreenQuad])[]
  private readonly u: Record<'flowA' | 'flowB' | 'between' | 'boil' | 'curl' | 'quick' | 'high' | 'crown' | 'rays', T.IUniform>
  private left = 0
  /** Frames since a sector was drawn, and who asked for it since. */
  private readonly old = new Uint16Array(sectors).fill(99)
  private readonly wanted = new Uint8Array(sectors)

  constructor(readonly mood: AuroraMood) {
    this.flow = quad(flowShader, { was: this.was, dt: { value: beatOfFlow }, home: { value: Math.exp(-beatOfFlow / home) }, waves: { value: mood.waves } })
    this.u = { flowA: { value: null }, flowB: { value: null }, between: { value: 0 }, boil: { value: 0 }, curl: { value: 0 }, quick: { value: 0 }, high: { value: 0 }, crown: { value: 0 }, rays: { value: 0 } }
    this.stand = quad(mapShader, { ...this.u, dice: { value: this.dice }, sway: { value: mood.sway }, arcs: { value: mood.arcs }, pulse: { value: mood.pulse } })
    const kernel: T.Vector4[] = []
    for (const [log, floor, ...lights] of weights()) {
      kernel.push(new T.Vector4(log, floor, 0, 0))
      for (let c = 0; c < 3; c++) kernel.push(new T.Vector4(lights[0][c], lights[1][c], lights[2][c], lights[3][c]))
    }
    if (kernel.length !== taps * 4) throw Error('Unexpected heights of the aurora')
    this.halve = this.halves.map((_, i) => quad(halveShader, { map: { value: (i ? this.halves[i - 1] : this.map).texture } }))
    this.gather = quad(gatherShader, { ...Object.fromEntries(this.halves.map((t, i) => ['map' + i, { value: t.texture }])), kernel: { value: kernel } })
    this.passes = [[this.map, this.stand], ...this.halves.map((t, i) => [t, this.halve[i]] as const), [this.sky, this.gather]]
  }

  private carry(r: T.WebGLRenderer) {
    const [older, newer] = this.flows
    this.was.value = newer.texture
    r.setRenderTarget(older)
    this.flow.render(r)
    this.flows.reverse()
  }
  private aim() {
    const { u, mood } = this
    u.flowA.value = this.flows[0].texture
    u.flowB.value = this.flows[1].texture
    u.between.value = this.left / beatOfFlow
    u.boil.value = mood.boil
    u.curl.value = .018 + .030 * Math.min(1.6, mood.flow)
    u.quick.value = mood.quick
    u.high.value = mood.high
    u.crown.value = mood.crown
    u.rays.value = mood.rays
  }
  private draw(r: T.WebGLRenderer, from: number, count: number) {
    for (const [target, pass] of this.passes) {
      target.scissorTest = count < sectors
      target.scissor.set(from * across / sectors, 0, count * across / sectors, target.height)
      r.setRenderTarget(target)
      pass.render(r)
    }
    for (let i = from; i < from + count; i++) { this.old[i] = 0; this.wanted[i] = 0 }
  }

  /** The night from its beginning, behind the loading screen: the flow has been running for a while. */
  begin(r: T.WebGLRenderer) {
    aside(r, () => {
      for (const target of this.flows) { r.setRenderTarget(target); r.clear(true, false, false) }
      for (let i = 0; i < 150; i++) this.carry(r)
      this.left = 0
      this.aim()
      this.draw(r, 0, sectors)
    })
  }
  /** Once a frame. */
  turn(r: T.WebGLRenderer, dt: number) {
    this.mood.step(dt)
    this.left += dt
    const steps = Math.min(2, Math.floor(this.left / beatOfFlow))
    if (this.left >= beatOfFlow) this.left %= beatOfFlow
    for (let i = 0; i < sectors; i++) this.old[i]++
    aside(r, () => {
      for (let i = 0; i < steps; i++) this.carry(r)
      this.aim()
      const plan = this.plan()
      for (let i = 0; i < sectors; i++) {
        if (!plan[i]) continue
        let n = 1
        while (i + n < sectors && plan[i + n]) n++
        this.draw(r, i, n)
        i += n
      }
    })
  }
  private readonly planned = new Uint8Array(sectors)
  private plan() {
    const { planned, old, wanted } = this
    planned.fill(0)
    for (let n = 0; n < most; n++) {
      let best = -1, need = 0
      for (let i = 0; i < sectors; i++) if (!planned[i]) {
        // One of those nobody sees keeps its turn, for the sea and the light on the land.
        const now = (wanted[i] ? 100 : n ? 0 : 24) * old[i] + old[i]
        if (now > need) { need = now; best = i }
      }
      if (best < 0 || (!wanted[best] && n > 1)) break
      planned[best] = 1
    }
    return planned
  }

  private readonly ray = new T.Vector3()
  /** A lens looks at the sky: the sectors it sees will be fresh next time. */
  look(camera: T.Camera) {
    for (let y = -1; y <= 1; y += .5) for (let x = -1; x <= 1.01; x += .25) {
      const d = this.ray.set(x, y, .5).applyMatrix4(camera.projectionMatrixInverse).transformDirection(camera.matrixWorld)
      if (d.y < -.02) continue
      const up = Math.max(d.y, 1e-3), a = Math.atan2(d.x / up - lean[0], -(d.z / up - lean[1])) / (2 * Math.PI)
      for (const side of [-.018, .018]) this.wanted[Math.floor((a + side + 2) % 1 * sectors)] = 1
    }
  }
  dispose() {
    for (const t of [...this.flows, this.map, ...this.halves, this.sky]) t.dispose()
    this.dice.dispose()
    for (const q of [this.flow, this.stand, ...this.halve, this.gather]) { q.material.dispose(); q.dispose() }
  }
}
