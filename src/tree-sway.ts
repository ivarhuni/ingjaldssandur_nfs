import * as T from 'three'

// A car goes through a wood as through a crowd: what stands in its way bends
// aside and lies low until the lens behind it is through as well, then whips
// back up and trembles. So nobody ever sees a crown from the inside.

/** So many trees bend at the same time. */
const most = 16
/** For the shader of the trees (shrubs.ts): where each stands, and how far it leans. */
export const treeSway = { bent: { value: Array.from({ length: most }, () => new T.Vector4()) }, bends: { value: 0 } }
export const swayGLSL = /* glsl */`
  uniform vec4 bent[${most}];
  uniform int bends;
  vec2 swayOf(vec2 root) {
    for (int i=0;i<bends;i++) if (abs(bent[i].x - root.x) + abs(bent[i].y - root.y) < .02) return bent[i].zw;
    return vec2(0.);
  }
  // What the car drives over lies on the ground until the lens is past it.
  float lowOf(vec2 sway) { return 1. - .82*smoothstep(2.4,6.,length(sway)); }
`
export interface Tree { readonly x: number, readonly z: number }
interface Sway extends Tree { /** which way, and how far */ lx: number, lz: number, vx: number, vz: number, tx: number, tz: number, held: boolean }

const { abs, exp, hypot, min } = Math
const smooth = (x: number, a: number, b: number) => { const t = min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** A tree that leans farther than this is run over: it lies flat and small on the ground. */
const aslant = 2.2, flat = 6
/** How far a tree gives way to a car at (x, z) that is seen from the eye: most in its lane, nothing six metres beside it. */
export function gives({ x, z }: Tree, car: Tree, eye: Tree): readonly [number, number] {
  const long = hypot(car.x - eye.x, car.z - eye.z)
  if (long < .5) return [0, 0]
  const fx = (car.x - eye.x) / long, fz = (car.z - eye.z) / long, along = (x - eye.x) * fx + (z - eye.z) * fz, across = (z - eye.z) * fx - (x - eye.x) * fz
  const aside = aslant * (1 - smooth(abs(across), 2.2, 6.2)) * smooth(along, -4, -1) * (1 - smooth(along, long + 2.2, long + 5))
  const under = (1 - smooth(abs(across), 1.7, 3.1)) * smooth(along, -4, -1) * (1 - smooth(along, long, long + 2.4))
  const much = (aside + (flat - aside) * under) * (across < 0 ? -1 : 1)
  return [-fz * much, fx * much]
}

export class TreeSway {
  private readonly all: Sway[] = []
  /** This tree is pushed aside until the next step. */
  hold({ x, z }: Tree, [tx, tz]: readonly [number, number]) {
    let one = this.all.find(s => s.x === x && s.z === z)
    if (!one) {
      if (this.all.length >= most) return
      this.all.push(one = { x, z, lx: 0, lz: 0, vx: 0, vz: 0, tx, tz, held: true })
    }
    one.tx = tx; one.tz = tz; one.held = true
  }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
    for (let k = this.all.length; k--;) {
      const s = this.all[k]
      if (s.held) { const near = 1 - exp(-dt * 12); s.lx += (s.tx - s.lx) * near; s.lz += (s.tz - s.lz) * near; s.vx = s.vz = 0 }
      // As the poles of the valley do: about four swings, each smaller than the last.
      else if (hypot(s.lx, s.lz) > aslant) { const m = hypot(s.lx, s.lz), less = Math.max(aslant - .01, m - 14 * dt) / m; s.lx *= less; s.lz *= less }
      else for (let i = 0; i < n; i++) { s.vx += (-72 * s.lx - 3.4 * s.vx) * h; s.vz += (-72 * s.lz - 3.4 * s.vz) * h; s.lx += s.vx * h; s.lz += s.vz * h }
      if (!s.held && hypot(s.lx, s.lz) + hypot(s.vx, s.vz) < .02) this.all.splice(k, 1)
      if (dt > 0) s.held = false
    }
    const { bent, bends } = treeSway
    bends.value = this.all.length
    this.all.forEach((s, i) => bent.value[i].set(s.x, s.z, s.lx, s.lz))
  }
  dispose() { this.all.length = 0; treeSway.bends.value = 0 }
}
