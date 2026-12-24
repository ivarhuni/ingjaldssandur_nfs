import * as T from 'three'

// What touches a coat: a jet from a nozzle, or a pad pressed against the surface. Both are
// one matrix that turns a place at rest into the brush's own measures: inside where x and y
// (after the division by w) lie between -1 and 1. The graphics chip and the processor use the
// same sum, so what is counted is what is seen.

/** Dirt layers of a coat, one number each. */
export type Four = readonly [number, number, number, number]
export interface Brush {
  /** Where it is, and where it was a frame ago: everything between is touched too. */
  now: T.Matrix4
  was: T.Matrix4
  /** w 1: the place it blows from. w 0: the way it presses. Faces turned away stay as they are. */
  from: T.Vector4
  /** 2 is round, 8 is a box with soft corners. */
  round: number
  /** 0 soft from the middle, .9 with an edge. */
  hard: number
  /** Metres a jet carries. */
  far: number
}
export const newBrush = (): Brush => ({ now: new T.Matrix4(), was: new T.Matrix4(), from: new T.Vector4(), round: 2, hard: .4, far: 1e6 })

const view = new T.Matrix4(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3()
/** A jet from eye along way (a unit vector). wide and tall are how far it spreads for each metre, seen with up. */
export function jet(b: Brush, eye: T.Vector3, way: T.Vector3, up: T.Vector3, wide: number, tall: number, far: number) {
  b.was.copy(b.now)
  x.crossVectors(way, up).normalize()
  y.crossVectors(x, way)
  // Rows: across, up, nothing, along.
  b.now.set(x.x / wide, x.y / wide, x.z / wide, -x.dot(eye) / wide, y.x / tall, y.y / tall, y.z / tall, -y.dot(eye) / tall, 0, 0, 0, 0, way.x, way.y, way.z, -way.dot(eye))
  b.from.set(eye.x, eye.y, eye.z, 1)
  b.far = far
  return b
}
/** A pad at a place, pressed against a face that looks along normal. Half its width along up's side, half its height along up, and how deep it reaches. */
export function pad(b: Brush, at: T.Vector3, normal: T.Vector3, up: T.Vector3, wide: number, tall: number, deep = .25) {
  b.was.copy(b.now)
  x.crossVectors(up, normal).normalize()
  y.crossVectors(normal, x)
  z.copy(normal)
  b.now.set(x.x / wide, x.y / wide, x.z / wide, -x.dot(at) / wide, y.x / tall, y.y / tall, y.z / tall, -y.dot(at) / tall, z.x / deep, z.y / deep, z.z / deep, -z.dot(at) / deep, 0, 0, 0, 1)
  b.from.set(-normal.x, -normal.y, -normal.z, 0)
  b.far = 1e6
  return b
}
/** Everything within r of a place, on all sides. */
export function ball(b: Brush, at: T.Vector3, r: number) {
  const s = 1 / r
  b.now.set(s, 0, 0, -at.x * s, 0, s, 0, -at.y * s, 0, 0, s, -at.z * s, 0, 0, 0, 1)
  b.was.copy(b.now)
  b.from.set(at.x, at.y, at.z, 2)
  b.round = 2; b.hard = .5; b.far = 1e6
  return b
}
/** Put down again somewhere else: nothing between the two places is touched. */
export function lift(b: Brush) { b.was.copy(b.now); return b }
/** The same brush for something that has moved: rest is the world's place at rest on it. */
export function onto(b: Brush, toWorld: T.Matrix4, toRest: T.Matrix4, out: Brush) {
  out.now.multiplyMatrices(b.now, toWorld)
  out.was.multiplyMatrices(b.was, toWorld)
  view.copy(toRest)
  if (b.from.w) { x.set(b.from.x, b.from.y, b.from.z).applyMatrix4(view); out.from.set(x.x, x.y, x.z, b.from.w) }
  else { x.set(b.from.x, b.from.y, b.from.z).transformDirection(view); out.from.set(x.x, x.y, x.z, 0) }
  out.round = b.round; out.hard = b.hard; out.far = b.far
  return out
}

/** Whether a brush can touch anything within r of a place, on its whole way from was to now. */
export function reaches({ now, was, far }: Brush, x: number, y: number, z: number, r: number) {
  for (const { elements: m } of [now, was]) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15], lw = Math.hypot(m[3], m[7], m[11]) * r
    if (w + lw <= 0 || w - lw > far) continue
    const edge = Math.max(w, 0) + lw
    if (Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) - Math.hypot(m[0], m[4], m[8]) * r > edge) continue
    if (Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) - Math.hypot(m[1], m[5], m[9]) * r > edge) continue
    if (Math.abs(m[2] * x + m[6] * y + m[10] * z + m[14]) - Math.hypot(m[2], m[6], m[10]) * r > edge) continue
    return true
  }
  return false
}

