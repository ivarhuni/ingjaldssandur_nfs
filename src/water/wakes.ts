import { DataTexture, FloatType, LinearFilter, RGFormat, Vector4 } from 'three'
import { wholeFloats } from '../light-formats'

// What swims in Áin leaves its wake in the surface of the river itself. Over one
// stretch, a net of twelve centimetres is worked out on the processor: a body
// heaps the water up before it and leaves a hollow behind it, both run out to the
// sides as a V, and where two of them meet they add up. The net drifts with the
// stream, so the current carries every wake along. The river (river.ts) reads the
// lie of it, how it bends the light, and its foam.

const cell = .125, cols = 208, rows = 112
/** How fast an edge runs over the water, m/s. Slower than a sheep swims, so each draws a V of twenty-three degrees to either side. */
const pace = .82, step = 1 / 60
const none = new DataTexture(new Float32Array(2), 1, 1, RGFormat, FloatType)
none.needsUpdate = true

/** What the river reads: the net, and where it lies (its corner, and one over its breadth and depth; nothing where that is 0). */
export const wakeUniforms = { wakeNet: { value: none as DataTexture }, wakeAt: { value: new Vector4() } }
export const wakeGLSL = /* glsl */ `
  uniform highp sampler2D wakeNet;
  uniform vec4 wakeAt;
  // The slope of the wakes, their foam, and how their crests gather the light on the bed and their hollows scatter it.
  vec4 wakeIn(vec2 p) {
    if (wakeAt.z <= 0.) return vec4(0.);
    vec2 u = (p - wakeAt.xy) * wakeAt.zw, o = abs(u - .5);
    float edge = 1. - smoothstep(.44,.49,max(o.x,o.y));
    if (edge <= 0.) return vec4(0.);
    vec2 k = ${cell.toFixed(4)} * wakeAt.zw, own = textureLod(wakeNet, u, 0.).rg;
    float l = textureLod(wakeNet, u - vec2(k.x,0.), 0.).r, r = textureLod(wakeNet, u + vec2(k.x,0.), 0.).r;
    float a = textureLod(wakeNet, u - vec2(0.,k.y), 0.).r, b = textureLod(wakeNet, u + vec2(0.,k.y), 0.).r;
    return vec4(vec2(r - l,b - a) * ${(.5 / cell).toFixed(2)}, own.g, clamp((4. * own.r - l - r - a - b) * 60.,-.45,.9)) * edge;
  }
`

export class Wakes {
  private readonly height = new Float32Array(cols * rows)
  private readonly speed = new Float32Array(cols * rows)
  private readonly foam = new Float32Array(cols * rows)
  /** 1 where there is water. The banks give a wave back. */
  private readonly open = new Uint8Array(cols * rows)
  private readonly picture = new Float32Array(cols * rows * 2)
  private readonly texture = new DataTexture(this.picture, cols, rows, RGFormat, FloatType, undefined, undefined, undefined, LinearFilter, LinearFilter)
  private readonly x0: number
  private readonly z0: number
  /** How far the net has drifted since it was last moved by a whole cell, metres along x. */
  private drift = 0
  private carry = 0
  private energy = 0

