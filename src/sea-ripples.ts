import * as T from 'three'

// The part of the sea that answers. A square of water rolls along with the
// player: whatever presses it down, falls in or shoots through sends out rings
// and wakes that spread, cross, and come back from the shore. It is worked out
// on the processor, so a boat really rides another boat's wake, and handed to
// the picture as it is.

export const rippleCells = 256, rippleCell = .5
/** Metres across. */
export const rippleSize = rippleCells * rippleCell
const n = rippleCells, wrap = n - 1
/** How fast a ring runs, m/s, and the length of one step. */
const pace = 5.4, step = 1 / 60

export class SeaRipples {
  readonly texture: T.DataTexture
  private readonly height = new Float32Array(n * n)
  private readonly speed = new Float32Array(n * n)
  /** 1 where there is water, 0 where the sand stands out of it. */
  private readonly open = new Float32Array(n * n).fill(1)
  private readonly picture = new Float32Array(n * n)
  readonly corner = { x: 0, z: 0 }
  private known = false
  private energy = 0
  private carry = 0

  /** deep tells how deep the water is over a place. */
  constructor(private readonly deep: (x: number, z: number) => number) {
    this.texture = new T.DataTexture(this.picture, n, n, T.RedFormat, T.FloatType, undefined, T.RepeatWrapping, T.RepeatWrapping, T.LinearFilter, T.LinearFilter)
    this.texture.name = 'Sea | rings and wakes'
    this.texture.needsUpdate = true
  }

  private fresh(i: number, j: number) {
    const at = (j & wrap) * n + (i & wrap)
    this.height[at] = this.speed[at] = this.picture[at] = 0
    this.open[at] = this.deep((i + .5) * rippleCell, (j + .5) * rippleCell) > .04 ? 1 : 0
  }

  /** Which rows of the square still have to ask how deep it is there. */
  private readonly stale = new Uint8Array(n)
  /** Reads the bottom for at most so many rows. */
  private sound(rows: number) {
    const { corner, stale } = this
    for (let b = 0; b < n && rows > 0; b++) {
      const j = corner.z + b
      if (!stale[j & wrap]) continue
      stale[j & wrap] = 0
      rows--
      for (let a = 0; a < n; a++) this.fresh(corner.x + a, j)
    }
  }

  /** Keeps the square round this place. With rows it reads only so much of a new square at a time, for a lens still on its way there. */
  follow(x: number, z: number, rows = n) {
    const i = Math.round(x / rippleCell) - n / 2, j = Math.round(z / rippleCell) - n / 2, { corner } = this, dx = i - corner.x, dz = j - corner.z
    if (!this.known || Math.abs(dx) >= n || Math.abs(dz) >= n) {
      this.known = true
      corner.x = i; corner.z = j
      this.stale.fill(1)
      this.sound(rows)
      this.energy = 0
      this.texture.needsUpdate = true
      return
    }
    if (!dx && !dz) { this.sound(rows); return }
    corner.x = i; corner.z = j
    const from = dx > 0 ? i + n - dx : i
    for (let b = 0; b < n; b++) for (let a = 0; a < Math.abs(dx); a++) this.fresh(from + a, j + b)
    const first = dz > 0 ? j + n - dz : j
    for (let b = 0; b < Math.abs(dz); b++) for (let a = 0; a < n; a++) this.fresh(i + a, first + b)
    this.sound(rows)
    if (this.energy) this.texture.needsUpdate = true
  }

  /** Something round pushes the water: metres a second, down when below zero. */
  push(x: number, z: number, radius: number, much: number) {
    const u = x / rippleCell - .5, v = z / rippleCell - .5, r = Math.max(1.2, radius / rippleCell), k = Math.ceil(r), { corner, speed, open } = this
    if (u < corner.x + k || v < corner.z + k || u > corner.x + n - k || v > corner.z + n - k) return
    // What goes down in the middle comes up round it.
    for (let b = -k - 1; b <= k + 1; b++) for (let a = -k - 1; a <= k + 1; a++) {
      const i = Math.floor(u) + a, j = Math.floor(v) + b, q = Math.hypot(i - u, j - v) / r
      if (q >= 1.25) continue
      const at = (j & wrap) * n + (i & wrap)
      speed[at] += much * open[at] * (1 - 1.6 * q * q * .64) * (1 - (q / 1.25) ** 2)
    }
    this.energy = Math.max(this.energy, Math.abs(much))
  }

