import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { veilGLSL } from './aurora-field'
import { aside } from './cloudscape'
import { auroraSlot, lampNumber, setLamp } from './lamp-light'

// What the curtains give to the land. The picture of the sky is looked at
// through 128 small windows of equal size, the card hands those few numbers
// back some frames later without anybody waiting, and what comes of them is the
// light on a surface by where it faces: a slope that looks at the bright side
// of the sky is green, the other one stays blue. Every material that knows
// lamps knows this too (lamp-light.ts).

const round = 16, up = 8, range = 6
const windows = /* glsl */`
  layout(location=0) out vec4 light;
  uniform sampler2D veil;
  ${veilGLSL}
  void main() {
    vec3 sum = vec3(0.);
    for (int y=0;y<4;y++) for (int x=0;x<4;x++) {
      vec2 q = floor(gl_FragCoord.xy) + (vec2(x,y) + .5)/4.;
      float a = q.x*${(2 * Math.PI / round).toFixed(8)}, h = q.y/${up.toFixed(1)}, r = sqrt(1. - h*h);
      vec3 d = vec3(sin(a)*r,h,-cos(a)*r);
      sum += textureLod(veil,veilAt(d),0.).rgb*veilPath(h);
    }
    light = vec4(sqrt(sum/${(16 * range).toFixed(1)}),1.);
  }
`

const pale = .42, silver = [.62, 1.02, 1.30] as const
/** Eyes in the dark see little colour: so much of it is only silver to them. */
function paled(light: Float32Array, much: number) {
  for (let i = 0; i < 4; i++) {
    const grey = .2126 * light[i] + .7152 * light[i + 4] + .0722 * light[i + 8]
    for (let c = 0; c < 3; c++) light[c * 4 + i] += (grey * silver[c] - light[c * 4 + i]) * much
  }
  return light
}
/** Light on a surface from light that comes in from all sides: for each colour the direction, then what every side gets. */
export function gatherLight(windowsOf: ArrayLike<number>, out = new Float32Array(12)) {
  out.fill(0)
  const share = 2 * Math.PI / (round * up)
  for (let y = 0; y < up; y++) for (let x = 0; x < round; x++) {
    const h = (y + .5) / up, r = Math.sqrt(1 - h * h), a = (x + .5) / round * 2 * Math.PI, at = (y * round + x) * 4
    for (let c = 0; c < 3; c++) {
      const light = (windowsOf[at + c] / 255) ** 2 * range * share
      out[c * 4] += light * Math.sin(a) * r * .5
      out[c * 4 + 1] += light * h * .5
      out[c * 4 + 2] -= light * Math.cos(a) * r * .5
      out[c * 4 + 3] += light * .25
    }
  }
  // Snow under green curtains is white and blue with a green breath.
  return paled(out, pale)
}

/** Nobody asks for more light than this: the land stays a night. */
const gain = 1
export class AuroraLight {
  private readonly target = new T.WebGLRenderTarget(round, up, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
  private readonly quad: FullScreenQuad
  private readonly bytes = new Uint8Array(round * up * 4)
  private readonly aim = new Float32Array(12)
  private readonly now = new Float32Array(12)
  private waiting = false
  private rest = 0
  private gone = false
  constructor(veil: T.IUniform<T.Texture>) {
    this.quad = new FullScreenQuad(new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'void main(){gl_Position=vec4(position,1.);}', fragmentShader: windows, uniforms: { veil },
      depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending }))
  }
  /** The first look, behind the loading screen: here the card may keep us waiting. */
  begin(r: T.WebGLRenderer) {
    aside(r, () => { r.setRenderTarget(this.target); this.quad.render(r) })
    r.readRenderTargetPixels(this.target, 0, 0, round, up, this.bytes)
    this.now.set(gatherLight(this.bytes, this.aim))
  }
  look(r: T.WebGLRenderer) {
    if (this.waiting || this.rest-- > 0) return
    this.rest = 3
    this.waiting = true
    aside(r, () => { r.setRenderTarget(this.target); this.quad.render(r) })
    r.readRenderTargetPixelsAsync(this.target, 0, 0, round, up, this.bytes).then(() => {
      this.waiting = false
      if (!this.gone) gatherLight(this.bytes, this.aim)
    }, () => { this.rest = 600; this.waiting = false })
  }
  /** Lays it on the land: how bright the curtains are now, and the waves of light that run over the valley. */
  give(dt: number, bright: number, run: number, waves: number) {
    const near = 1 - Math.exp(-dt / .12)
    for (let i = 0; i < 12; i++) this.now[i] += (this.aim[i] - this.now[i]) * near
    layLight(this.now, bright * gain, run, waves)
  }
  dispose() { this.gone = true; this.target.dispose(); this.quad.material.dispose(); this.quad.dispose() }
}

/** The curtains stand in the north, as most nights: for skies that nobody can look at from here (Low and Medium, tests). */
export const plainLight = new Float32Array([0, .010, -.012, .010, .002, .072, -.085, .070, 0, .034, -.030, .034])
/** The same over snow, which shows every colour that falls on it: as much light, and of its green a breath. With all of it the fields were teal. */
export const snowyLight = paled(Float32Array.from(plainLight), .85)
export function layLight(by: ArrayLike<number>, bright: number, run: number, waves: number) {
  for (let c = 0; c < 3; c++) setLamp(auroraSlot + c, by[c * 4] * bright, by[c * 4 + 1] * bright, by[c * 4 + 2] * bright, by[c * 4 + 3] * bright)
  setLamp(auroraSlot + 3, .0052, -.0031, run % (2 * Math.PI * 100), waves)
}
export function noLight() {
  if (lampNumber(auroraSlot + 1, 3)) layLight(new Float32Array(12), 0, 0, 0)
}