  /** Round a place; the stream runs along x, that many metres a second. */
  constructor(x: number, z: number, private readonly stream: number, wet: (x: number, z: number) => boolean) {
    this.x0 = x - cols * cell / 2; this.z0 = z - rows * cell / 2
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) this.open[j * cols + i] = wet(this.x0 + (i + .5) * cell, this.z0 + (j + .5) * cell) ? 1 : 0
    this.texture.name = 'Áin · wakes'
    this.texture.needsUpdate = true
    if (wholeFloats()) { wakeUniforms.wakeNet.value = this.texture; this.show() }
  }
  private show() { wakeUniforms.wakeAt.value.set(this.x0 + this.drift, this.z0, 1 / (cols * cell), 1 / (rows * cell)) }

  /** A body swims here and heaps the water up before it, about so high. fx, fz is where its nose points. */
  hull(x: number, z: number, fx: number, fz: number, halfLength: number, halfWidth: number, high: number, dt: number) {
    const u = (x - this.x0 - this.drift) / cell - .5, v = (z - this.z0) / cell - .5, r = Math.ceil(halfLength / cell) + 1, { speed, foam, open } = this
    if (u < r + 1 || v < r + 1 || u > cols - r - 2 || v > rows - r - 2) return
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const i = Math.floor(u) + a, j = Math.floor(v) + b, dx = (i - u) * cell, dz = (j - v) * cell
      const along = (dx * fx + dz * fz) / halfLength, across = (dx * -fz + dz * fx) / (halfWidth + .05), q = along * along * along * along + across * across
      const at = j * cols + i
      // A little white where the chest parts the water. Eighty of them make no rapid.
      if (along > .2 && q > .8 && q < 2.2 && foam[at] < .42) foam[at] = Math.min(.42, foam[at] + dt * 2.2 * open[at])
      if (q < 1) speed[at] += along * (1 - q) * 35 * high * dt * open[at]
    }
    this.energy = Math.max(this.energy, high)
  }
  /** Something falls in: a ring runs out, and white water stays for a moment. */
  drop(x: number, z: number, radius: number, much: number) {
    const u = (x - this.x0 - this.drift) / cell - .5, v = (z - this.z0) / cell - .5, r = radius / cell, k = Math.ceil(r * 1.25), { speed, foam, open } = this
    if (u < k + 1 || v < k + 1 || u > cols - k - 2 || v > rows - k - 2) return
    for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) {
      const i = Math.floor(u) + a, j = Math.floor(v) + b, q = Math.hypot(i - u, j - v) / r
      if (q >= 1.25) continue
      const at = j * cols + i
      speed[at] -= much * open[at] * (1 - q * q) * (1 - (q / 1.25) ** 2)
      foam[at] = Math.min(1, foam[at] + .8 * open[at] * (1 - q / 1.25))
    }
    this.energy = Math.max(this.energy, much)
  }

  update(dt: number) {
    if (!this.energy) return
    this.drift += this.stream * dt
    while (Math.abs(this.drift) >= cell) this.shift(Math.sign(this.drift))
    this.carry = Math.min(this.carry + dt, step * 4)
    while (this.carry >= step) { this.carry -= step; this.once() }
    const { picture, height, foam } = this
    for (let at = 0; at < height.length; at++) { picture[2 * at] = height[at]; picture[2 * at + 1] = foam[at] }
    this.texture.needsUpdate = true
    this.show()
  }
  /** The net goes on by one cell. */
  private shift(way: number) {
    this.drift -= way * cell
    for (const a of [this.height, this.speed, this.foam]) for (let j = 0; j < rows; j++) {
      const o = j * cols
      if (way > 0) { a.copyWithin(o + 1, o, o + cols - 1); a[o] = 0 } else { a.copyWithin(o, o + 1, o + cols); a[o + cols - 1] = 0 }
    }
  }
  private once() {
    const { height: h, speed: s, foam, open } = this, push = (pace / cell) ** 2 * step
    for (let j = 1; j < rows - 1; j++) for (let at = j * cols + 1, end = at + cols - 2; at < end; at++) {
      if (!open[at]) continue
      const own = h[at], l = at - 1, r = at + 1, a = at - cols, b = at + cols
      const round = (open[l] ? h[l] : own) + (open[r] ? h[r] : own) + (open[a] ? h[a] : own) + (open[b] ? h[b] : own) - 4 * own
      s[at] = (s[at] + round * push) * .9905
    }
    let most = 0
    for (let at = 0; at < h.length; at++) {
      const v = h[at] = Math.min(.3, Math.max(-.3, (h[at] + s[at] * step) * .9975)), w = Math.abs(v)
      foam[at] *= .984
      if (w > most) most = w
      if (foam[at] * .02 > most) most = foam[at] * .02
    }
    // Quiet at both ends, so that nothing comes back from them.
    for (let j = 0; j < rows; j++) for (let e = 0; e < 5; e++) for (const at of [j * cols + e, j * cols + cols - 1 - e]) { s[at] *= .4 + .12 * e; h[at] *= .4 + .12 * e }
    this.energy = most > 4e-4 ? most : 0
    if (!this.energy) { h.fill(0); s.fill(0); foam.fill(0) }
  }
  /** How high the water stands over its level. */
  at(x: number, z: number) {
    const i = Math.round((x - this.x0 - this.drift) / cell - .5), j = Math.round((z - this.z0) / cell - .5)
    return i < 0 || j < 0 || i >= cols || j >= rows ? 0 : this.height[j * cols + i]
  }
  dispose() {
    if (wakeUniforms.wakeNet.value === this.texture) { wakeUniforms.wakeNet.value = none; wakeUniforms.wakeAt.value.set(0, 0, 0, 0) }
    this.texture.dispose()
  }
}
