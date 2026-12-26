import { fastNormals } from '../../fast-normals'
import * as T from 'three'
import { hasMaterial, dressGround, layerOf } from '../../material-library'

// The way of the two lorries, from the yard of Brekka past the farmhouse, along the edge above Áin and round into
// the home field. Laid for one day: eight metres wide, so that two drive side by side, with three humps in it.
// Everything is counted in metres along it (s) and metres to its right.

export interface Hump { /** Its crest. */ readonly s: number, readonly high: number, /** From its foot to its crest. */ readonly long: number, /** And down again. */ readonly down: number }
/** Each larger than the last. The third is a ramp: it ends in the air. */
export const humps: readonly Hump[] = [{ s: 126, high: .55, long: 9, down: 9 }, { s: 268, high: 1.0, long: 11, down: 11 }, { s: 380, high: 1.8, long: 15, down: 3.2 }]
const corners = [[52, -34], [51, -22], [45, -6], [30, 8], [6, 12], [-22, 9], [-46, 7], [-66, 11], [-79, 23], [-78, 36], [-64, 43], [-44, 44], [-14, 50], [12, 63], [31, 88], [46, 116], [59, 146], [72, 176], [90, 197], [112, 200], [129, 186], [136, 162], [138, 134], [141, 106], [146, 80], [150, 56], [151, 34], [151, 14]] as const
export const lane = 2.08, half = 4.3
const soft = (u: number) => { const v = u < 0 ? 0 : u > 1 ? 1 : u; return v * v * (3 - 2 * v) }
/** The third is two ramps: the red one, on the right, lies so much further on. The two leave the ground at the same moment, one ahead of the other. */
export const stagger = 10.4
/** How much a hump lifts the road here. */
export function rise(s: number, right = 0, only?: number) {
  let y = 0
  for (let i = 0; i < 3; i++) {
    if (only !== undefined && only !== i) continue
    const { s: top, high, long, down } = humps[i], d = s - top - (i === 2 ? stagger * Math.min(.5, Math.max(-.5, right * 2)) : 0)
    if (d <= 0 && d > -long) { const u = 1 + d / long; y += high * (i === 2 ? u * u * (1.6 - .6 * u) : soft(u)) }
    else if (d > 0 && d < down) y += high * (1 - soft(d / down))
  }
  return y
}
export interface Place { x: number, y: number, z: number, /** root.rotation.y of something whose nose is at -z. */ yaw: number }