const steps = 6
const step3 = (a: number, b: number, v: number) => { const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a); return t * t * (3 - 2 * t) }
/** How much of the brush a place gets, 0 to 1, over the whole way from was to now. */
export function touch(b: Brush, px: number, py: number, pz: number, nx: number, ny: number, nz: number) {
  const f = b.from
  let dx = f.x, dy = f.y, dz = f.z
  if (f.w) { dx = px - dx; dy = py - dy; dz = pz - dz }
  const long = Math.hypot(dx, dy, dz) || 1, facing = f.w > 1.5 ? 1 : step3(.02, .38, -(nx * dx + ny * dy + nz * dz) / long)
  if (!facing) return 0
  const m = b.now.elements, n = b.was.elements
  let sum = 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 1) / steps, s = 1 - t
    const row = (k: number) => (m[k] * t + n[k] * s) * px + (m[k + 4] * t + n[k + 4] * s) * py + (m[k + 8] * t + n[k + 8] * s) * pz + m[k + 12] * t + n[k + 12] * s
    const w = row(3)
    if (w <= .02 || w > b.far) continue
    const u = Math.abs(row(0) / w), v = Math.abs(row(1) / w), d = Math.abs(row(2) / w)
    if (u > 1 || v > 1 || d > 1) continue
    const r = b.round === 2 ? Math.hypot(u, v) : (u ** b.round + v ** b.round) ** (1 / b.round)
    sum += (1 - step3(b.hard, 1, r)) * (1 - step3(.8, 1, d)) * (1 - step3(.8 * b.far, b.far, w))
  }
  return sum / steps * facing
}
export const touchGLSL = /* glsl */`
  uniform mat4 brushNow, brushWas;
  uniform vec4 brushFrom;
  uniform vec3 brushHow; // round, hard, far
  float touched(vec3 p, vec3 n) {
    vec3 way = brushFrom.w > .5 ? p - brushFrom.xyz : brushFrom.xyz;
    float facing = brushFrom.w > 1.5 ? 1. : smoothstep(.02,.38,-dot(n,normalize(way)));
    if (facing <= 0.) return 0.;
    vec4 a = brushNow*vec4(p,1.), b = brushWas*vec4(p,1.);
    float sum = 0.;
    for (int i = 0; i < ${steps}; i++) {
      vec4 q = mix(b,a,float(i + 1)/${steps}.);
      if (q.w <= .02 || q.w > brushHow.z) continue;
      vec3 u = abs(q.xyz/q.w);
      if (max(u.x,max(u.y,u.z)) > 1.) continue;
      float r = pow(pow(u.x + 1e-5,brushHow.x) + pow(u.y + 1e-5,brushHow.x),1./brushHow.x);
      sum += (1. - smoothstep(brushHow.y,1.,r))*(1. - smoothstep(.8,1.,u.z))*(1. - smoothstep(.8*brushHow.z,brushHow.z,q.w));
    }
    return sum/${steps}.*facing;
  }
`