  /** A hull lies in the water: over its length the surface is held down to this depth. fx, fz is where its bow points. */
  hull(x: number, z: number, fx: number, fz: number, halfLength: number, halfWidth: number, draught: number, dt: number) {
    const r = Math.ceil(Math.hypot(halfLength, halfWidth) / rippleCell) + 1, u = x / rippleCell - .5, v = z / rippleCell - .5, { corner, speed, height, open } = this
    if (u < corner.x + r || v < corner.z + r || u > corner.x + n - r || v > corner.z + n - r) return
    const pull = Math.min(1, dt * 26)
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const i = Math.floor(u) + a, j = Math.floor(v) + b, dx = (i - u) * rippleCell, dz = (j - v) * rippleCell
      const along = (dx * fx + dz * fz) / halfLength, across = (dx * -fz + dz * fx) / (halfWidth * (along > 0 ? 1 - .75 * along * along : 1) + .12)
      const q = along * along * along * along + across * across
      if (q >= 1) continue
      const at = (j & wrap) * n + (i & wrap), want = -draught * (1 - q)
      if (height[at] <= want) continue
      speed[at] += (want - height[at]) * pull * 14 * open[at]
    }
    this.energy = Math.max(this.energy, draught)
  }

  /** Lets the time pass. */
  run(dt: number) {
    if (!this.energy) return
    this.carry = Math.min(this.carry + dt, step * 4)
    let moved = false
    while (this.carry >= step) { this.carry -= step; this.once(); moved = true }
    if (!moved) return
    this.picture.set(this.height)
    this.texture.needsUpdate = true
  }

  private once() {
    const { height: h, speed: s, open } = this, push = (pace / rippleCell) ** 2 * step, keep = .986, { corner } = this
    let most = 0
    for (let j = 0; j < n; j++) {
      const up = (j - 1 & wrap) * n, down = (j + 1 & wrap) * n, row = j * n
      for (let i = 0; i < n; i++) {
        const at = row + i, own = h[at]
        if (!open[at]) continue
        // The shore gives a ring back: a dry neighbour stands as high as the water beside it.
        const l = row + (i - 1 & wrap), r = row + (i + 1 & wrap), a = up + i, b = down + i
        const around = (open[l] ? h[l] : own) + (open[r] ? h[r] : own) + (open[a] ? h[a] : own) + (open[b] ? h[b] : own) - 4 * own
        s[at] = (s[at] + around * push) * keep
      }
    }
    // Quiet edges, so that nothing jumps over the seam of the square.
    const ci = corner.x & wrap, cj = corner.z & wrap
    for (let k = 0; k < n; k++) for (let e = 0; e < 5; e++) {
      const soft = .35 + .13 * e
      for (const at of [(cj + e & wrap) * n + k, (cj + n - 1 - e & wrap) * n + k, k * n + (ci + e & wrap), k * n + (ci + n - 1 - e & wrap)]) { s[at] *= soft; h[at] *= soft }
    }
    for (let at = 0; at < h.length; at++) {
      const v = h[at] = Math.min(1.1, Math.max(-1.1, (h[at] + s[at] * step) * .9985))
      if (v > most) most = v
      else if (-v > most) most = -v
    }
    this.energy = most > .0012 ? most : 0
    if (!this.energy) { h.fill(0); s.fill(0) }
  }

  at(x: number, z: number) {
    if (!this.energy) return 0
    const u = x / rippleCell - .5, v = z / rippleCell - .5, i = Math.floor(u), j = Math.floor(v), { corner, height: h } = this
    if (i < corner.x || j < corner.z || i >= corner.x + wrap || j >= corner.z + wrap) return 0
    const a = u - i, b = v - j, p = (j & wrap) * n, q = (j + 1 & wrap) * n, l = i & wrap, r = i + 1 & wrap
    return (h[p + l] * (1 - a) + h[p + r] * a) * (1 - b) + (h[q + l] * (1 - a) + h[q + r] * a) * b
  }

  reset() {
    this.height.fill(0); this.speed.fill(0); this.picture.fill(0)
    this.energy = this.carry = 0
    this.known = false
    this.texture.needsUpdate = true
  }
  dispose() { this.texture.dispose() }
}

export const seaRipplesGLSL = /* glsl */`
  uniform highp sampler2D seaRings;
  uniform vec3 seaRingAt; // middle of the square, and one over its size
  float seaRing(vec2 p) {
    vec2 o = abs(p - seaRingAt.xy)*seaRingAt.z;
    if (max(o.x,o.y) > .495) return 0.;
    return texture(seaRings,p*seaRingAt.z).r;
  }
  vec2 seaRingSlope(vec2 p) {
    vec2 o = abs(p - seaRingAt.xy)*seaRingAt.z;
    float edge = 1. - smoothstep(.46,.49,max(o.x,o.y));
    if (edge <= 0.) return vec2(0.);
    const float e = ${rippleCell.toFixed(2)};
    vec2 u = p*seaRingAt.z;
    float s = e*seaRingAt.z;
    return vec2(textureLod(seaRings,u + vec2(s,0.),0.).r - textureLod(seaRings,u - vec2(s,0.),0.).r,textureLod(seaRings,u + vec2(0.,s),0.).r - textureLod(seaRings,u - vec2(0.,s),0.).r)/(2.*e)*edge;
  }
`