export class Route {
  readonly length: number
  private readonly x: Float64Array
  private readonly z: Float64Array
  private readonly y: Float64Array
  private readonly turn: Float64Array
  constructor(readonly ground: (x: number, z: number) => number) {
    const curve = new T.CatmullRomCurve3(corners.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal'); curve.arcLengthDivisions = 2400
    const n = Math.floor(curve.getLength()); this.length = n
    const x = this.x = new Float64Array(n + 1), z = this.z = new Float64Array(n + 1), turn = this.turn = new Float64Array(n + 1), v = new T.Vector3()
    for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, v); x[i] = v.x; z[i] = v.z }
    // Nobody bends nine metres of lorry round a corner of the pencil.
    for (let pass = 0; pass < 2; pass++) for (const line of [x, z]) { const old = line.slice(); for (let i = 1; i < n; i++) { const wide = Math.min(9, i, n - i); let sum = 0; for (let k = -wide; k <= wide; k++) sum += old[i + k]; line[i] = sum / (2 * wide + 1) } }
    let last = 0
    for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1); let t = Math.atan2(-(x[b] - x[a]), -(z[b] - z[a])); if (i) t += 2 * Math.PI * Math.round((last - t) / 2 / Math.PI); last = turn[i] = t }
    // It lies on the highest of the ground under it, evened out over tens of metres, and never under it.
    const top = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) { let y = -1e9; for (let k = -2; k <= 2; k++) y = Math.max(y, ground(x[i] + Math.cos(turn[i]) * k * 2.2, z[i] - Math.sin(turn[i]) * k * 2.2)); top[i] = y }
    let y = top.slice()
    for (let pass = 0; pass < 3; pass++) {
      const next = new Float64Array(n + 1)
      for (let i = 0; i <= n; i++) { let sum = 0, all = 0; for (let k = -14; k <= 14; k++) { const w = 15 - Math.abs(k), at = y[Math.min(n, Math.max(0, i + k))]; sum += w * at; all += w } next[i] = sum / all }
      y = next
      if (pass < 2) for (let i = 0; i <= n; i++) y[i] = Math.max(y[i], top[i])
    }
    // Where the evening out has left it too low it is lifted, ten metres around.
    const short = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) { let most = 0; for (let k = -10; k <= 10; k++) { const j = Math.min(n, Math.max(0, i + k)); most = Math.max(most, (top[j] - y[j]) * (.5 + .5 * Math.cos(Math.PI * Math.max(0, Math.abs(k) - 3) / 7))) } short[i] = most }
    for (let i = 0; i <= n; i++) y[i] += short[i] + .16
    this.y = y
  }
  private read(of: Float64Array, s: number) { const v = Math.min(this.length - 1e-6, Math.max(0, s)), i = Math.floor(v); return of[i] + (of[i + 1] - of[i]) * (v - i) }
  yaw(s: number) { return this.read(this.turn, s) }
  /** Radians a metre, more than 0 to the left. */
  bend(s: number) { return (this.yaw(s + 3) - this.yaw(s - 3)) / 6 }
  high(s: number, right = 0, hump = true) { return this.read(this.y, s) + (hump ? rise(s, right) : 0) }
  at(s: number, right: number, out: Place, hump = true) {
    const yaw = this.yaw(s), over = s < 0 ? s : s > this.length ? s - this.length : 0
    out.x = this.read(this.x, s) + Math.cos(yaw) * right - Math.sin(yaw) * over
    out.z = this.read(this.z, s) - Math.sin(yaw) * right - Math.cos(yaw) * over
    out.y = this.high(s, right, hump); out.yaw = yaw
    return out
  }
  /** The road under a place that is near s: for what falls on it. */
  under(x: number, z: number, near: number) {
    let best = 1e9, at = near
    for (let i = Math.max(0, Math.floor(near) - 25); i <= Math.min(this.length, near + 25); i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < best) { best = d; at = i } }
    if (Math.sqrt(best) >= half) return this.ground(x, z)
    const yaw = this.turn[at]
    return this.high(at, (x - this.x[at]) * Math.cos(yaw) - (z - this.z[at]) * Math.sin(yaw))
  }
  /** Gravel with two pairs of wheel tracks, and banks that run out into the grass. */
  mesh(rich: 0 | 1 | 2 = 2) {
    // Below High the land is darker and has no blades of grass on it: the banks follow it.
    const turf = rich === 2 ? 'vec3(1.30,.74,.42)' : 'vec3(.34,.42,.44)', stone = rich === 2 ? 'vec3(1.42,1.30,1.12)' : 'vec3(1.02,.94,.82)'
    const rows: [number, number, number][] = [[-half - 1.9, -1, 0], [-half - .7, -.30, .12], [-half, -.02, 1], [-3.1, .03, 1], [-1.05, .03, 1], [-.25, .055, 1], [.25, .055, 1], [1.05, .03, 1], [3.1, .03, 1], [half, -.02, 1], [half + .7, -.30, .12], [half + 1.9, -1, 0]]
    const step = .75, n = Math.floor(this.length / step), wide = rows.length, p = new Float32Array((n + 1) * wide * 3), c = new Float32Array((n + 1) * wide * 4), index: number[] = [], q: Place = { x: 0, y: 0, z: 0, yaw: 0 }
    for (let i = 0; i <= n; i++) for (let j = 0; j < wide; j++) {
      const s = i * step, [right, drop, bare] = rows[j], k = i * wide + j, edge = Math.abs(right) > half + 1, wig = Math.abs(right) >= half ? .35 * Math.sin(s * .7 + j) + .25 * Math.sin(s * 1.9 + j * 2) : 0
      this.at(s, right + Math.sign(right) * wig, q)
      const lift = rise(s, right), out = Math.sign(right) * lift * .35
      if (edge) { this.at(s, right + out + Math.sign(right) * wig, q) }
      const land = this.ground(q.x, q.z)
      p[k * 3] = q.x; p[k * 3 + 1] = edge ? land - .10 : Math.max(q.y + drop, land + .03); p[k * 3 + 2] = q.z
      const tone = .92 + .06 * Math.sin(s * .37 + j) + .04 * Math.sin(s * 1.3)
      c.set([tone, tone, tone, bare], k * 4)
      if (i && j) { const a = k, b = k - wide; index.push(b - 1, b, a, b - 1, a, a - 1) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 4)); g.setIndex(index); fastNormals(g)
    // A lane with nothing painted: wet gravel, darker and firmer where the wheels go, with grass in its banks.
    const at = new Float32Array((n + 1) * wide * 2)
    for (let i = 0; i <= n; i++) for (let j = 0; j < wide; j++) { at[(i * wide + j) * 2] = rows[j][0]; at[(i * wide + j) * 2 + 1] = i * step }
    g.setAttribute('uv', new T.BufferAttribute(at, 2))
    const m = new T.MeshStandardMaterial({ name: 'Moka · the way', color: hasMaterial('gravel-hard') ? 0xffffff : 0x8d8170, vertexColors: true, roughness: .95 })
    Object.assign((m as T.MeshStandardMaterial & { defines: Record<string, string> }).defines, { USE_UV: '' })
    if (hasMaterial('gravel-hard')) dressGround(m, 'gravel-hard', { code: `
      float off = abs(vUv.x), tyre = min(abs(off - 1.05),abs(off - 3.1));
      float rut = 1. - smoothstep(.28,.62,tyre + .10*sin(vUv.y*.31 + vUv.x));
      g = ground(${layerOf('gravel-hard')}, at.xz, dx.xz, dy.xz);
      g.colour *= ${stone};
      Ground mud = ground(${layerOf('mud')}, at.xz, dx.xz, dy.xz); mud.colour = mix(g.colour*vec3(.62,.58,.52),mud.colour*vec3(2.1,1.95,1.7) + .02,.45); mud.rough = .66;
      g = groundMix(g, mud, rut*(.30 + .22*sin(vUv.y*.21 + vUv.x)*sin(vUv.y*.083)), .12);
      Ground sod = ground(${layerOf('turf')}, at.xz, dx.xz, dy.xz); sod.colour *= ${turf}*(.8 + .3*sin(at.x*.7 + 1.3*sin(at.z*.5)));${rich === 2 ? `sod.colour = mix(sod.colour,sod.colour*vec3(1.45,1.12,.8),smoothstep(.1,.9,sin(at.x*.43 + 2.1*sin(at.z*.31))*sin(at.z*.57 + 1.2*sin(at.x*.9))));` : `sod.colour *= .62 + .75*smoothstep(-.6,.8,sin(at.x*.9 + 2.3*sin(at.z*.47))*sin(at.z*.8 + 1.9*sin(at.x*.63)) + .5*sin(at.x*3.1 + at.z*1.7 + 2.*sin(at.z*2.3)));`}
      g = groundMix(g, sod, .55*(1. - smoothstep(.10,.42,off + .2*sin(vUv.y*2.3)*sin(vUv.y*.9))), .16);
      g = groundMix(g, sod, smoothstep(4.15,4.9,off + .35*sin(vUv.y*1.7)*sin(vUv.y*.6)), .08);
      up = groundNormal(up, vec3(1.,0.,0.), vec3(0.,0.,1.), g.slope);` })
    const mesh = new T.Mesh(g, m)
    mesh.name = 'Moka · the way to the field'; mesh.receiveShadow = true
    return mesh
  }
  /** Tufts along both edges and up the sides of the humps, so that gravel ends in grass and not in a green ribbon. In pieces, for the lens sees only a few of them at a time. */
  verge() {
    const all = new T.Group(), roll = (k: number, n: number) => { const v = Math.sin(k * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) }
    const p: number[] = [], c: number[] = [], up: number[] = [], index: number[] = []
    for (let i = 0; i < 14; i++) {
      const a = i * 2.399, r = .04 + .30 * Math.sqrt(i / 14), high = .13 + .20 * roll(i, 1), lean = .05 + .16 * roll(i, 2), w = .009 + .006 * roll(i, 3), turn = a + 1.3, x = Math.cos(a) * r, z = Math.sin(a) * r, n = p.length / 3
      for (const [s, v] of [[-1, 0], [1, 0], [-.8, .55], [.8, .55], [0, 1]] as const) {
        p.push(x + Math.cos(turn) * s * w + Math.cos(a) * lean * v * v, high * v, z + Math.sin(turn) * s * w + Math.sin(a) * lean * v * v)
        const t = .62 + .58 * v; c.push(t, t, t * (1 - .15 * v)); up.push(0, 1, 0)
      }
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(up, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(index)
    const m = new T.MeshLambertMaterial({ name: 'Moka · grass by the way', vertexColors: true, side: T.DoubleSide }), at = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), size = new T.Vector3(), to = new T.Matrix4(), tint = new T.Color(), place: Place = { x: 0, y: 0, z: 0, yaw: 0 }
    // Both faces of a blade take their light from above, like the land they stand on.
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;') }
    const piece = 60, each = 28
    for (let from = 0; from < this.length; from += piece) {
      const many = Math.min(piece, this.length - from) * each | 0, mesh = new T.InstancedMesh(g, m, many)
      for (let k = 0; k < many; k++) {
        const id = from * each + k, s = Math.min(this.length, from + k / each), side = k & 1 ? 1 : -1, out = half - .12 + 1.95 * roll(id, 4) ** .85, lift = rise(s, side * half), wide = out + lift * .35 * Math.max(0, (out - half) / 1.9)
        this.at(s, side * wide, place)
        // The bank falls from the edge of the gravel to the land; the tuft stands on whichever is higher.
        const land = this.ground(place.x, place.z), fall = out < half + .7 ? -.02 - .28 * Math.max(0, out - half) / .7 : 0, edge = place.y - .30, down = Math.max(0, (out - half - .7) / 1.2), y = out < half + .7 ? Math.max(place.y + fall, land) : Math.max(land, edge + (land - .10 - edge) * down)
        const tall = (.65 + .75 * roll(id, 5)) * (out < half + .2 ? .6 : 1), dry = roll(id, 6) ** 2, patch = .78 + .22 * Math.sin(place.x * .7 + 1.3 * Math.sin(place.z * .5))
        mesh.setMatrixAt(k, to.compose(at.set(place.x, y - .05, place.z), q.setFromEuler(e.set(0, 6.283 * roll(id, 7), 0)), size.set(1.25, tall, 1.25)))
        mesh.setColorAt(k, tint.setRGB(.215 + .235 * dry, .235 + .120 * dry, .045 + .035 * dry).multiplyScalar(patch))
      }
      mesh.name = 'Moka · grass by the way'; mesh.receiveShadow = true; mesh.computeBoundingSphere()
      all.add(mesh)
    }
    return all
  }
}
